/**
 * AC-vite-css-target-16 and -17: every Markdown fence that spells the floor equals the rendering
 * `src/browser-floor.ts` gives in its tool's spelling, and a new hand copy cannot land unguarded.
 * The detector is `helpers/floor-spellings.ts`; the controls run it over scratch copies, never over
 * an edited real file.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

import { FLOOR_BROWSERSLIST, FLOOR_LIGHTNINGCSS, FLOOR_VITE } from '../src/browser-floor.ts'
import {
  floorSpellingsIn,
  guarded,
  guardedMarkdownFiles,
  guardViolations,
  LISTED_FILES,
  REPO_ROOT,
} from './helpers/floor-spellings.ts'

const VITE_TEXT = `build: { cssTarget: [${FLOOR_VITE.map((entry) => `'${entry}'`).join(', ')}] },`
const BROWSERSLIST_TEXT = `"browserslist": [${FLOOR_BROWSERSLIST.map((entry) => `"${entry}"`).join(', ')}]`
const TARGETS_TEXT = `targets: { ${Object.entries(FLOOR_LIGHTNINGCSS)
  .map(([engine, packed]) => `${engine}: ${packed >> 16} << 16`)
  .join(', ')} }`
const PREVIOUS_TARGETS_TEXT =
  'targets: { chrome: 111 << 16, edge: 111 << 16, firefox: 114 << 16, safari: (16 << 16) | (4 << 8), ios_saf: (16 << 16) | (4 << 8) }'
const PROSE = 'Chrome or Edge 125, Firefox 128 or Safari 18'

const scratch: string[] = []
afterEach(() => {
  for (const directory of scratch) {
    rmSync(directory, { force: true, recursive: true })
  }
  scratch.length = 0
})

/**
 * A scratch tree holding `files` (relative path to text); returns its root.
 */
function scratchTree(files: Readonly<Record<string, string>>): string {
  const root = mkdtempSync(path.join(tmpdir(), 'nave-floor-guard-'))
  scratch.push(root)
  for (const [relative, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, relative)), { recursive: true })
    writeFileSync(path.join(root, relative), text)
  }
  return root
}

/**
 * A scratch tree of the real listed files, `edit` applied to the one named `file`.
 */
function listedCopy(file: string, edit: (text: string) => string): string {
  return scratchTree(
    Object.fromEntries(
      LISTED_FILES.map((name) => {
        const text = readFileSync(path.join(REPO_ROOT, name), 'utf8')
        return [name, name === file ? edit(text) : text]
      }),
    ),
  )
}

/**
 * The spellings the listed files hold, as `file: tool` lines, sorted.
 */
function spellingsFound(root: string): string[] {
  return floorSpellingsIn(root, LISTED_FILES)
    .map(({ file, spelling }) => `${file}: ${spelling.tool}`)
    .toSorted((a, b) => a.localeCompare(b))
}

describe('AC-vite-css-target-16 — every fence that spells the floor equals the rendering in its tool’s spelling', () => {
  it('every floor spelling in the listed files equals its rendering', () => {
    expect(guardViolations(REPO_ROOT, guardedMarkdownFiles())).toEqual([])
  })

  it('finds exactly: base-ui’s Vite line, core’s inline Vite list and Next.js browserslist array, and prune’s browserslist array', () => {
    expect(spellingsFound(REPO_ROOT)).toEqual([
      'packages/base-ui/README.md: vite',
      'packages/core/README.md: browserslist',
      'packages/core/README.md: vite',
      'packages/prune/README.md: browserslist',
    ])
  })

  it('control (changed entry): a scratch base-ui README reading safari17 in place of safari18 reds, naming the file', () => {
    const root = listedCopy('packages/base-ui/README.md', (text) =>
      text.replace("'safari18'", "'safari17'"),
    )

    expect(guardViolations(root, LISTED_FILES)).toEqual([
      'packages/base-ui/README.md: a vite spelling',
    ])
  })

  it('control (changed spelling): a scratch prune README with ios_saf 17 in the array reds', () => {
    const root = listedCopy('packages/prune/README.md', (text) =>
      text.replace('ios_saf 18', 'ios_saf 17'),
    )

    expect(guardViolations(root, LISTED_FILES)).toEqual([
      'packages/prune/README.md: a browserslist spelling',
    ])
  })

  it('control: the unedited listed copy is green, so the two reds above are the edits', () => {
    expect(
      guardViolations(
        listedCopy('README.md', (text) => text),
        LISTED_FILES,
      ),
    ).toEqual([])
  })

  it('reads the other packages’ READMEs by path and adds no dependency edge to core', () => {
    const manifest = JSON.parse(
      readFileSync(path.join(REPO_ROOT, 'packages/core/package.json'), 'utf8'),
    ) as Record<string, Record<string, string> | undefined>
    const declared = ['dependencies', 'devDependencies', 'peerDependencies'].flatMap((field) =>
      Object.keys(manifest[field] ?? {}),
    )

    expect(declared).not.toContain('@navecss/base-ui')
    expect(declared).not.toContain('@navecss/prune')
  })
})

describe('AC-vite-css-target-17 — a new hand copy cannot land unguarded; ADRs and changelogs are excluded', () => {
  it.each([
    ['a Vite list', VITE_TEXT, 'vite'],
    ['a browserslist array', BROWSERSLIST_TEXT, 'browserslist'],
    ['a targets object', TARGETS_TEXT, 'lightningcss'],
  ])(
    'reds for %s in a new docs/03-tech-docs/scratch.md, naming the file and the spelling',
    (_name, text, tool) => {
      const file = 'docs/03-tech-docs/scratch.md'
      const root = scratchTree({ [file]: `# Scratch\n\n\`\`\`ts\n${text}\n\`\`\`\n` })

      expect(guardViolations(root, guarded([file]))).toEqual([`${file}: a ${tool} spelling`])
    },
  )

  it('does not red a prose spelling in that file (the stated residual)', () => {
    const file = 'docs/03-tech-docs/scratch.md'
    const root = scratchTree({ [file]: `The floor is ${PROSE}.\n` })

    expect(guardViolations(root, guarded([file]))).toEqual([])
  })

  it('leaves docs/04-adr/** and every CHANGELOG.md out of the file set, and does not red their spellings', () => {
    const adr = 'docs/04-adr/0005-browser-floor.md'
    const changelog = 'packages/core/CHANGELOG.md'
    const root = scratchTree({
      [adr]: `${VITE_TEXT}\n${TARGETS_TEXT}\n`,
      [changelog]: `${BROWSERSLIST_TEXT}\n`,
    })

    expect(guarded([adr, changelog])).toEqual([])
    expect(guardViolations(root, guarded([adr, changelog]))).toEqual([])
  })

  it('control: the same text in an unlisted README copy reds', () => {
    const file = 'packages/scratch/README.md'
    const root = scratchTree({ [file]: `${VITE_TEXT}\n` })

    expect(guardViolations(root, guarded([file]))).toEqual([`${file}: a vite spelling`])
  })

  it('reads a version with a trailing .0 as the floor', () => {
    const file = 'packages/scratch/README.md'
    const text = VITE_TEXT.replace("'chrome125'", "'chrome125.0'").replace(
      "'safari18'",
      "'safari18.0'",
    )
    const root = scratchTree({ [file]: `${text}\n` })

    expect(text).not.toBe(VITE_TEXT)
    expect(guardViolations(root, guarded([file]))).toEqual([`${file}: a vite spelling`])
  })

  it('does not red a code-form list that is not the floor in a .changeset file, and does red the floor’s own', () => {
    const previous = '.changeset/previous.md'
    const floor = '.changeset/floor.md'
    const root = scratchTree({
      [previous]: `\`\`\`ts\n${PREVIOUS_TARGETS_TEXT}\n\`\`\`\n`,
      [floor]: `\`\`\`ts\n${TARGETS_TEXT}\n\`\`\`\n`,
    })

    expect(guardViolations(root, guarded([previous]))).toEqual([])
    expect(guardViolations(root, guarded([floor]))).toEqual([`${floor}: a lightningcss spelling`])
  })

  it('reads .changeset/*.md as part of the real file set', () => {
    const files = guardedMarkdownFiles()

    expect(files.some((file) => file.startsWith('.changeset/'))).toBe(true)
    expect(files.some((file) => file.startsWith('docs/04-adr/'))).toBe(false)
    expect(files.some((file) => file.endsWith('CHANGELOG.md'))).toBe(false)
  })

  it('the real tree is green', () => {
    expect(guardViolations(REPO_ROOT, guardedMarkdownFiles())).toEqual([])
  })
})
