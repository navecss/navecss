/**
 * Data collection for `generate-skill.ts`: everything that reads a real file off disk or runs
 * the tokens build, split out of the rendering module purely to keep each file under this
 * repository's line-count lint (the same split `build-css.ts`/`formats.ts` already model).
 *
 * Reads Nave's vocabulary through `@navecss/tokens`'s public `exports` map only, never a path
 * into that package's own source tree (R20, Q11): non-colour token names and `$description`s
 * from the `./tokens.json` export, colour-slot names and `$description`s from the
 * `palette-record.json` the exported `./build` API's `build()` writes into a temporary
 * directory THIS module creates and owns (never a directory the tokens package would own
 * itself), and the full `--nave-*` name set from the built `./css` output (the closed set: no
 * primitive, since no primitive is emitted). Atoms and the layer order come from this package's
 * own `src/`, exactly as `generate-atoms-doc.ts` and `generate-css-data.ts` already read them.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import type { AtomDefinition, AtomName } from '../src/atoms.ts'

import { atoms } from '../src/atoms.ts'
import { compareText } from '../src/vite-problems.ts'
import { readDisabledStateNote } from './disabled-state-note.ts'
import { readSections } from './generate-atoms-doc.ts'
import { buildPaletteRecord, derivePaletteDescriptions } from './palette-descriptions.ts'

export { derivePaletteDescriptions } from './palette-descriptions.ts'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const LAYERS_CSS_PATH = path.resolve(HERE, '../src/layers.css')

export interface SkillGuideSources {
  /**
  Section name → the atom names it lists, in source order (readSections()'s own shape).
   */
  sections: ReadonlyMap<string, readonly AtomName[]>
  /**
  The live atom table, or a test's modified copy sharing `sections`'s key set.
   */
  atomTable: Record<string, AtomDefinition>
  /**
  Non-colour custom-property name → `$description`, read from `./tokens.json`.
   */
  tokenDescriptions: ReadonlyMap<string, string>
  /**
  Every `--nave-*` name the build emits, read from the built `./css` output.
   */
  declaredPropertyNames: readonly string[]
  /**
  Colour custom-property name → `$description`, derived from `palette-record.json`.
   */
  paletteDescriptions: ReadonlyMap<string, string>
  /**
  The raw `@layer` order statement, read from `src/layers.css`.
   */
  layerStatement: string
  /**
  `disabledState`'s aria-disabled sentence, read from its own docblock in `src/atoms.ts`
  (`readDisabledStateNote()`) — a field so a test's perturbation seam can substitute it without
  touching the real tree (AC-consumer-constraints-40).
   */
  disabledStateNote: string
}

// Mirrors `@navecss/tokens/src/token-name.ts`'s own `splitWords` boundaries (ASCII subset: DTCG
// path segments are plain camelCase identifiers, never the full Unicode range that reader
// handles): a lower/digit-to-upper boundary, THEN an upper-to-upper-lower boundary, in that
// order. Splitting only at those two boundaries — never inserting a hyphen before EVERY
// uppercase letter — is what keeps an acronym-shaped segment (`URLPath`) splitting as one word
// per real boundary (`url-path`) instead of one hyphen per letter (`-u-r-l-path`).
const SPLIT_LOWER_UPPER = /([a-z0-9])([A-Z])/g
const SPLIT_UPPER_UPPER_LOWER = /([A-Z])([A-Z][a-z])/g

/**
 * A camelCase segment (a DTCG path component, e.g. `lineHeight`) to its kebab-case CSS form
 * (`line-height`) — the transform `@navecss/tokens`'s own build already applies when it
 * composes a `--nave-*` name, re-derived here because that transform is not itself exported
 * (R20/Q11: this generator reads only `@navecss/tokens`'s public exports, never its internal
 * `src/token-name.ts`). Verified empirically against the transform it re-derives: byte-identical
 * on every segment the real `tokens.json` declares today, and unlike the earlier one-hyphen-
 * per-capital shape, also byte-identical on an adjacent-capitals (acronym-shaped) segment that
 * does not exist in the real source yet (see skill-guide-tokens.test.ts).
 */
export function kebab(segment: string): string {
  return segment
    .replaceAll(SPLIT_LOWER_UPPER, '$1-$2')
    .replaceAll(SPLIT_UPPER_UPPER_LOWER, '$1-$2')
    .toLowerCase()
}

/**
 * Reads a package export's resolved file path through Node's own resolver
 * (`import.meta.resolve`), never a relative path into the other package — the same route
 * `facade.ts`'s `resolveInstalledCoreVersion` uses to reach `@navecss/core`'s own manifest.
 */
function resolveExport(specifier: string): string {
  return fileURLToPath(import.meta.resolve(specifier))
}

/**
 * Every leaf token in the `./tokens.json` DTCG source that carries a `$description`, as a
 * `--nave-*` name → description map. Skips `breakpoint.*` (not emitted as a custom property, a
 * separate JS export) and any path with an underscore-prefixed segment (`_primitive.*`, DTCG's
 * own private-token convention — filtered from the build's public CSS output, so a name derived
 * from it would not be in `declaredPropertyNames` either).
 */
export function readTokenDescriptions(): Map<string, string> {
  const raw = readFileSync(resolveExport('@navecss/tokens/tokens.json'), 'utf8')
  const doc: unknown = JSON.parse(raw)
  const result = new Map<string, string>()

  /**
  Walks the DTCG tree, collecting a `--nave-*` name → `$description` entry at each leaf.
   */
  function walk(node: unknown, segments: string[]): void {
    if (node === null || typeof node !== 'object') return
    const obj = node as Record<string, unknown>
    if ('$value' in obj) {
      if (segments[0] === 'breakpoint' || segments.some((s) => s.startsWith('_'))) return
      const description = obj.$description
      if (typeof description === 'string') {
        result.set(`--nave-${segments.map((s) => kebab(s)).join('-')}`, description)
      }
      return
    }
    for (const [key, value] of Object.entries(obj)) {
      if (key.startsWith('$')) continue
      walk(value, [...segments, key])
    }
  }

  walk(doc, [])
  return result
}

/**
 * Every `--nave-*` custom property the build actually declares (a value declaration, `name:
 * value;`, present for every property whether or not it also carries an `@property` rule) —
 * read from the built `./css` output, the closed set AC-consumer-constraints-33 checks against.
 */
export function readDeclaredPropertyNames(): string[] {
  const css = readFileSync(resolveExport('@navecss/tokens/css'), 'utf8')
  const names = new Set<string>()
  for (const match of css.matchAll(/(--nave-[\w-]+)\s*:/g)) names.add(match[1]!)
  return [...names].toSorted(compareText)
}

/**
 * The real `@layer` order statement, as `src/layers.css` declares it — the same file
 * `@navecss/core/layers` publishes unchanged (confirmed byte-identical to `dist/layers.css`).
 * Exported (alongside `derivePaletteDescriptions`, `readDeclaredPropertyNames` and
 * `readTokenDescriptions`) so a test can read the real statement too, rather than hand-copy it
 * into a fixture constant that a future layer-order edit would never touch.
 */
export function readLayerStatement(): string {
  const css = readFileSync(LAYERS_CSS_PATH, 'utf8')
  // Anchored to the START of a line: the docblock above the real statement itself says
  // "the @layer order statement, alone" in prose, and an unanchored scan would greedily
  // match from that first mid-comment occurrence through to the real statement's semicolon,
  // swallowing the whole comment block into the "layer order" this generator renders.
  // A single literal space (never `\s+`) between `@layer` and the class list: an adjacent
  // `\s+` followed by `[^;]+` gives a static analyzer nothing to rule out backtracking with,
  // since both can consume whitespace: `[^;]+` alone already does, because the real file's
  // one leading space is well inside what it matches.
  const match = /^@layer [^;]+;/m.exec(css)
  if (!match) throw new Error('generate-skill: could not find the @layer statement in layers.css')
  return match[0]
}

/**
 * Collects every real source `generate()` needs, in one call. A test bypasses this entirely by
 * passing its own `SkillGuideSources` to `generate()` directly.
 *
 * `paletteRecordOverride`, when given, is used INSTEAD of running the real tokens build — the
 * seam a test uses to inject a mismatched palette record through this REAL collection path
 * (`derivePaletteDescriptions`'s own throw, naming the slot), rather than only ever calling
 * `derivePaletteDescriptions` directly and never exercising the pipeline that actually calls it
 * (AC-consumer-constraints-33).
 */
export async function collectRealSources(
  paletteRecordOverride?: Record<string, unknown>,
): Promise<SkillGuideSources> {
  const [tokenDescriptions, paletteRecord] = await Promise.all([
    Promise.resolve(readTokenDescriptions()),
    paletteRecordOverride === undefined
      ? buildPaletteRecord()
      : Promise.resolve(paletteRecordOverride),
  ])
  return {
    sections: readSections(),
    atomTable: atoms,
    tokenDescriptions,
    declaredPropertyNames: readDeclaredPropertyNames(),
    paletteDescriptions: derivePaletteDescriptions(paletteRecord),
    layerStatement: readLayerStatement(),
    disabledStateNote: readDisabledStateNote(),
  }
}
