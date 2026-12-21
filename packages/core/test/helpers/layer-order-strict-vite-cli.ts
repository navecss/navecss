/**
 * Real `vite build` runs for the opt-in layer order criteria: the command of a combination's Vite
 * run from a config file in a scratch app, the plugin the built package, with the option text a
 * row names, any extra config keys and command arguments, keeping the exit status, stdout and
 * stderr apart, and the files the build wrote. Not a test file.
 */
import { spawn } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { stripVTControlCharacters } from 'node:util'

import type { Combo, PageApp } from './layer-order-vite.ts'

import { FLOOR_LIGHTNINGCSS, FLOOR_VITE } from '../../src/browser-floor.ts'
import { makePageApp } from './layer-order-vite.ts'
import { VITE_PACKAGES } from './vite-app.ts'

/**
 * What one `vite build` did.
 */
export interface CliRun {
  readonly code: number | null
  readonly stdout: string
  readonly stderr: string
  /**
   * Both streams, stdout first.
   */
  readonly output: string
  /**
   * Every file under `dist`, its bytes read as Latin-1 so that byte equality is text equality.
   */
  readonly dist: Readonly<Record<string, string>>
  /**
   * Every file under each directory of `CliSettings.also`, by directory.
   */
  readonly also: Readonly<Record<string, Readonly<Record<string, string>>>>
  /**
   * The bundle as a plugin that runs just ahead of the check saw it, by file name.
   */
  readonly bundle: Readonly<Record<string, string>>
  /**
   * The scratch project's directory, removed once the build is read.
   */
  readonly root: string
}

export interface CliSettings {
  /**
   * The argument of `navePlugin(...)`, as text.
   */
  readonly plugin?: string
  /**
   * Plugins added after Nave's in `plugins`, as text, each preceded by a comma.
   */
  readonly others?: string
  /**
   * Keys added to the `build` object, as text.
   */
  readonly build?: string | undefined
  /**
   * Keys added to the config's default export, as text, each ending in a comma.
   */
  readonly config?: string
  /**
   * Words after `vite build`.
   */
  readonly args?: readonly string[]
  /**
   * Files added over the app's own.
   */
  readonly files?: Readonly<Record<string, string>>
  /**
   * Other output directories to read, besides `dist`.
   */
  readonly also?: readonly string[]
}

const CAPTURE_FILE = 'nave-capture.json'

/**
 * The config file text of a combination.
 */
function configText(combo: Combo, settings: CliSettings): string {
  const lightning =
    combo.transformer === 'lightningcss'
      ? `, lightningcss: { targets: ${JSON.stringify(FLOOR_LIGHTNINGCSS)} }`
      : ''
  return `import { writeFileSync } from 'node:fs'
import { navePlugin } from '@navecss/core/vite'

const capture = {
  name: 'nave-test-capture',
  generateBundle: {
    order: 'post',
    handler(_options, bundle) {
      const files = {}
      for (const [name, entry] of Object.entries(bundle)) {
        files[name] = entry.type === 'chunk' ? entry.code : typeof entry.source === 'string' ? entry.source : new TextDecoder().decode(entry.source)
      }
      writeFileSync(${JSON.stringify(CAPTURE_FILE)}, JSON.stringify(files))
    },
  },
}

export default {
  plugins: [capture, navePlugin(${settings.plugin ?? ''})${settings.others ?? ''}],
  css: { transformer: ${JSON.stringify(combo.transformer)}${lightning} },
${settings.config ?? ''}  build: { cssTarget: ${JSON.stringify(FLOOR_VITE)}${combo.cssMinify === false ? ', cssMinify: false' : ''}${settings.build === undefined ? '' : `, ${settings.build}`} },
}
`
}

/**
 * The `vite` command of the combination's Vite.
 */
export function viteBinOf(combo: Combo): string {
  const name = VITE_PACKAGES[combo.vite]
  if (name === undefined) throw new Error(`no package is named for Vite ${combo.vite}`)
  const manifest = createRequire(import.meta.url).resolve(`${name}/package.json`)
  return path.join(path.dirname(manifest), 'bin', 'vite.js')
}

/**
 * Every file under `directory`, by path from it.
 */
function filesUnder(directory: string, from = ''): Record<string, string> {
  if (!existsSync(directory)) return {}
  const found: Record<string, string> = {}
  const names = readdirSync(path.join(directory, from))
  for (const name of names) {
    const relative = path.posix.join(from, name)
    const full = path.join(directory, relative)
    if (statSync(full).isDirectory()) Object.assign(found, filesUnder(directory, relative))
    else found[relative] = readFileSync(full).toString('latin1')
  }
  return found
}

/**
 * Runs `node <bin> build <args>` in `root`, with the streams kept apart.
 */
function spawnBuild(
  bin: string,
  root: string,
  args: readonly string[],
): Promise<{ code: number | null; stderr: string; stdout: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [bin, 'build', ...args], {
      cwd: root,
      env: { ...process.env, NO_COLOR: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString()
    })
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString()
    })
    child.once('error', reject)
    child.once('close', (code) => {
      resolve({
        code,
        stdout: stripVTControlCharacters(stdout),
        stderr: stripVTControlCharacters(stderr),
      })
    })
  })
}

/**
 * Builds `app` through the combination's `vite build` from a config file: one command for each
 * list of words in `commands` (after `vite build`), in turn in the same project.
 */
export async function runCliSequence(
  app: PageApp,
  combo: Combo,
  settings: CliSettings,
  commands: readonly (readonly string[])[],
): Promise<CliRun[]> {
  const scratch = makePageApp({ ...app, files: { ...app.files, ...settings.files } })
  try {
    writeFileSync(path.join(scratch.root, 'vite.config.mjs'), configText(combo, settings))
    const runs: CliRun[] = []
    for (const args of commands) {
      const { code, stdout, stderr } = await spawnBuild(viteBinOf(combo), scratch.root, args)
      const capture = path.join(scratch.root, CAPTURE_FILE)
      const bundle = existsSync(capture)
        ? (JSON.parse(readFileSync(capture, 'utf8')) as Record<string, string>)
        : {}
      runs.push({
        code,
        stdout,
        stderr,
        output: `${stdout}${stderr}`,
        dist: filesUnder(path.join(scratch.root, 'dist')),
        also: Object.fromEntries(
          (settings.also ?? []).map((name) => [name, filesUnder(path.join(scratch.root, name))]),
        ),
        bundle,
        root: scratch.root,
      })
    }
    return runs
  } finally {
    scratch.dispose()
  }
}

/**
 * A `vite build --watch` that is running in a scratch project of its own.
 */
export interface Watch {
  /**
   * Both streams so far.
   */
  output(): string
  isRunning(): boolean
  /**
   * Writes `text` to the file of the project, which starts the next rebuild.
   */
  edit(file: string, text: string): void
  /**
   * Ends the watch and removes the project.
   */
  stop(): Promise<void>
}

/**
 * Starts `vite build --watch` of `app` from a config file.
 */
export function watchCli(app: PageApp, combo: Combo, settings: CliSettings = {}): Watch {
  const scratch = makePageApp({ ...app, files: { ...app.files, ...settings.files } })
  writeFileSync(path.join(scratch.root, 'vite.config.mjs'), configText(combo, settings))
  const child = spawn(process.execPath, [viteBinOf(combo), 'build', '--watch'], {
    cwd: scratch.root,
    env: { ...process.env, NO_COLOR: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let output = ''
  const collect = (chunk: Buffer): void => {
    output += stripVTControlCharacters(chunk.toString())
  }
  child.stdout.on('data', collect)
  child.stderr.on('data', collect)
  const exited = new Promise<void>((resolve) => {
    child.once('close', () => resolve())
  })
  return {
    output: () => output,
    isRunning: () => child.exitCode === null && child.signalCode === null,
    edit: (file, text) => writeFileSync(path.join(scratch.root, file), text),
    async stop() {
      child.kill()
      await exited
      scratch.dispose()
    },
  }
}

/**
 * Builds `app` through the combination's `vite build` once, with `settings.args` after it.
 */
export async function runCli(
  app: PageApp,
  combo: Combo,
  settings: CliSettings = {},
): Promise<CliRun> {
  const [run] = await runCliSequence(app, combo, settings, [settings.args ?? []])
  return run!
}

/**
 * Every line of `text` that holds a layer order text of the check (each ends with the README
 * address it names), in order.
 */
export function orderLinesOf(text: string): string[] {
  return text.split('\n').filter((line) => line.includes('/packages/core#layer-order'))
}

/**
 * How many times `part` occurs in `text`.
 */
export function countIn(text: string, part: string): number {
  return text.split(part).length - 1
}

/**
 * What one `astro build` did.
 */
export interface AstroRun {
  readonly code: number | null
  readonly stdout: string
  readonly stderr: string
}

/**
 * Runs `astro build` through Astro's command in the project at `root`.
 */
export function runAstroCli(root: string): Promise<AstroRun> {
  const bin = path.join(
    path.dirname(createRequire(import.meta.url).resolve('astro/package.json')),
    'bin',
    'astro.mjs',
  )
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [bin, 'build'], {
      cwd: root,
      env: { ...process.env, NO_COLOR: '1', ASTRO_TELEMETRY_DISABLED: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString()
    })
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString()
    })
    child.once('error', reject)
    child.once('close', (code) => {
      resolve({
        code,
        stdout: stripVTControlCharacters(stdout),
        stderr: stripVTControlCharacters(stderr),
      })
    })
  })
}
