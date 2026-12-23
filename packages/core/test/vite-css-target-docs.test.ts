/**
 * AC-vite-css-target-20 (ADR 0005's dated corrections) and AC-vite-css-target-33 (the changeset
 * equals the specified bytes and states what changes, what to do and what warns).
 */
import { createHash } from 'node:crypto'
import { readdirSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { REPO_ROOT } from './helpers/floor-spellings.ts'
import { changelogEntries, shippedChangesetProse } from './helpers/released-changeset.ts'
import { flat, read } from './helpers/vite-css-target-docs.ts'
import {
  A4_CORRECTION_CONSEQUENCES,
  A4_CORRECTION_DECISION_3,
  A6_CHANGESET,
} from './vite-css-target-bytes.ts'

const ADR = 'docs/04-adr/0005-browser-floor.md'
const CHANGESET = '.changeset/vite-css-target-default.md'
const CHANGELOG = 'packages/core/CHANGELOG.md'
const ENTRY_START =
  "`navePlugin()` from `@navecss/core/vite` now sets Vite's `build.cssTarget` to Nave's browser floor,"

/**
 * The change as a changeset: the pending file while it exists; once released, its changelog entry
 * under front matter rebuilt from the heading the entry sits under.
 */
function shippedAsChangeset(): string {
  const text = shippedChangesetProse(
    path.join(REPO_ROOT, CHANGESET),
    path.join(REPO_ROOT, CHANGELOG),
    ENTRY_START,
  )
  if (text.startsWith('---')) return text
  const kind = changelogEntries(read(CHANGELOG)).find((entry) =>
    entry.text.startsWith(ENTRY_START),
  )?.kind
  const bump = { 'Major Changes': 'major', 'Minor Changes': 'minor' }[kind ?? ''] ?? 'patch'
  return `---\n'@navecss/core': ${bump}\n---\n\n${text}\n`
}

/**
 * The ADR files at the commit before the change.
 */
const ADR_FILES = [
  '0001-native-css-nesting.md',
  '0002-dtcg-2025-10-token-format.md',
  '0003-layer-cascade-contract.md',
  '0004-zero-runtime-scope.md',
  '0005-browser-floor.md',
  '0006-nave-directive-stands-in-for-css-mixins.md',
  '0007-es-modules-only-and-require.md',
  '0008-test-placement.md',
  '0009-release-topology.md',
  '0010-wrapper-package-per-headless-library.md',
  '0011-nave-expands-in-native-apply-order.md',
  'index.md',
]

/**
 * SHA-256 of each of ADR 0005's decisions 1 to 5 (its paragraph, from `**N.` to the blank line)
 * as the ADR reads before the change. Do not recompute: a correction line goes between them.
 */
const DECISION_DIGESTS = [
  'b75d4c9d90a92ce91fd3d182ac3e5262e68c96535a9bde475eb908a83ea58215',
  'a260a14059adf81d0cad6da2c327b857e70aa4b3f04612d9a167c8a8ceb88121',
  '934d5d60768abc07fbcb11ccfd4b4c6714d79c9aced0971c575aee1269686a84',
  '8cf6a2e09b7577190ebcb7f2fc6e94ed66e40547cf337064ed4bfea89e0ac912',
  '3f2dd9f9fe402302c989160fb5f53da37b332bce7c5f57125e4b616458b89d93',
]

const sha = (text: string): string => createHash('sha256').update(text).digest('hex')

/**
 * Decision `number`'s paragraph.
 */
function decision(adr: string, number: number): string {
  const start = adr.indexOf(`**${number}. `)
  expect(start, `no decision ${number}`).toBeGreaterThanOrEqual(0)
  const end = adr.indexOf('\n\n', start)
  return adr.slice(start, end)
}

const CORRECTION = /^- \*\*Correction \((\d{4}-\d{2}-\d{2})\):\*\*/gm

/**
 * The ADR's problems: the correction lines' count, place and content, and the decisions' bytes. A
 * correction above the decisions, to the table of features, is another change's.
 */
function correctionProblems(adr: string): string[] {
  const problems: string[] = []
  const dated = adr.matchAll(CORRECTION).toArray()
  const corrections = dated.filter(({ index }) => index > adr.indexOf('## Decision'))
  if (corrections.length !== 2) problems.push(`${corrections.length} correction lines, not 2`)
  if ((adr.match(/\*\*Correction \(/g) ?? []).length !== dated.length) {
    problems.push('a correction line is not dated')
  }
  const [first, second] = corrections.map((match) => match.index)
  if (!isBetween(first, adr.indexOf('**3. '), adr.indexOf('**4. '))) {
    problems.push('no correction after decision 3 and before decision 4')
  }
  if (
    !isBetween(second, adr.indexOf('## Consequences'), adr.indexOf('## Alternatives considered'))
  ) {
    problems.push('no correction in Consequences')
  } else if (!isAfterThirdBullet(adr, second!)) {
    problems.push('the Consequences correction is not under the third bullet')
  }
  const unnamed = corrections.filter(
    (match) => !/\bplugin\b/.test(adr.slice(match.index).split(/\n\n|\n(?=- )/, 1)[0]!),
  )
  return unnamed.length > 0 ? [...problems, 'a correction does not name the plugin'] : problems
}

const isBetween = (at: number | undefined, from: number, to: number): boolean =>
  at !== undefined && at > from && at < to

/**
 * Whether the correction at `at` directly follows the third bullet of `## Consequences`: three
 * bullets that are not corrections come before it in that section, and none between them and it.
 */
function isAfterThirdBullet(adr: string, at: number): boolean {
  const section = adr.slice(adr.indexOf('## Consequences'), at)
  const bullets = section.match(/^- (?!\*\*Correction)/gm) ?? []
  return bullets.length === 3
}

/**
 * The decisions of the ADR whose bytes changed.
 */
function decisionProblems(adr: string): string[] {
  return DECISION_DIGESTS.flatMap((digest, index) =>
    sha(decision(adr, index + 1)) === digest ? [] : [`decision ${index + 1} changed`],
  )
}

const adrProblems = (adr: string): string[] => [
  ...correctionProblems(adr),
  ...decisionProblems(adr),
]

/**
 * Appendix A.4's line with the date and version a lander fills in.
 */
const dated = (line: string): string =>
  line.replace('<date>', () => '2026-12-11').replace('<version>', () => '0.7.0')

describe('AC-vite-css-target-20 — ADR 0005 carries two dated corrections and no new ADR exists', () => {
  it('holds exactly two correction lines, after decision 3 and after the third Consequences bullet, each naming the plugin', () => {
    expect(adrProblems(read(ADR))).toEqual([])
  })

  it('leaves decisions 1 to 5 byte for byte as they were (control: a scratch ADR with decision 2 edited reds)', () => {
    const adr = read(ADR)
    const edited = adr.replace('Relative colour syntax sets the floor', 'Nesting sets the floor')

    expect(edited).not.toBe(adr)
    expect(adrProblems(edited)).toContain('decision 2 changed')
    expect(adrProblems(adr)).not.toContain('decision 2 changed')
  })

  it('control: the ADR with Appendix A.4’s two lines removed reds, and with them inserted, dated, has no problem', () => {
    const first = `\n${dated(A4_CORRECTION_DECISION_3)}\n`
    const second = `${dated(A4_CORRECTION_CONSEQUENCES)}\n`
    const adr = read(ADR)
      .replace(first, () => '')
      .replace(second, () => '')

    expect(adrProblems(adr)).not.toEqual([])
    const withFirst = adr.replace('\n**4. ', () => `\n${dated(A4_CORRECTION_DECISION_3)}\n\n**4. `)
    const withBoth = withFirst.replace(
      '\n\n## Alternatives considered',
      () => `\n${dated(A4_CORRECTION_CONSEQUENCES)}\n\n## Alternatives considered`,
    )

    expect(withBoth).not.toBe(adr)
    expect(adrProblems(withBoth)).toEqual([])
  })

  it('adds no ADR file', () => {
    expect(
      readdirSync(path.join(REPO_ROOT, 'docs/04-adr')).toSorted((a, b) => a.localeCompare(b)),
    ).toEqual(ADR_FILES)
  })
})

/**
 * The changeset's problems: its bumps and the sentences AC-33 names, independent of the bytes.
 */
function changesetProblems(text: string): string[] {
  const [, front = '', body = ''] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text) ?? []
  const flatBody = flat(body)
  const problems: string[] = []
  if (!/^'@navecss\/core':\s*minor$/m.test(front)) problems.push('core is not a minor')
  if (/\bmajor\b/.test(front)) problems.push('a package is bumped major')
  const sentences: [string, RegExp][] = [
    [
      'the default',
      /sets Vite's `build\.cssTarget` to Nave's browser floor.*neither `build\.cssTarget` nor `build\.target`/,
    ],
    ['light-dark() kept', /`light-dark\(\)` is kept, in Nave's colours and in yours/],
    ['nesting kept', /CSS nesting is kept, where the build used to flatten it/],
    [
      'prefixed duplicates',
      /`-webkit-backdrop-filter` and `-webkit-mask-image` are no longer added/,
    ],
    ['directive order', /`block` now wins where `grid` did/],
    ['order warning', /now gets the order warning/],
    ['workaround', /names the\s*`& \{ @nave \.\.\.; \}` workaround again/],
    ['keep-old', /`build: \{ target: 'baseline-widely-available' \}`/],
    ['a stated build.target keeps the plugin out', /`'es2020'` still rewrites `light-dark\(\)`/],
    ['the warning', /`vite build` now prints a warning when a CSS target is below the floor/],
  ]
  for (const [name, pattern] of sentences) {
    if (!pattern.test(flatBody)) problems.push(`no sentence for ${name}`)
  }
  return problems
}

describe('AC-vite-css-target-33 — the changeset is a core minor that equals the specified bytes', () => {
  it('exists, bumps @navecss/core minor and no package major', () => {
    expect(changesetProblems(shippedAsChangeset())).toEqual([])
  })

  it('has a body equal to the specified one, whitespace-flattened', () => {
    const body = /^---\n[\s\S]*?\n---\n([\s\S]*)$/.exec(shippedAsChangeset())?.[1] ?? ''
    const specified = /^---\n[\s\S]*?\n---\n([\s\S]*)$/.exec(A6_CHANGESET)![1]!

    expect(flat(body)).toBe(flat(specified))
  })

  it('control: the specified bytes pass the statements check; one without the keep-old sentence, and one that bumps patch, each red it', () => {
    expect(changesetProblems(A6_CHANGESET)).toEqual([])
    expect(
      changesetProblems(
        A6_CHANGESET.replace("`build: { target: 'baseline-widely-available' }`", 'a setting'),
      ),
    ).toContain('no sentence for keep-old')
    expect(
      changesetProblems(A6_CHANGESET.replace("'@navecss/core': minor", "'@navecss/core': patch")),
    ).toContain('core is not a minor')
  })
})
