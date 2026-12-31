/**
 * The detector behind AC-vite-css-target-15, -16 and -17: finds every code-form spelling of a
 * browser floor in text (a Vite list, a browserslist array, a Lightning CSS `targets` object, in
 * any of the three spellings) and compares each with the rendering `src/browser-floor.ts` gives
 * in the spelling of its tool. The real-tree test and the scratch-copy controls share it, and the
 * scanners take the root to read, so a control never edits a real file.
 */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  FLOOR_BROWSERSLIST,
  FLOOR_ENGINES,
  FLOOR_LIGHTNINGCSS,
  FLOOR_VITE,
} from '../../src/browser-floor.ts'

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..')

export type FloorTool = 'browserslist' | 'lightningcss' | 'vite'

export interface FloorSpelling {
  /**
   * Engine name (Vite's spelling, `ios` for iOS) to its spelled version as text, or `'?'` when the
   * value is not one the detector reads.
   */
  readonly engines: Readonly<Record<string, string>>
  /**
   * Whether the spelling is exactly the rendering in its tool's spelling (entries, order, text).
   */
  readonly equalsRendering: boolean
  /**
   * Whether the spelled engines and versions are the floor's, whatever the order or the spelling.
   */
  readonly equalsFloor: boolean
  readonly tool: FloorTool
}

const ENGINE_NAMES = ['chrome', 'edge', 'firefox', 'safari', 'ios'] as const
const MIN_ENGINES = 3

const VITE_ITEM = /^['"`](chrome|edge|firefox|safari|ios)(\d+(?:\.\d+)?)['"`]$/
const BROWSERSLIST_ITEM = /^['"`](chrome|edge|firefox|safari|ios_saf) (\d+(?:\.\d+)?)['"`]$/
const OBJECT_ENTRY = /^(chrome|edge|firefox|safari|ios_saf|ios)\s*:\s*(.+)$/s

const FLOOR_ENGINE_VERSIONS: Record<string, string> = Object.fromEntries(
  FLOOR_ENGINES.map((engine) => [
    engine.vite,
    engine.version[1] === 0 ? String(engine.version[0]) : engine.version.join('.'),
  ]),
)

const PACKED = /^\(?\s*(\d+)\s*<<\s*16\s*\)?(?:\s*\|\s*\(\s*(\d+)\s*<<\s*8\s*\))?$/

/**
 * The version a Lightning CSS number packs, as text (`18 << 16` is `18`), or `'?'` when the
 * expression is not `major << 16` with an optional `| (minor << 8)`.
 */
function packedVersion(expression: string): string {
  const match = PACKED.exec(expression.trim())
  if (match === null) return '?'
  const [, major, minor] = match
  return minor === undefined || minor === '0' ? major! : `${major}.${minor}`
}

/**
 * The number a packed expression evaluates to, or `NaN`.
 */
function packedNumber(expression: string): number {
  const match = PACKED.exec(expression.trim())
  return match === null ? Number.NaN : (Number(match[1]) << 16) | (Number(match[2] ?? 0) << 8)
}

/**
 * Whether `engines` names exactly the floor's five engines at the floor's versions.
 */
function isFloorEngines(engines: Readonly<Record<string, string>>): boolean {
  const names = Object.keys(engines)
  return (
    names.length === ENGINE_NAMES.length &&
    names.every((name) => engines[name] === FLOOR_ENGINE_VERSIONS[name])
  )
}

/**
 * The comma-separated items of an array or object body, trimmed, empty ones dropped.
 */
function splitItems(content: string): string[] {
  return content
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}

/**
 * A version written with trailing `.0` parts dropped, so `125.0` reads as `125`.
 */
const normalVersion = (version: string): string => version.replace(/(?:\.0)+$/, '')

/**
 * The floor spelling an array body holds, as Vite's list or browserslist's queries, when it names
 * enough of the floor's engines.
 */
function arraySpelling(content: string): FloorSpelling | undefined {
  const items = splitItems(content)
  const engines: Record<string, string> = {}
  let tool: FloorTool | undefined
  for (const item of items) {
    const vite = VITE_ITEM.exec(item)
    const browserslist = BROWSERSLIST_ITEM.exec(item)
    const match = vite ?? browserslist
    if (match === null) continue
    tool ??= vite === null ? 'browserslist' : 'vite'
    engines[match[1] === 'ios_saf' ? 'ios' : match[1]!] = normalVersion(match[2]!)
  }
  if (tool === undefined || Object.keys(engines).length < MIN_ENGINES) return undefined
  const rendering = tool === 'vite' ? FLOOR_VITE : FLOOR_BROWSERSLIST
  const unquoted = items.map((item) => item.replaceAll(/^['"`]|['"`]$/g, ''))
  return {
    engines,
    equalsFloor: isFloorEngines(engines),
    equalsRendering: JSON.stringify(unquoted) === JSON.stringify(rendering),
    tool,
  }
}

/**
 * The floor spelling an object body holds, as Lightning CSS's `targets`, when it names enough of
 * the floor's engines.
 */
function objectSpelling(content: string): FloorSpelling | undefined {
  const engines: Record<string, string> = {}
  const spelled: Record<string, string> = {}
  for (const entry of content.split(/,(?![^(]*\))/)) {
    const match = OBJECT_ENTRY.exec(entry.trim())
    if (match === null) continue
    const name = match[1] === 'ios_saf' ? 'ios' : match[1]!
    engines[name] = packedVersion(match[2]!)
    spelled[match[1]!] = match[2]!
  }
  if (Object.keys(engines).length < MIN_ENGINES) return undefined
  const packed = Object.fromEntries(
    Object.entries(spelled).map(([key, expression]) => [key, packedNumber(expression)]),
  )
  return {
    engines,
    equalsFloor: isFloorEngines(engines),
    equalsRendering: JSON.stringify(sorted(packed)) === JSON.stringify(sorted(FLOOR_LIGHTNINGCSS)),
    tool: 'lightningcss',
  }
}

/**
 * The entries of `record`, ordered by key.
 */
function sorted(record: Readonly<Record<string, number>>): [string, number][] {
  return Object.entries(record).toSorted(([a], [b]) => a.localeCompare(b))
}

/**
 * Every code-form floor spelling in `text`: an array or an object naming at least three of the
 * five floor engines, in the spelling of Vite, browserslist or Lightning CSS.
 */
export function extractFloorSpellings(text: string): FloorSpelling[] {
  const found: FloorSpelling[] = []
  for (const match of text.matchAll(/\[([^[\]]*)\]/g)) {
    const spelling = arraySpelling(match[1]!)
    if (spelling !== undefined) found.push(spelling)
  }
  for (const match of text.matchAll(/\{([^{}]*)\}/g)) {
    const spelling = objectSpelling(match[1]!)
    if (spelling !== undefined) found.push(spelling)
  }
  return found
}

/**
 * The files the guard checks against the rendering (AC-vite-css-target-16): a floor spelling in one
 * of them must equal its rendering whatever its values are.
 */
export const LISTED_FILES: readonly string[] = [
  'README.md',
  'packages/base-ui/README.md',
  'packages/core/CONSUMER-ATOMS.md',
  'packages/core/README.md',
  'packages/prune/README.md',
]

/**
 * The tracked Markdown files the guard reads: every git-tracked `*.md` (`.changeset/*.md`
 * included) except `docs/04-adr/**` and every `CHANGELOG.md`.
 */
export function guardedMarkdownFiles(repoRoot: string = REPO_ROOT): string[] {
  const listing = execFileSync('git', ['--no-optional-locks', 'ls-files', '*.md'], {
    cwd: repoRoot,
    encoding: 'utf8',
  })
  return guarded(listing.split('\n').filter(Boolean))
}

/**
 * `files` less the ones the guard leaves out: `docs/04-adr/**` and every `CHANGELOG.md`.
 */
export function guarded(files: readonly string[]): string[] {
  return files.filter(
    (file) => !file.startsWith('docs/04-adr/') && path.basename(file) !== 'CHANGELOG.md',
  )
}

export interface FloorSpellingInFile {
  readonly file: string
  readonly spelling: FloorSpelling
}

/**
 * Every floor spelling in `files`, read from `root`.
 */
export function floorSpellingsIn(root: string, files: readonly string[]): FloorSpellingInFile[] {
  return files.flatMap((file) =>
    extractFloorSpellings(readFileSync(path.join(root, file), 'utf8')).map((spelling) => ({
      file,
      spelling,
    })),
  )
}

/**
 * The guard (R4): inside the listed files every spelling must equal the rendering in its tool's
 * spelling; outside them a spelling reds only when its values equal the floor. Each violation
 * names the file and the tool's spelling.
 */
export function guardViolations(
  root: string,
  files: readonly string[],
  listed: readonly string[] = LISTED_FILES,
): string[] {
  return floorSpellingsIn(root, files)
    .filter(({ file, spelling }) =>
      listed.includes(file) ? !spelling.equalsRendering : spelling.equalsFloor,
    )
    .map(({ file, spelling }) => `${file}: a ${spelling.tool} spelling`)
}
