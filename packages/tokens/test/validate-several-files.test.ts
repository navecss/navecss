/**
 * `navecss-tokens validate` over several stylesheets: `--source` may be repeated, a name is present
 * when any of the files declares it, and with one file nothing the command prints changes. The
 * command runs as a process, over a copy of the built package.
 */
import { spawnSync } from 'node:child_process'
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { UsageError, validate } from '../src/facade.ts'
import { registerScratchCleanup, scratchDir } from './helpers/scratch-dir.ts'

registerScratchCleanup()

const PACKAGE_ROOT = path.resolve(import.meta.dirname, '..')
const SHEET = 'node_modules/@navecss/tokens/dist/no-colors.css'
const COLOURS = 'src/styles/colors.css'
const CHILD_TIMEOUT_MS = 60_000
// Each row starts at most five children, which wait for a turn beside the other suites.
const ROW_TIMEOUT_MS = CHILD_TIMEOUT_MS * 5

const contract = (
  JSON.parse(readFileSync(path.join(PACKAGE_ROOT, 'dist/core-contract.json'), 'utf8')) as {
    tokens: string[]
  }
).tokens
const contractColours = contract.filter((name) => name.startsWith('--nave-color-'))

const declaring = (names: readonly string[]): string =>
  `@layer tokens.presets {\n  :root {\n${names.map((name) => `    ${name}: red;\n`).join('')}  }\n}\n`

// The rows' projects are made in the temporary directory, so its disk is the one that counts.
const isCaseIgnored = existsSync(tmpdir().toUpperCase())

const project = { dir: '' }

beforeEach(() => {
  project.dir = realpathSync(scratchDir('nave-validate-several-'))
  const installed = path.join(project.dir, 'node_modules/@navecss/tokens')
  mkdirSync(installed, { recursive: true })
  for (const entry of ['dist', 'tokens.json', 'package.json']) {
    cpSync(path.join(PACKAGE_ROOT, entry), path.join(installed, entry), { recursive: true })
  }
  write(COLOURS, declaring(contractColours))
})

afterEach(() => {
  vi.restoreAllMocks()
})

function write(name: string, text: string): string {
  const file = path.join(project.dir, name)
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, text)
  return name
}

interface Run {
  readonly status: number | null
  readonly stderr: string
  readonly stdout: string
}

function command(...args: readonly string[]): Run {
  const bin = path.join(project.dir, 'node_modules/@navecss/tokens/dist/lib/bin.js')
  const { status, stderr, stdout } = spawnSync(process.execPath, [bin, ...args], {
    cwd: project.dir,
    encoding: 'utf8',
    killSignal: 'SIGKILL',
    timeout: CHILD_TIMEOUT_MS,
  })
  return { status, stderr, stdout }
}

const validateFiles = (...files: readonly string[]): Run =>
  command('validate', ...files.map((file) => `--source=${file}`))

/**
 * The report, without the note on the names that only token atoms read, which ends the output.
 */
const reportOf = (lines: readonly string[]): string[] => {
  const note = lines.findIndex((line) => line.startsWith('Note: '))
  return note === -1 ? [...lines] : lines.slice(0, note)
}

const linesOf = (run: Run): string[] => reportOf(run.stdout.trimEnd().split('\n'))

const missingNames = (run: Run): string[] =>
  linesOf(run)
    .filter((line) => line.startsWith('  --'))
    .map((line) => line.trim())

const readTogether = (...files: readonly string[]): string =>
  `Names were read from ${files.length} files together: ${files.join(', ')}.`
const SEVERAL_SCOPE =
  'This check is one-directional: it reports every core contract name that none of these files declares. A token in them beyond the contract is never an error.'
const ONE_SCOPE =
  'This check is one-directional: it reports every core contract name missing from your source. A token in your source beyond the contract is never an error.'

describe(
  'AC-non-color-tokens-08: several stylesheets are checked as one',
  { timeout: ROW_TIMEOUT_MS },
  () => {
    it('AC-non-color-tokens-08: the sheet and a file of colours pass together in either order, and neither passes alone', () => {
      expect(contractColours.length).toBeGreaterThan(0)
      expect(validateFiles(SHEET).status).toBe(1)
      expect(validateFiles(COLOURS).status).toBe(1)

      for (const files of [
        [SHEET, COLOURS],
        [COLOURS, SHEET],
      ]) {
        const run = validateFiles(...files)

        expect(run.status, run.stderr + run.stdout).toBe(0)
        expect(linesOf(run)[0]).toBe(readTogether(...files))
        expect(linesOf(run).at(-1)).toBe(SEVERAL_SCOPE)
        // Every file is a stylesheet, so there is no second spelling of a name to explain.
        expect(linesOf(run).filter((line) => line.startsWith('Contract names below'))).toEqual([])
        expect(run.stdout).not.toContain('DTCG')
      }
    })

    it('AC-non-color-tokens-08: a colour removed from the project file is the one name reported', () => {
      const [removed, ...kept] = contractColours
      write(COLOURS, declaring(kept))

      const run = validateFiles(SHEET, COLOURS)

      expect(run.status).toBe(1)
      expect(missingNames(run)).toEqual([removed])
      expect(linesOf(run)[0]).toBe(readTogether(SHEET, COLOURS))
      expect(linesOf(run).at(-1)).toBe(SEVERAL_SCOPE)
    })

    it('AC-non-color-tokens-08: four files are all read', () => {
      const [first, second, ...kept] = contractColours
      write(COLOURS, declaring(kept))
      const files = [
        SHEET,
        COLOURS,
        write('a.css', declaring([first!])),
        write('b.css', declaring([second!])),
      ]

      const run = validateFiles(...files)

      expect(run.status, run.stderr + run.stdout).toBe(0)
      expect(linesOf(run)[0]).toBe(readTogether(...files))
      const withoutSecond = validateFiles(...files.slice(0, 3))
      expect(missingNames(withoutSecond)).toEqual([second])
    })
  },
)

/**
 * How a refused run ended, and whether it printed any part of a name-set answer.
 */
const refusalOf = (
  { status, stderr, stdout }: Run,
  named: string,
): { readonly hasNames: boolean; readonly isNamed: boolean; readonly status: number | null } => ({
  hasNames: /missing name\(s\)|--nave-color-/.test(stdout + stderr),
  isNamed: stderr.includes(named),
  status,
})

const REFUSED = { hasNames: false, isNamed: true, status: 2 }

describe(
  'AC-non-color-tokens-09: with several files, each has to be a stylesheet that exists',
  { timeout: ROW_TIMEOUT_MS },
  () => {
    it.each([
      ['a .json source', 'theme.json'],
      ['a file that does not exist', 'absent.css'],
      ['a file with another extension', 'theme.scss'],
    ])('AC-non-color-tokens-09: %s is refused by name, first or last', (_what, named) => {
      cpSync(path.join(PACKAGE_ROOT, 'tokens.json'), path.join(project.dir, 'theme.json'))
      write('theme.scss', declaring(contract))

      const first = validateFiles(named, SHEET, COLOURS)
      const last = validateFiles(SHEET, COLOURS, named)

      expect(refusalOf(first, named)).toEqual(REFUSED)
      expect(refusalOf(last, named)).toEqual(REFUSED)
    })

    it('AC-non-color-tokens-09: two .json sources are refused the same way', () => {
      for (const name of ['one.json', 'two.json']) {
        cpSync(path.join(PACKAGE_ROOT, 'tokens.json'), path.join(project.dir, name))
      }

      const run = validateFiles('one.json', 'two.json')

      expect(refusalOf(run, 'one.json')).toEqual(REFUSED)
    })

    it('AC-non-color-tokens-09: a directory with a .css name is refused by name, first or last', () => {
      mkdirSync(path.join(project.dir, 'folder.css'))

      const first = validateFiles('folder.css', SHEET, COLOURS)
      const last = validateFiles(SHEET, COLOURS, 'folder.css')

      expect(refusalOf(first, 'folder.css')).toEqual(REFUSED)
      expect(refusalOf(last, 'folder.css')).toEqual(REFUSED)
    })

    it('AC-non-color-tokens-09: a .json source is still refused when a .css symlink to it is given too', () => {
      cpSync(path.join(PACKAGE_ROOT, 'tokens.json'), path.join(project.dir, 'theme.json'))
      symlinkSync('theme.json', path.join(project.dir, 'alias.css'))

      const first = validateFiles('theme.json', 'alias.css')
      const last = validateFiles('alias.css', 'theme.json')

      expect(refusalOf(first, 'theme.json')).toEqual(REFUSED)
      expect(refusalOf(last, 'theme.json')).toEqual(REFUSED)
    })

    it.each(['seed', 'out', 'overrides', 'source'])(
      'AC-non-color-tokens-09: build still refuses a repeated --%s',
      (flag) => {
        const run = command('build', '--seed=red', '--out=out', `--${flag}=x`, `--${flag}=y`)

        expect(run.status).toBe(2)
        expect(run.stderr).toContain(`--${flag} was given more than once`)
      },
    )

    it('AC-non-color-tokens-09: the usage text says that --source repeats', () => {
      expect(command('validate', '--help').stdout).toContain(
        'navecss-tokens validate --source=<file> [--source=<file.css> ...]',
      )
    })
  },
)

describe(
  'AC-non-color-tokens-10: with one file, nothing changes',
  { timeout: ROW_TIMEOUT_MS },
  () => {
    it('AC-non-color-tokens-10: a passing stylesheet, a failing one and a .json source print today’s report', () => {
      write('all.css', declaring(contract))
      const [removed, ...kept] = contract
      write('short.css', declaring(kept))
      cpSync(path.join(PACKAGE_ROOT, 'tokens.json'), path.join(project.dir, 'theme.json'))

      const runs = ['all.css', 'short.css', 'theme.json'].map((file) => validateFiles(file))

      expect(runs.map(({ status }) => status)).toEqual([0, 1, 0])
      for (const run of runs) {
        expect(run.stderr).toBe('')
        expect(linesOf(run)[0]).toMatch(/^Contract names below are the emitted CSS/)
        expect(linesOf(run).at(-1)).toBe(ONE_SCOPE)
        expect(run.stdout).not.toContain('read from')
      }
      expect(linesOf(runs[0]!)).toHaveLength(3)
      expect(linesOf(runs[0]!)[1]).toMatch(/^0 missing against the manifest's own recorded /)
      expect(linesOf(runs[1]!).slice(1, 3)).toEqual(['1 missing name(s):', `  ${removed}`])
      expect(linesOf(runs[2]!).some((line) => line.includes('are emitted by'))).toBe(true)
    })

    it('AC-non-color-tokens-10: one file given twice, in any spelling, counts once', () => {
      write('all.css', declaring(contract))
      cpSync(path.join(PACKAGE_ROOT, 'tokens.json'), path.join(project.dir, 'theme.json'))

      for (const file of ['all.css', 'theme.json']) {
        const once = validateFiles(file)

        expect(validateFiles(file, file)).toEqual(once)
        expect(validateFiles(`./${file}`, file)).toEqual(once)
      }
    })

    it.each(['.json', '.css'])(
      'AC-non-color-tokens-10: a symlink to a %s file counts as that file',
      (extension) => {
        const file = `theme${extension}`
        const link = `link${extension}`
        if (extension === '.css') write(file, declaring(contract))
        else cpSync(path.join(PACKAGE_ROOT, 'tokens.json'), path.join(project.dir, file))
        symlinkSync(file, path.join(project.dir, link))

        const once = validateFiles(link)

        expect(once.status, once.stderr + once.stdout).toBe(0)
        expect(validateFiles(link, file)).toEqual(once)
      },
    )

    it.runIf(isCaseIgnored)(
      'AC-non-color-tokens-10: another letter case counts as the same file where the disk ignores case',
      () => {
        expect(validateFiles(COLOURS, COLOURS.toUpperCase())).toEqual(validateFiles(COLOURS))
      },
    )

    it('AC-non-color-tokens-10: a directory given alone still fails as a read error', () => {
      mkdirSync(path.join(project.dir, 'folder.css'))

      const run = validateFiles('folder.css')

      expect(run.status).toBe(1)
      expect(run.stdout).toBe('')
      expect(run.stderr).toContain('EISDIR')
    })

    it('AC-non-color-tokens-10: a repeated file is printed once, as it was first given', () => {
      const run = validateFiles(`./${COLOURS}`, SHEET, COLOURS)

      expect(run.status, run.stderr + run.stdout).toBe(0)
      expect(linesOf(run)[0]).toBe(readTogether(`./${COLOURS}`, SHEET))
    })

    it('AC-non-color-tokens-10: in JavaScript a list reads as the flags do, and an empty one is a usage error', async () => {
      const [sheet, colours] = [SHEET, COLOURS].map((file) => path.join(project.dir, file))

      const one = await validate({ source: sheet! })
      const several = await validate({ source: [sheet!, colours!] })
      const run = validateFiles(sheet!, colours!)

      expect(await validate({ source: [sheet!] })).toEqual(one)
      expect(several.exitCode).toBe(run.status)
      expect(several.output).toContain(readTogether(sheet!, colours!))
      expect(reportOf(several.output).at(-1)).toBe(SEVERAL_SCOPE)
      await expect(validate({ source: [] })).rejects.toBeInstanceOf(UsageError)
    })
  },
)
