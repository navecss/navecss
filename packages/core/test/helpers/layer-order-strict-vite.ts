/**
 * The instruments of the opt-in layer order criteria for the Vite plugin: a driver that runs the
 * plugin's own hooks (an output's start, its two generate steps, its write, a closing bundle)
 * through a recording context, the printed record of a run (every context call, every call to the
 * environment's logger, every console call and every stream write, in order, with the outcome).
 * Not a test file.
 */
/* eslint-disable max-lines -- one driver and its fixtures stay together */
/* eslint-disable no-console -- the instrument records what the code under test prints to the console, so it replaces each console method for the length of one call */
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import type { navePlugin as NavePluginFunction, NaveViteOptions } from '../../src/vite.ts'

import { navePlugin } from '../../src/vite.ts'
import { layersStatement } from './astro-readme.ts'

export const CORE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')

export type Channel =
  | 'console.debug'
  | 'console.error'
  | 'console.info'
  | 'console.log'
  | 'console.warn'
  | 'ctx.error'
  | 'ctx.info'
  | 'ctx.warn'
  | 'logger.error'
  | 'logger.info'
  | 'logger.warn'
  | 'stderr'
  | 'stdout'

/**
 * One thing a run printed, on the channel it was printed through.
 */
export interface Printed {
  readonly channel: Channel
  readonly text: string
}

/**
 * What a call of the driver printed, and how it ended.
 */
export interface Printout {
  readonly calls: readonly Printed[]
  readonly outcome: 'resolved' | 'threw'
  /**
   * The thrown error's message, `''` when the call resolved.
   */
  readonly message: string
}

/**
 * The text of a chunk written to a stream.
 */
const textOf = (chunk: string | Uint8Array): string =>
  typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8')

const CONSOLE_CHANNELS = ['debug', 'error', 'info', 'log', 'warn'] as const

/**
 * Runs `work` with every console call and every stream write recorded into `calls`, restoring all
 * of them afterwards.
 */
function recording(calls: Printed[], work: () => void): void {
  // eslint-disable-next-line @typescript-eslint/unbound-method -- each method is put back as it was, never called through this reference
  const saved = CONSOLE_CHANNELS.map((name) => [name, console[name]] as const)
  const out = process.stdout.write.bind(process.stdout)
  const err = process.stderr.write.bind(process.stderr)
  for (const name of CONSOLE_CHANNELS) {
    console[name] = (...args: unknown[]): void => {
      calls.push({ channel: `console.${name}`, text: args.map(String).join(' ') })
    }
  }
  process.stdout.write = (chunk: string | Uint8Array): boolean => {
    calls.push({ channel: 'stdout', text: textOf(chunk) })
    return true
  }
  process.stderr.write = (chunk: string | Uint8Array): boolean => {
    calls.push({ channel: 'stderr', text: textOf(chunk) })
    return true
  }
  try {
    work()
  } finally {
    for (const [name, original] of saved) console[name] = original
    process.stdout.write = out
    process.stderr.write = err
  }
}

/**
 * The error a recording context's `error` throws, as Rollup's context would.
 */
class Stopped extends Error {}

/**
 * A bundle entry holding an HTML page, a CSS asset or a chunk.
 */
export type Entry =
  | { fileName: string; source: string; type: 'asset' }
  | { code: string; fileName: string; type: 'chunk' }

export type Bundle = Readonly<Record<string, Entry>>

/**
 * A bundle of the HTML pages in `pages` (file name to text), and the other `files` (file name to
 * text; a `.js` file is a chunk, anything else an asset).
 */
export function bundleOf(
  pages: Readonly<Record<string, string>>,
  files: Readonly<Record<string, string>> = {},
): Bundle {
  const entries: Record<string, Entry> = {}
  for (const [fileName, source] of Object.entries(pages)) {
    entries[fileName] = { type: 'asset', fileName, source }
  }
  for (const [fileName, text] of Object.entries(files)) {
    entries[fileName] = fileName.endsWith('.js')
      ? { type: 'chunk', fileName, code: text }
      : { type: 'asset', fileName, source: text }
  }
  return entries
}

/**
 * An environment the way Vite hands one to a hook: a name and the consumer it builds for.
 */
export interface Environment {
  readonly name: string
  readonly config: {
    readonly build: { readonly watch?: object }
    readonly command: string
    readonly consumer: 'client' | 'server'
    readonly inlineConfig: object
    readonly root: string
  }
  logger: Logger
  readonly plugins: readonly []
}

interface Logger {
  error(message: string): void
  info(message: string): void
  warn(message: string): void
}

/**
 * One build of one `navePlugin()` call, driven hook by hook.
 */
export interface Driver {
  /**
   * An environment of this build: a client one by default, not watching.
   */
  environment(name?: string, consumer?: 'client' | 'server', watch?: object): Environment
  /**
   * The start of a build, which Vite 8 calls before each output and a watch build before each
   * rebuild.
   */
  start(environment: Environment): Printout
  /**
   * One output as Vite runs it: its start, its two generate steps (the pre-ordered one, then the
   * post-ordered one) over `bundle` and, when they pass, its write. A failed generate step ends it
   * there, and no `renderError` is called, since Vite calls none for that.
   */
  generate(environment: Environment, bundle: Bundle): Printout
  /**
   * The closing of the environment's bundle.
   */
  close(environment: Environment): Printout
  /**
   * An output another plugin's step fails as its chunks render: started, `renderError`, and never
   * written.
   */
  failed(environment: Environment): Printout
}

/**
 * Runs `work` against a recording context for `environment`, and reports what it printed and
 * whether it stopped the build.
 */
function runner(environment: Environment, work: (ctx: Context) => void): Printout {
  const calls: Printed[] = []
  const logged =
    (channel: Channel) =>
    (message: string): void => {
      calls.push({ channel, text: message })
    }
  // The record is kept on the environment object, so the object itself is handed to every hook and
  // its logger is pointed at this run.
  environment.logger = {
    error: logged('logger.error'),
    info: logged('logger.info'),
    warn: logged('logger.warn'),
  }
  const ctx: Context = {
    environment,
    warn: (warning) => {
      calls.push({
        channel: 'ctx.warn',
        text: typeof warning === 'string' ? warning : warning.message,
      })
    },
    info: (message) => {
      calls.push({ channel: 'ctx.info', text: message })
    },
    error: (error) => {
      calls.push({ channel: 'ctx.error', text: error.message })
      throw new Stopped(error.message)
    },
  }
  let message: string | undefined
  recording(calls, () => {
    try {
      work(ctx)
    } catch (error) {
      if (!(error instanceof Stopped)) throw error
      message = error.message
    }
  })
  return { calls, outcome: message === undefined ? 'resolved' : 'threw', message: message ?? '' }
}

/**
 * Starts a build of the plugin `make` returns for `options`, as a host resolves its config: the
 * call itself is recorded too, so a plugin that prints when made shows.
 */
export function drive(
  options?: NaveViteOptions,
  make: typeof NavePluginFunction = navePlugin,
  publicFiles: Readonly<Record<string, string>> = {},
): Driver {
  const plugins = options === undefined ? make() : make(options)
  const [nave, collect] = plugins as unknown as [Hooked, Hooked]
  const inlineConfig = {}
  const root = path.join(os.tmpdir(), 'nave-strict-vite-root')
  const publicDir = publicDirectory(publicFiles)
  nave.configResolved({
    root,
    command: 'build',
    base: '/',
    publicDir,
    inlineConfig,
    logger: { warn: () => 0 },
    plugins: [],
  })
  const run = runner
  return {
    environment: (name = 'client', consumer = 'client', watch) => ({
      name,
      config: {
        build: watch === undefined ? {} : { watch },
        command: 'build',
        consumer,
        inlineConfig,
        root,
      },
      logger: SILENT_LOGGER,
      plugins: [],
    }),
    start: (environment) =>
      run(environment, (ctx) => {
        void collect.buildStart?.call(ctx)
      }),
    generate: (environment, bundle) =>
      run(environment, (ctx) => {
        nave.renderStart?.call(ctx)
        collect.generateBundle!.handler.call(ctx, {}, bundle)
        nave.generateBundle!.handler.call(ctx, {}, bundle, true)
        nave.writeBundle?.handler.call(ctx)
      }),
    close: (environment) =>
      run(environment, (ctx) => {
        nave.closeBundle?.call(ctx)
      }),
    failed: (environment) =>
      run(environment, (ctx) => {
        nave.renderStart?.call(ctx)
        nave.renderError?.call(ctx)
      }),
  }
}

/**
 * A directory holding `files`, as a build's `public/`; the empty string when there are none. It is
 * left to the operating system's temporary directory.
 */
function publicDirectory(files: Readonly<Record<string, string>>): string {
  const names = Object.keys(files)
  if (names.length === 0) return ''
  const directory = mkdtempSync(path.join(os.tmpdir(), 'nave-strict-public-'))
  for (const name of names) {
    mkdirSync(path.dirname(path.join(directory, name)), { recursive: true })
    writeFileSync(path.join(directory, name), files[name]!)
  }
  return directory
}

/**
 * The logger of an environment no hook is running for.
 */
const SILENT_LOGGER: Logger = { error: () => 0, info: () => 0, warn: () => 0 }

interface Context {
  readonly environment: Environment
  error(error: { message: string }): never
  info(message: string): void
  warn(warning: string | { message: string }): void
}

interface Hooked {
  buildStart?(this: Context): Promise<void> | void
  closeBundle?(this: Context): void
  configResolved(config: object): void
  generateBundle?: {
    handler(this: Context, options: object, bundle: Bundle, isWrite?: boolean): void
  }
  renderError?(this: Context): void
  renderStart?(this: Context): void
  writeBundle?: { handler(this: Context): void }
}

/**
 * The record of a plugin made and then driven by `work`: what making it printed, in front of what
 * `work` returns.
 */
export function madeSilently(make: () => unknown): Printout {
  const calls: Printed[] = []
  let message = ''
  let outcome: Printout['outcome'] = 'resolved'
  recording(calls, () => {
    try {
      make()
    } catch (error) {
      outcome = 'threw'
      message = (error as Error).message
    }
  })
  return { calls, outcome, message }
}

/**
 * Every page of the fixtures is `<head>` content followed by nothing else; the order statement of
 * the README is `S`.
 */
export const S = layersStatement()

/**
 * An HTML page whose `<head>` holds `head`.
 */
export const page = (head: string): string => `<!doctype html><html><head>${head}</head></html>`

/**
 * The pages the rows use, by what the check makes of each:
 * - `holds`: Nave's statement alone;
 * - `silent`: no Nave layer at all;
 * - `some`: one of the seven names, and not all;
 * - `inverted`: `overrides` registered ahead of Nave's statement;
 * - `external`: another site's stylesheet ahead of Nave's statement (cannot be read).
 */
export const PAGES = {
  holds: page(`<style>${S}</style>`),
  silent: page('<p>no stylesheet</p>'),
  some: page('<style>@layer reset;</style>'),
  inverted: page(`<style>@layer overrides;</style><style>${S}</style>`),
  external: page(
    `<link rel="stylesheet" href="https://cdn.example.test/ext.css"><style>${S}</style>`,
  ),
} as const
