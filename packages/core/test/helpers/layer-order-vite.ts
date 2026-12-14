/**
 * Real Vite builds of a page for the layer order criteria. A build runs on one combination of
 * Vite, CSS transformer and `cssMinify`, in process or through the `vite build` command from a
 * config file, and keeps the bundle the plugin's check reads (taken by a plugin that runs just
 * before it), what it printed and whether it failed. What the page computes is
 * `layer-order-vite-browser.ts`'s. Not a test file.
 */
import { spawn } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { type BuildOptions, createLogger, type PluginOption } from 'vite'

import type { NaveViteOptions } from '../../src/vite.ts'

import { FLOOR_LIGHTNINGCSS, FLOOR_VITE } from '../../src/browser-floor.ts'
import { navePlugin } from '../../src/vite.ts'
import { makeUsedApp } from './used-atoms-app.ts'
import {
  appConfig,
  type ScratchApp,
  type Transformer,
  VITE_APIS,
  VITE_PACKAGES,
} from './vite-app.ts'

/**
 * One Vite, one CSS transformer, and `cssMinify` left to Vite (`undefined`) or `false`.
 */
export interface Combo {
  readonly vite: string
  readonly transformer: Transformer
  readonly cssMinify: false | undefined
}

export const COMBOS: readonly Combo[] = Object.keys(VITE_APIS).flatMap((vite) =>
  (['postcss', 'lightningcss'] as const).flatMap((transformer) =>
    [undefined, false as const].map((cssMinify) => ({ vite, transformer, cssMinify })),
  ),
)

/**
 * The four combinations with Vite's own `cssMinify`: both Vites, both transformers.
 */
export const MINIFIED: readonly Combo[] = COMBOS.filter((combo) => combo.cssMinify === undefined)

/**
 * A combination's name, for a row's title.
 */
export function comboName(combo: Combo): string {
  return `Vite ${combo.vite}, ${combo.transformer}, cssMinify ${String(combo.cssMinify ?? 'default')}`
}

/**
 * A page app: its files (`index.html`, `src/`, `public/`), and the stylesheets another site serves,
 * by URL.
 */
export interface PageApp {
  readonly files: Readonly<Record<string, string>>
  readonly external?: Readonly<Record<string, string>>
}

/**
 * What a build of a page app did.
 */
export interface PageBuild {
  readonly failed: boolean
  /**
   * The failure's text, `''` when the build passed.
   */
  readonly error: string
  /**
   * Every warning the build printed.
   */
  readonly warnings: readonly string[]
  /**
   * The bundle as the plugin's check read it: each file's text, by file name.
   */
  readonly files: Readonly<Record<string, string>>
  readonly root: string
}

const CAPTURE_FILE = 'nave-capture.json'

/**
 * A plugin that records the bundle into `into`, in the post-ordered pass, ahead of the plugin's.
 */
function capturePlugin(into: Record<string, string>): PluginOption {
  return {
    name: 'nave-test-capture',
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const decoder = new TextDecoder()
        for (const [name, entry] of Object.entries(bundle)) {
          if (entry.type === 'chunk') into[name] = entry.code
          else
            into[name] =
              typeof entry.source === 'string' ? entry.source : decoder.decode(entry.source)
        }
      },
    },
  }
}

/**
 * Makes the app on disk, with `@navecss/core` installed as the package under test.
 */
export function makePageApp(app: PageApp): ScratchApp {
  return makeUsedApp(app.files)
}

/**
 * Builds `app` in process on `combo`, the plugin from the source, with `options`.
 */
export async function buildPage(
  app: PageApp,
  combo: Combo,
  options: NaveViteOptions = {},
  build: BuildOptions = {},
): Promise<PageBuild> {
  const scratch = makePageApp(app)
  try {
    return await buildIn(scratch.root, combo, [navePlugin(options)], build)
  } finally {
    scratch.dispose()
  }
}

/**
 * Builds the app at `root` in process on `combo` with `plugins` after the capturing one.
 */
export async function buildIn(
  root: string,
  combo: Combo,
  plugins: PluginOption[],
  build: BuildOptions = {},
): Promise<PageBuild> {
  const files: Record<string, string> = {}
  const warnings: string[] = []
  const logger = createLogger('silent')
  logger.warn = (message) => {
    warnings.push(message)
  }
  const config = appConfig(root, combo.transformer, [capturePlugin(files), ...plugins], {
    build: { ...(combo.cssMinify !== undefined && { cssMinify: combo.cssMinify }), ...build },
  })
  try {
    await VITE_APIS[combo.vite]!.build({ ...config, customLogger: logger })
    return { failed: false, error: '', warnings, files, root }
  } catch (error) {
    return { failed: true, error: (error as Error).message, warnings, files, root }
  }
}

/**
 * The config file of a page app built through the `vite build` command.
 */
function configText(combo: Combo): string {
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
  plugins: [capture, navePlugin()],
  css: { transformer: ${JSON.stringify(combo.transformer)}${lightning} },
  build: { cssTarget: ${JSON.stringify(FLOOR_VITE)}${combo.cssMinify === false ? ', cssMinify: false' : ''} },
}
`
}

/**
 * The `vite` command of the combination's Vite.
 */
function viteBin(combo: Combo): string {
  const name = VITE_PACKAGES[combo.vite]
  if (name === undefined) throw new Error(`no package is named for Vite ${combo.vite}`)
  const manifest = createRequire(import.meta.url).resolve(`${name}/package.json`)
  return path.join(path.dirname(manifest), 'bin', 'vite.js')
}

/**
 * Runs `node <bin> build` in `root`, resolving to its exit code and everything it printed.
 */
function runBuild(bin: string, root: string): Promise<{ code: number | null; output: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [bin, 'build'], {
      cwd: root,
      env: { ...process.env, NO_COLOR: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let output = ''
    const keep = (chunk: Buffer): void => {
      output += chunk.toString()
    }
    child.stdout.on('data', keep)
    child.stderr.on('data', keep)
    child.once('error', reject)
    child.once('close', (code) => {
      resolve({ code, output })
    })
  })
}

/**
 * Builds `app` through the combination's `vite build` command from a config file, the plugin the
 * built package. Its printed output is the one warning, and the failure's text when it fails.
 */
export async function buildPageCli(app: PageApp, combo: Combo): Promise<PageBuild> {
  const scratch = makePageApp(app)
  try {
    writeFileSync(path.join(scratch.root, 'vite.config.mjs'), configText(combo))
    const { code, output } = await runBuild(viteBin(combo), scratch.root)
    const capture = path.join(scratch.root, CAPTURE_FILE)
    const files = existsSync(capture)
      ? (JSON.parse(readFileSync(capture, 'utf8')) as Record<string, string>)
      : {}
    return {
      failed: code !== 0,
      error: code === 0 ? '' : output,
      warnings: [output],
      files,
      root: scratch.root,
    }
  } finally {
    scratch.dispose()
  }
}

/**
 * The layer order check's warnings among what the build printed, one per message: each is one line
 * that opens `nave: the layer order on`.
 */
export function orderWarnings(build: PageBuild): string[] {
  return build.warnings
    .join('\n')
    .matchAll(/nave: the layer order on [^\n]*/g)
    .map((match) => match[0])
    .toArray()
}

/**
 * The layer order check's inversion messages in the build's failure, one per page.
 */
export function orderFailures(build: PageBuild): string[] {
  return build.error
    .matchAll(/nave: the layers on [^\n]*?See "Layer order"[^\n]*?#layer-order/g)
    .map((match) => match[0])
    .toArray()
}

/**
 * Whether the build failed on the layer order check.
 */
export function isOrderFailure(build: PageBuild): boolean {
  return build.failed && orderFailures(build).length > 0
}

const builds = new Map<string, Promise<PageBuild>>()

/**
 * The build `make` makes, once per `key` in a test file: rows that read the same build share it.
 */
export function builtOnce(key: string, make: () => Promise<PageBuild>): Promise<PageBuild> {
  const known = builds.get(key)
  if (known !== undefined) return known
  const started = make()
  builds.set(key, started)
  return started
}

/**
 * The entry stylesheet of a page's bundle: the CSS asset whose name starts `assets/index-`.
 */
export function entryCss(build: PageBuild): { readonly css: string; readonly name: string } {
  const name = Object.keys(build.files).find((file) => /^assets\/index-.*\.css$/.test(file))
  if (name === undefined)
    throw new Error(`the bundle holds no entry stylesheet: ${Object.keys(build.files).join(', ')}`)
  return { name, css: build.files[name]! }
}
