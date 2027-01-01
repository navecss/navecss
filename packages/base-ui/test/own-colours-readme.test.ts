/**
 * The setup `@navecss/tokens`'s README prints under "Your own colours", followed as printed in a
 * project of its own: the two stylesheets at the paths the README names, with copies of the built
 * packages installed, bundled by Vite, checked with the README's `validate` command and linted with
 * the README's rule block. It runs here because this package installs all three packages it needs;
 * `@navecss/tokens` cannot depend on `@navecss/core`.
 */
import { spawnSync } from 'node:child_process'
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import postcss from 'postcss'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { fencesOf } from './support/readme.ts'
import { PACKAGE_DIR } from './support/stylesheet.ts'

const PACKAGES = path.resolve(PACKAGE_DIR, '..')
const PROCESS_TIMEOUT_MS = 120_000
const COLOURS_FILE = 'src/styles/colors.css'
const CONTRACT_ORDER = [
  'tokens.defaults',
  'tokens.presets',
  'reset',
  'atomic',
  'components.nave',
  'components.consumer',
  'overrides',
]

const project = { dir: '' }

const write = (file: string, text: string): void => {
  const target = path.join(project.dir, file)
  mkdirSync(path.dirname(target), { recursive: true })
  writeFileSync(target, text)
}

/**
 * The fenced blocks of the README's section, in order.
 */
function sectionFences(): readonly { body: string; language: string }[] {
  const readme = readFileSync(path.join(PACKAGES, 'tokens/README.md'), 'utf8')
  const start = readme.indexOf('## Your own colours\n')
  if (start === -1) throw new Error('the tokens README has no section "Your own colours"')
  return fencesOf(readme.slice(start, readme.indexOf('\n## ', start)))
}

/**
 * The section's one block that `isWanted` accepts.
 */
function blockOf(language: string, needle: string): string {
  const found = sectionFences().filter(
    (fence) => fence.language === language && fence.body.includes(needle),
  )
  if (found.length !== 1) throw new Error(`${found.length} ${language} blocks hold "${needle}"`)
  return found[0]!.body
}

/**
 * Installs copies of the built packages, and links what they depend on.
 */
function install(): void {
  const modules = path.join(project.dir, 'node_modules')
  const files = {
    core: ['package.json', 'dist'],
    'stylelint-config': ['package.json', 'index.js', 'declared-custom-properties.js'],
    tokens: ['package.json', 'dist', 'tokens.json'],
  }
  for (const [name, entries] of Object.entries(files)) {
    for (const entry of entries) {
      cpSync(path.join(PACKAGES, name, entry), path.join(modules, '@navecss', name, entry), {
        recursive: true,
      })
    }
  }
  const linter = path.join(PACKAGES, 'stylelint-config/node_modules')
  for (const [name, from] of [
    ['postcss', linter],
    ['postcss-value-parser', linter],
    ['stylelint', linter],
    ['stylelint-declaration-strict-value', linter],
    ['vite', path.join(PACKAGE_DIR, 'node_modules')],
  ] as const) {
    symlinkSync(realpathSync(path.join(from, name)), path.join(modules, name), 'dir')
  }
}

interface Run {
  readonly output: string
  readonly status: number | null
  readonly stdout: string
}

function run(script: string, ...args: readonly string[]): Run {
  const { status, stderr, stdout } = spawnSync(
    process.execPath,
    [path.join(project.dir, 'node_modules', script), ...args],
    { cwd: project.dir, encoding: 'utf8', killSignal: 'SIGKILL', timeout: PROCESS_TIMEOUT_MS },
  )
  return { output: `${stdout}${stderr}`, status, stdout }
}

beforeAll(() => {
  const scratch = mkdtempSync(path.join(tmpdir(), 'nave-own-colours-'))
  project.dir = realpathSync(scratch)
  install()
  write('package.json', '{"private":true,"type":"module"}')
  write('index.html', '<!doctype html><script type="module" src="/src/main.js"></script>')
  write('src/main.js', "import './app.css'\n")
})

afterAll(() => {
  if (project.dir !== '') rmSync(project.dir, { force: true, recursive: true })
})

const appBlock = (): string => blockOf('css', '/* app.css */')
const coloursBlock = (): string => blockOf('css', '/* styles/colors.css */')

function writeReadmeStylesheets(): void {
  write('src/app.css', `${appBlock()}\n`)
  write(COLOURS_FILE, `${coloursBlock()}\n`)
}

const contractColours = (): string[] =>
  (
    JSON.parse(readFileSync(path.join(PACKAGES, 'tokens/dist/core-contract.json'), 'utf8')) as {
      tokens: string[]
    }
  ).tokens.filter((name) => name.startsWith('--nave-color-'))

/**
 * The names of the contract's layers in the order `css` first registers them.
 */
function registeredLayers(css: string): string[] {
  const names: string[] = []
  postcss.parse(css).walkAtRules('layer', (rule) => {
    names.push(...rule.params.split(',').map((name) => name.trim()))
  })
  return [...new Set(names)].filter((name) => CONTRACT_ORDER.includes(name))
}

describe('AC-non-color-tokens-12: the README’s setup works as printed', () => {
  it('AC-non-color-tokens-12: its stylesheets build, and the layers register in Nave’s order', () => {
    writeReadmeStylesheets()

    const built = run('vite/bin/vite.js', 'build')

    expect(built.status, built.output).toBe(0)

    const assets = path.join(project.dir, 'dist/assets')
    const sheets = existsSync(assets)
      ? readdirSync(assets).filter((name) => name.endsWith('.css'))
      : []

    expect(sheets).toHaveLength(1)

    const css = readFileSync(path.join(assets, sheets[0]!), 'utf8')
    const layers = registeredLayers(css)

    expect(layers).toEqual(CONTRACT_ORDER.filter((name) => layers.includes(name)))
    expect(layers).toEqual(
      expect.arrayContaining(['tokens.defaults', 'tokens.presets', 'reset', 'atomic']),
    )
    expect(css).toMatch(/--nave-spacing-content-md:/)
    expect(css).toContain('--nave-color-surface-base')
  })

  it('AC-non-color-tokens-12: its validate command names the contract’s colours the example leaves out, and passes once they are added', () => {
    writeReadmeStylesheets()
    const [bin, ...args] = blockOf('bash', 'navecss-tokens validate').trim().split(/\s+/)
    const validate = (): Run => run('@navecss/tokens/dist/lib/bin.js', ...args)
    const declared = coloursBlock()
    const left = contractColours().filter((name) => !declared.includes(`${name}:`))

    expect(bin).toBe('navecss-tokens')
    expect(left.length).toBeGreaterThan(0)
    expect(left.length).toBeLessThan(contractColours().length)

    const first = validate()
    const named = first.stdout
      .split('\nNote: ', 1)[0]!
      .split('\n')
      .filter((line) => line.startsWith('  --'))

    expect(first.status, first.output).toBe(1)
    expect(named.map((line) => line.trim())).toEqual(left)

    const added = left.map((name) => `    ${name}: red;`).join('\n')
    write(
      COLOURS_FILE,
      declared.replace('  :root {\n', () => `  :root {\n${added}\n`),
    )

    const second = validate()

    expect(second.status, second.output).toBe(0)
  })
})

/**
 * What Stylelint reports for the project's own CSS under `rules`, by the text of each report.
 */
function lintWith(rules: Record<string, unknown>): string[] {
  write('.stylelintrc.json', JSON.stringify({ extends: '@navecss/stylelint-config', ...rules }))
  const linted = run('stylelint/bin/stylelint.mjs', '--formatter', 'json', 'src/card.css')
  // Stylelint prints its report to stderr when it has something to report.
  const report = linted.output.slice(linted.output.indexOf('['))
  const [file] = JSON.parse(report) as {
    invalidOptionWarnings: unknown[]
    warnings: { text: string }[]
  }[]
  expect(file?.invalidOptionWarnings).toEqual([])
  return file!.warnings.map(({ text }) => text)
}

describe('AC-non-color-tokens-12: the README’s Stylelint rule block reports the colour nobody declares', () => {
  const UNDECLARED = '--nave-color-action-primary'
  const CARD = `.card {\n  color: var(${UNDECLARED});\n  background-color: var(--nave-color-surface-base);\n  padding: var(--nave-spacing-content-md);\n}\n`

  it('AC-non-color-tokens-12: only the undeclared colour is reported', () => {
    writeReadmeStylesheets()
    write('src/card.css', CARD)

    expect(coloursBlock()).not.toContain(UNDECLARED)

    const reports = lintWith(
      JSON.parse(blockOf('json', 'declared-custom-properties')) as Record<string, unknown>,
    )

    expect(reports).toHaveLength(1)
    expect(reports[0]).toContain(UNDECLARED)
  })

  it('AC-non-color-tokens-12: control, the rule at its default misses it', () => {
    writeReadmeStylesheets()
    write('src/card.css', CARD)

    expect(lintWith({})).toEqual([])
  })
})
