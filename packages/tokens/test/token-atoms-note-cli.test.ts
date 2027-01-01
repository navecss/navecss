/**
 * The note that `navecss-tokens validate` and `build` print for a property that only token atoms
 * read. The command runs as a process over two copies of the built package, one whose manifest has
 * lost `tokenAtoms`: that copy's output is what the command printed before the note existed.
 */
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'

import { shippedThemingPropertyNames } from '../src/theming/emit.ts'
import { registerScratchCleanup, scratchDir } from './helpers/scratch-dir.ts'
import {
  cssDeclaring,
  jsonDeclaring,
  type Manifest,
  noteFor,
  PACKAGE_ROOT,
  readShippedManifest,
  undeclaredFor,
} from './helpers/token-atoms-contract.ts'

registerScratchCleanup()

const CHILD_TIMEOUT_MS = 60_000
const ROW_TIMEOUT_MS = CHILD_TIMEOUT_MS * 2
const INSTALLED = 'node_modules/@navecss/tokens'
const SHARED_NAME = '--nave-spacing-content-md'
const SIZES = ['--nave-size-page-prose', '--nave-size-page-wide', '--nave-size-column-card']

const manifest = readShippedManifest()
const generated = [...shippedThemingPropertyNames()]
const frozen = readFileSync(path.join(PACKAGE_ROOT, 'test/fixtures/complete-at-0.9.0.css'), 'utf8')
const withoutShared = manifest.tokens.filter((name) => name !== SHARED_NAME)
const half = Math.ceil(manifest.tokens.length / 2)
const inFirst = [...manifest.tokens.slice(0, half), '--nave-spacing-content-xs']
const inSecond = [...manifest.tokens.slice(half), '--nave-spacing-layout-lg']

const FILES: Readonly<Record<string, string>> = {
  'complete.css': frozen,
  'empty.json': '{}',
  'first.css': cssDeclaring(inFirst),
  'required.css': cssDeclaring(manifest.tokens),
  'required.json': jsonDeclaring(manifest.tokens),
  'second.css': cssDeclaring(inSecond),
  'short.css': cssDeclaring(withoutShared),
}

type CoreState = 'absent' | 'newer' | 'no-version' | 'without-export'

const CORE_PACKAGES: Readonly<Record<Exclude<CoreState, 'absent'>, object>> = {
  newer: { exports: { '.': './index.js', './package.json': './package.json' }, version: '99.0.0' },
  'no-version': { exports: { '.': './index.js', './package.json': './package.json' } },
  'without-export': { exports: { '.': './index.js' }, version: '0.1.0' },
}

/**
 * A project with the built package installed, its manifest passed through `change`.
 */
function installed(core: CoreState, change: (from: Manifest) => object): string {
  const dir = realpathSync(scratchDir('nave-token-atoms-note-'))
  for (const entry of ['dist', 'tokens.json', 'package.json']) {
    cpSync(path.join(PACKAGE_ROOT, entry), path.join(dir, INSTALLED, entry), { recursive: true })
  }
  writeFileSync(
    path.join(dir, INSTALLED, 'dist/core-contract.json'),
    JSON.stringify(change(manifest)),
  )
  if (core !== 'absent') {
    const home = path.join(dir, 'node_modules/@navecss/core')
    mkdirSync(home, { recursive: true })
    const described = { name: '@navecss/core', type: 'module', ...CORE_PACKAGES[core] }
    writeFileSync(path.join(home, 'package.json'), JSON.stringify(described))
    writeFileSync(path.join(home, 'index.js'), 'export default {}\n')
  }
  for (const [name, text] of Object.entries(FILES)) writeFileSync(path.join(dir, name), text)
  return dir
}

interface Run {
  readonly status: number | null
  readonly stderr: string
  readonly stdout: string
}

function command(dir: string, args: readonly string[]): Run {
  const { status, stderr, stdout } = spawnSync(
    process.execPath,
    [path.join(dir, INSTALLED, 'dist/lib/bin.js'), ...args],
    { cwd: dir, encoding: 'utf8', killSignal: 'SIGKILL', timeout: CHILD_TIMEOUT_MS },
  )
  return { status, stderr, stdout }
}

const withoutTokenAtoms = ({ tokenAtoms: _, ...rest }: Manifest): object => rest

const validate = (...files: string[]): string[] => [
  'validate',
  ...files.map((file) => `--source=${file}`),
]
const BUILD = ['build', '--seed=oklch(0.55 0.18 250)', '--out=out']

interface Row {
  readonly args: readonly string[]
  readonly channel: 'stderr' | 'stdout'
  readonly core?: CoreState
  readonly exit: number
  readonly name: string
  readonly undeclared: Readonly<Record<string, readonly string[]>>
}

const allOfThem = undeclaredFor(manifest, [])
const forJson = undeclaredFor(manifest, generated)
const onStdout = { channel: 'stdout', exit: 0 } as const
const onStderr = { channel: 'stderr', exit: 0 } as const
const required = [...BUILD, '--source=required.json']

const ROWS: readonly Row[] = [
  {
    ...onStdout,
    args: validate('required.css'),
    name: 'a: the required names',
    undeclared: allOfThem,
  },
  {
    ...onStdout,
    args: validate('short.css'),
    exit: 1,
    name: 'b: one required name that a token atom reads too is missing',
    undeclared: allOfThem,
  },
  {
    ...onStdout,
    args: validate('complete.css'),
    name: 'c: complete at 0.9.0',
    undeclared: undeclaredFor(manifest, frozen.match(/--nave-[\w-]+/g)!),
  },
  {
    ...onStdout,
    args: validate('first.css', 'second.css'),
    name: 'd: two stylesheets',
    undeclared: undeclaredFor(manifest, [...inFirst, ...inSecond]),
  },
  {
    ...onStdout,
    args: validate('required.json'),
    name: 'e: a .json source, validate',
    undeclared: forJson,
  },
  { ...onStderr, args: required, name: 'e: a .json source, build', undeclared: forJson },
  {
    ...onStdout,
    args: validate('empty.json'),
    exit: 1,
    name: 'f: an empty .json source, validate',
    undeclared: forJson,
  },
  {
    ...onStderr,
    args: [...BUILD, '--source=empty.json'],
    exit: 1,
    name: 'g: an empty .json source, build',
    undeclared: {},
  },
  {
    ...onStdout,
    args: validate('required.css'),
    core: 'newer',
    exit: 1,
    name: 'h: a version skew, validate',
    undeclared: {},
  },
  {
    ...onStdout,
    args: validate('required.css'),
    core: 'without-export',
    exit: 1,
    name: 'h: a core whose version cannot be asked for',
    undeclared: {},
  },
  {
    ...onStdout,
    args: validate('required.css'),
    core: 'no-version',
    exit: 2,
    name: 'h: a core whose version cannot be read',
    undeclared: {},
  },
  { ...onStderr, args: BUILD, name: 'i: Nave’s own tokens, build', undeclared: {} },
  {
    ...onStderr,
    args: required,
    core: 'newer',
    name: 'j: a version skew, build',
    undeclared: forJson,
  },
]

/**
 * What is wrong with `run`, against the same run `before` the manifest listed token atoms.
 */
function problemsOf(row: Row, run: Run, before: Run): string[] {
  const other = row.channel === 'stdout' ? 'stderr' : 'stdout'
  const note = noteFor(row.undeclared).map((line) => `${line}\n`)
  return [
    run.status === row.exit ? '' : `exit ${run.status}, not ${row.exit}`,
    run.status === before.status ? '' : 'the exit code changed',
    run[other] === before[other] ? '' : `${other} changed`,
    run[row.channel] === before[row.channel] + note.join('') ? '' : `the note: ${run[row.channel]}`,
  ].filter(Boolean)
}

const projects = new Map<string, string>()

beforeAll(() => {
  for (const core of ['absent', 'newer', 'no-version', 'without-export'] as const) {
    projects.set(
      core,
      installed(core, (from) => from),
    )
    projects.set(`${core} before`, installed(core, withoutTokenAtoms))
  }
})

const runs = (row: Row): readonly [Run, Run] => {
  const core = row.core ?? 'absent'
  return [
    command(projects.get(core)!, row.args),
    command(projects.get(`${core} before`)!, row.args),
  ]
}

describe(
  'AC-token-atoms-10: the note follows the report and changes nothing else',
  { timeout: ROW_TIMEOUT_MS },
  () => {
    it.each(ROWS)('AC-token-atoms-10: $name', (row) => {
      const [run, before] = runs(row)

      expect(problemsOf(row, run, before)).toEqual([])
    })

    it('AC-token-atoms-10: the rows are not empty, and each list is the one the row is about', () => {
      expect(Object.keys(allOfThem)).toHaveLength(25)
      expect(Object.keys(ROWS[2]!.undeclared)).toEqual(SIZES)
      expect(Object.keys(forJson).some((name) => name.startsWith('--nave-color-'))).toBe(false)
      expect(manifest.tokens).toContain(SHARED_NAME)
      expect(Object.values(manifest.tokenAtoms ?? {}).flat()).toContain(SHARED_NAME)
    })

    it('AC-token-atoms-10: a name that is required too is reported as missing and is not in the note', () => {
      const { stdout } = runs(ROWS[1]!)[0]
      const [report, note] = stdout.split('Note: ', 2)

      expect(report!.match(/^ {2}--nave-.*$/gm)).toEqual([`  ${SHARED_NAME}`])
      expect(note).not.toContain(`${SHARED_NAME}:`)
    })

    it('AC-token-atoms-10: under a version skew, the note of `build` comes after the skew line', () => {
      const { stderr } = runs(ROWS.at(-1)!)[0]

      expect(stderr.split('\n').slice(0, 2)).toEqual([
        expect.stringMatching(/^Version skew: /),
        noteFor(forJson)[0],
      ])
    })

    it('AC-token-atoms-10: a manifest of a newer format is refused with no note', () => {
      const newer = installed('absent', (from) => ({ ...from, formatVersion: 2 }))
      const { status, stdout } = command(newer, validate('required.css'))

      expect(status).toBe(1)
      expect(stdout.trimEnd().split('\n')).toEqual([
        expect.stringMatching(/^Unrecognized manifest/),
      ])
    })

    it('AC-token-atoms-10: a note before the scope line, and one that changes the exit code, are both found', () => {
      const row = ROWS[0]!
      const before: Run = { status: 0, stderr: '', stdout: 'report\nscope\n' }
      const note = `${noteFor(row.undeclared).join('\n')}\n`

      expect(problemsOf(row, { ...before, stdout: `${before.stdout}${note}` }, before)).toEqual([])
      expect(problemsOf(row, { ...before, stdout: `report\n${note}scope\n` }, before)).toHaveLength(
        1,
      )
      expect(
        problemsOf(row, { ...before, status: 1, stdout: `${before.stdout}${note}` }, before),
      ).toHaveLength(2)
    })
  },
)

/**
 * The reviewed text of the note at its longest, when a source declares the required names alone.
 */
const LONGEST_NOTE = `Note: 25 name(s) that only Nave's token atoms read are not declared. That is fine unless the project uses one of the atoms below: without its name, that atom leaves its CSS property unset.
  --nave-spacing-content-xs: gapContentXs, paddingContentXs, paddingInlineContentXs, paddingBlockContentXs
  --nave-spacing-content-sm: gapContentSm, paddingContentSm, paddingInlineContentSm, paddingBlockContentSm
  --nave-spacing-content-lg: gapContentLg, paddingContentLg, paddingInlineContentLg, paddingBlockContentLg
  --nave-spacing-content-xl: gapContentXl, paddingContentXl, paddingInlineContentXl, paddingBlockContentXl
  --nave-spacing-layout-xs: gapLayoutXs, paddingLayoutXs, paddingInlineLayoutXs, paddingBlockLayoutXs
  --nave-spacing-layout-sm: gapLayoutSm, paddingLayoutSm, paddingInlineLayoutSm, paddingBlockLayoutSm
  --nave-spacing-layout-md: gapLayoutMd, paddingLayoutMd, paddingInlineLayoutMd, paddingBlockLayoutMd
  --nave-spacing-layout-lg: gapLayoutLg, paddingLayoutLg, paddingInlineLayoutLg, paddingBlockLayoutLg
  --nave-color-surface-raised: backgroundColorSurfaceRaised
  --nave-color-content-secondary: colorContentSecondary
  --nave-color-content-link: colorContentLink
  --nave-font-size-xs: fontSizeXs
  --nave-font-size-sm: fontSizeSm
  --nave-font-size-lg: fontSizeLg
  --nave-font-size-xl: fontSizeXl
  --nave-font-size-2xl: fontSize2xl
  --nave-font-size-3xl: fontSize3xl
  --nave-font-size-4xl: fontSize4xl
  --nave-font-weight-regular: fontWeightRegular
  --nave-font-weight-medium: fontWeightMedium
  --nave-font-weight-semibold: fontWeightSemibold
  --nave-shadow-raised: boxShadowRaised
  --nave-size-page-prose: maxWidthPageProse
  --nave-size-page-wide: maxWidthPageWide
  --nave-size-column-card: gridAutoFill
`

describe('AC-token-atoms-19: the note has its reviewed text', { timeout: ROW_TIMEOUT_MS }, () => {
  it('AC-token-atoms-19: the longest note, byte for byte', () => {
    const { stdout } = runs(ROWS[0]!)[0]

    expect(stdout.slice(stdout.indexOf('Note: '))).toBe(LONGEST_NOTE)
  })
})
