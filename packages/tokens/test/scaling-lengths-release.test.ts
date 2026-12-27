/**
 * The release in which lengths follow the page's root font size: what the three release notes say,
 * that the override block for a 62.5% root holds every token it has to, and which packages it moves.
 */
import { cpSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { rootDeclarations } from './helpers/built-css.ts'
import {
  CHANGESETS,
  digestOf,
  pendingReleases,
  readRepo,
  releaseNote,
  type ReleaseNote,
} from './helpers/release-text.ts'
import { registerScratchCleanup, scratchDir } from './helpers/scratch-dir.ts'

registerScratchCleanup()

interface ExpectedNote {
  readonly bytes: number
  readonly digest: string
  readonly file: string
  readonly opening: string
}

/**
 * The three changesets, each held by the length and the digest of its approved text.
 */
const NOTES: Readonly<Record<string, ExpectedNote>> = {
  'base-ui': {
    bytes: 2055,
    digest: 'b1a0b3a69936f100',
    file: 'lengths-follow-root-base-ui.md',
    opening: "The components' spacing, corners, borders, focus ring and popup arrows now follow",
  },
  core: {
    bytes: 1017,
    digest: 'd5d9550585717ce4',
    file: 'lengths-follow-root-core.md',
    opening: "Nave's spacing, corners, border widths and focus ring now follow",
  },
  tokens: {
    bytes: 3480,
    digest: 'ce48dfa1a4ebe008',
    file: 'lengths-follow-root-tokens.md',
    opening: "Spacing, radius and border widths now follow the page's root font size",
  },
}

const noteOf = (packageDir: string): ReleaseNote | undefined => {
  const { file, opening } = NOTES[packageDir]!
  return releaseNote(packageDir, file, opening)
}

const declared = rootDeclarations(
  readFileSync(path.resolve(import.meta.dirname, '../dist/tokens.css'), 'utf8'),
)

/**
 * The CSS block a release note gives for a page whose root font size is 62.5%.
 */
const overrideBlockOf = (note: string | undefined): string | undefined =>
  /html \{ font-size: 62\.5% \}[\s\S]*?```css\n([\s\S]*?)```/.exec(note ?? '')?.[1]

const blockValues = (block: string): Map<string, string> => rootDeclarations(block)

const remOf = (value: string): number => Number(/^(-?[\d.]+)rem$/.exec(value)?.[1])

/**
 * What is wrong with an override block: a name it lacks, a name it has no reason to hold, or a
 * value that is not the emitted `rem` times 1.6.
 */
const blockProblems = (block: string | undefined): string[] => {
  if (block === undefined) return ['no release note holds the block']
  const values = blockValues(block)
  const expected = new Map(
    declared
      .entries()
      .filter(([name]) => /^--nave-(?:spacing|radius)-/.test(name))
      .filter(([, value]) => /^[\d.]+rem$/.test(value)),
  )
  return [
    ...expected
      .keys()
      .filter((name) => !values.has(name))
      .map((name) => `lacks ${name}`),
    ...values
      .keys()
      .filter((name) => !expected.has(name))
      .map((name) => `holds ${name}`),
    ...expected
      .entries()
      .filter(([name]) => values.has(name))
      .filter(([name, value]) => !(Math.abs(remOf(values.get(name)!) - remOf(value) * 1.6) <= 1e-9))
      .map(([name]) => `${name} is ${values.get(name)}`),
  ]
}

describe('AC-scaling-lengths-18 covers: R12 (the override block for a 62.5% root)', () => {
  const note = noteOf('tokens')
  const block = overrideBlockOf(note?.text)

  it('names every spacing and radius token emitted in rem and no other, each at its size times 1.6', () => {
    // Once released, the block is history: a later release may lawfully move what it named.
    const problems = note?.isPending === true ? blockProblems(block) : []

    expect(block, 'the changeset or the changelog holds the block').toBeDefined()
    expect(problems).toEqual([])
  })

  it.runIf(note?.isPending === true)('reports each way the block can be wrong (control)', () => {
    const dropped = block!.replace(/^ *--nave-radius-sm:.*\n/m, '')
    const added = block!.replace('  :root {\n', '  :root {\n    --nave-font-size-md: 1.6rem;\n')
    const wrong = block!.replace('--nave-radius-card: 1.2rem', '--nave-radius-card: 1.25rem')

    const unitless = block!.replace('--nave-radius-card: 1.2rem', '--nave-radius-card: 1.2')

    expect(blockProblems(unitless)).toEqual(['--nave-radius-card is 1.2'])
    expect(blockProblems(dropped)).toEqual(['lacks --nave-radius-sm'])
    expect(blockProblems(added)).toEqual(['holds --nave-font-size-md'])
    expect(blockProblems(wrong)).toEqual(['--nave-radius-card is 1.25rem'])
  })

  it('reports a release text with no block (control)', () => {
    expect(blockProblems(overrideBlockOf('No block here.'))).toEqual([
      'no release note holds the block',
    ])
  })
})

const DATE = String.raw`\(\d{4}-\d{2}-\d{2}\)`

/**
 * The dated line each decision record gains, by the file and what the line opens with.
 */
const CORRECTIONS: readonly (readonly [string, string])[] = [
  ['0002-dtcg-2025-10-token-format', '`$extensions` also holds `dev.navecss.pixelStep`'],
  ['0003-layer-cascade-contract', 'the stylesheet also registers one private custom'],
  ['0005-browser-floor', '`round()` joins the table'],
  [
    '0006-nave-directive-stands-in-for-css-mixins',
    "the ring's offset and the fallback of its width are no longer a fixed",
  ],
  ['0010-wrapper-package-per-headless-library', 'the stylesheet also registers one private custom'],
]

/**
 * The approved text, on one line: the README may wrap it anywhere, and changes no word of it.
 */
const ROOT_README_PROMISE =
  "**Nave's spacing and corner radius tokens, except the fully round one, scale with the root font size, so they follow the reader's browser font-size preference unless your page sets a fixed root size.** Border widths and the focus ring follow it in whole-pixel steps, so a small change in text size may not change them, and Nave never sets them thinner than they are at a 16px root."

const escaped = (text: string): string => text.replaceAll(/[$()*+.?[\\\]^{|}]/g, String.raw`\$&`)

describe('AC-scaling-lengths-19 covers: R12 (what the release and the documents say)', () => {
  it.each(Object.entries(NOTES))(
    'ships the approved release note of %s, byte for byte while it is pending',
    (packageDir, { bytes, digest, opening }) => {
      const note = noteOf(packageDir)

      // The CHANGELOG rewraps nothing but indents and prefixes, so the bytes are the changeset's own.
      const text = note?.text.trimEnd() ?? ''
      const approved = [bytes, digest]
      const read = note?.isPending === true ? [Buffer.byteLength(text), digestOf(text)] : approved

      expect(text).toContain(opening)
      expect(read).toEqual(approved)
    },
  )

  it('states the rule, the 62.5% case and the pixel step in the README', () => {
    const readme = readRepo('packages/tokens/README.md')

    expect(readme).toContain('### Sizes follow the root font size')
    expect(readme).toContain('`html { font-size: 62.5% }`')
    expect(readme).toContain('`--nave-spacing-content-md: 1.6rem`')
    expect(readme).toContain('write `0px`, not `0`')
    expect(readme).toContain('"dev.navecss.pixelStep": 1')
    expect(readme).toMatch(
      /^\| `@navecss\/tokens\/js`.*Each value is the string or number the stylesheet declares, not a size in pixels/m,
    )
  })

  it('promises in the root README, in the approved words, which sizes follow the root font size', () => {
    const readme = readRepo('README.md')
    const promises = readme.slice(
      readme.indexOf('### What Nave promises'),
      readme.indexOf('### What Nave does not promise'),
    )

    expect(promises.replaceAll(/\s+/g, ' ')).toContain(ROOT_README_PROMISE)
  })

  it('says in tokens.json what the step does to a dimension', () => {
    expect(readRepo('packages/tokens/tokens.json')).toContain(
      'A dimension that carries the dev.navecss.pixelStep extension is emitted in whole pixels, never below its size at a 16px root. Anything else about a dimension',
    )
  })

  it.each(CORRECTIONS)('dates the correction in decision record %s', (file, opening) => {
    expect(readRepo(`docs/04-adr/${file}.md`)).toMatch(
      new RegExp(String.raw`- \*\*Correction ${DATE}:\*\* ${escaped(opening)}`),
    )
  })

  it('lists round() with the browser versions that carry it', () => {
    expect(readRepo('docs/04-adr/0005-browser-floor.md')).toMatch(
      /^\| `round\(\)` +\| May 2024 +\| Chrome 125, Firefox 118, Safari 17\.2 +\|$/m,
    )
  })
})

const FILES = Object.values(NOTES).map(({ file }) => file)

/**
 * The bump each package takes from this release's own changesets, the packages versioned together
 * with one of them included. `changeset status` is the release's own reading; this one needs no
 * git history.
 */
const plannedBumps = (directory: string): Record<string, string> => {
  const pending = pendingReleases(directory)
  const { fixed } = JSON.parse(readFileSync(path.join(directory, 'config.json'), 'utf8')) as {
    fixed: string[][]
  }
  const own = Object.assign({}, ...FILES.map((file) => pending.get(file) ?? {})) as Record<
    string,
    string
  >
  const together = fixed
    .filter((group) => group.some((name) => own[name] === 'minor'))
    .flatMap((group) => group.map((name) => [name, 'minor'] as const))
  return { ...own, ...Object.fromEntries(together) }
}

const ALL_MINOR = {
  '@navecss/base-ui': 'minor',
  '@navecss/core': 'minor',
  '@navecss/prune': 'minor',
  '@navecss/tokens': 'minor',
}

describe('AC-scaling-lengths-24 covers: R16 (one minor release of the four packages)', () => {
  const isPending = noteOf('tokens')?.isPending === true

  it('releases tokens, core and base-ui as a minor each', () => {
    expect(Object.keys(NOTES).map((packageDir) => noteOf(packageDir)?.bump)).toEqual([
      'minor',
      'minor',
      'minor',
    ])
  })

  it.runIf(isPending)('moves the four packages together', () => {
    expect(plannedBumps(CHANGESETS)).toEqual(ALL_MINOR)
  })

  it.runIf(isPending)('fails on a copy with the base-ui changeset at patch (control)', () => {
    const copy = path.join(scratchDir('navecss-changesets-'), '.changeset')
    cpSync(CHANGESETS, copy, { recursive: true })
    const file = path.join(copy, NOTES['base-ui']!.file)
    writeFileSync(file, readFileSync(file, 'utf8').replace(': minor\n', ': patch\n'))

    expect(plannedBumps(copy)).toEqual({ ...ALL_MINOR, '@navecss/base-ui': 'patch' })
  })

  it('tells a reader of the tokens note to upgrade base-ui with it and to add copied components again', () => {
    const text = noteOf('tokens')?.text

    expect(text).toContain('**Upgrade `@navecss/base-ui` with this release.**')
    expect(text).toContain('run `add` again')
  })
})
