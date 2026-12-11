/**
 * Fixtures for the plugin's browser-floor default: the floor and Vite's previous default targets in
 * both of Vite's spellings, a scratch app that imports Nave's tokens beside CSS of its own, configs
 * that state no target at all, the reference build that states the floor by hand, scratch plugins
 * that set the floor the wrong ways (the controls), a `vite build` command on either Vite, and the
 * warning's text as the plugin's documentation specifies it.
 */
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  type InlineConfig,
  type PluginOption,
  type ResolvedConfig,
  resolveConfig as resolveOnNewest,
} from 'vite'
import * as viteFloor from 'vite-floor'

import type { CliResult } from './vite-cli.ts'

import { FLOOR_LIGHTNINGCSS, FLOOR_VITE } from '../../src/browser-floor.ts'
import { type ScratchApp, type Transformer, VITE_APIS, type ViteApi } from './vite-app.ts'

const CORE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')

/**
 * The floor as Vite's list and as Lightning CSS's object, read from the one source.
 */
export const FLOOR: string[] = [...FLOOR_VITE]
export const FLOOR_LC: Record<string, number> = { ...FLOOR_LIGHTNINGCSS }

/**
 * The targets Vite 8.2.1 and 8.3.5 give `'baseline-widely-available'`, spelled out, so a row that
 * used to reach them by stating nothing still reaches them once the plugin sets the floor.
 */
export const OLD: string[] = ['chrome111', 'edge111', 'firefox114', 'safari16.4', 'ios16.4']
export const OLD_LC: Record<string, number> = {
  chrome: 111 << 16,
  edge: 111 << 16,
  firefox: 114 << 16,
  safari: (16 << 16) | (4 << 8),
  ios_saf: (16 << 16) | (4 << 8),
}

export const TRANSFORMERS: readonly Transformer[] = ['postcss', 'lightningcss']

/**
 * A Vite to run on, with the `resolveConfig` and the command-line entry of that version.
 */
export interface FloorApi extends ViteApi {
  readonly resolveConfig: typeof resolveOnNewest
  readonly bin: string
}

const require = createRequire(import.meta.url)

/**
 * The `bin/vite.js` of the package named `name`.
 */
function binOf(name: string): string {
  return path.join(path.dirname(require.resolve(`${name}/package.json`)), 'bin', 'vite.js')
}

export const FLOOR_APIS: Readonly<Record<string, FloorApi>> = {
  '8.2.1': {
    ...VITE_APIS['8.2.1']!,
    resolveConfig: viteFloor.resolveConfig as unknown as typeof resolveOnNewest,
    bin: binOf('vite-floor'),
  },
  'newest 8.x': {
    ...VITE_APIS['newest 8.x']!,
    resolveConfig: resolveOnNewest,
    bin: binOf('vite'),
  },
}

/**
 * The app's own CSS: one `light-dark()`, one nested rule, the prefixed properties Vite adds or
 * keeps depending on the target, and a `color-mix()`.
 */
export const OWN_CSS = [
  '.card { color: light-dark(#111, #eee); &:hover { color: red; } }',
  '.glass { -webkit-backdrop-filter: blur(4px); backdrop-filter: blur(4px); }',
  '.mask { -webkit-mask-image: none; mask-image: none; }',
  '.pick { -webkit-user-select: none; user-select: none; }',
  '.text { text-size-adjust: 100%; }',
  '.mix { background: color-mix(in oklch, red, blue); }',
  '',
].join('\n')

/**
 * The tokens app: Nave's tokens stylesheet and the app's own CSS, imported by `src/main.js`.
 */
export const TOKENS_APP: Readonly<Record<string, string>> = {
  'index.html': '<!doctype html><script type="module" src="/src/main.js"></script>',
  'src/main.js': "import '@navecss/tokens/css'\nimport './app.css'\n",
  'src/app.css': OWN_CSS,
}

/**
 * A config that states no target: no `build.cssTarget`, no `build.target`, no
 * `css.lightningcss.targets`, unless `extra` adds one.
 */
export function bareConfig(
  root: string,
  transformer: Transformer,
  plugins: PluginOption[],
  extra: InlineConfig = {},
): InlineConfig {
  return {
    root,
    cacheDir: path.join(root, '.vite'),
    configFile: false,
    logLevel: 'silent',
    ...extra,
    plugins: [...plugins, ...(extra.plugins ?? [])],
    build: { write: false, ...extra.build },
    css: { transformer, ...extra.css },
  }
}

/**
 * The reference build for `transformer`: no plugin, the floor stated by hand in each key the
 * transformer reads.
 */
export function refConfig(
  root: string,
  transformer: Transformer,
  extra: InlineConfig = {},
): InlineConfig {
  return bareConfig(root, transformer, [], {
    ...extra,
    build: { cssTarget: FLOOR, ...extra.build },
    css: {
      ...(transformer === 'lightningcss' && { lightningcss: { targets: FLOOR_LC } }),
      ...extra.css,
    },
  })
}

/**
 * How many `light-dark(` calls `css` holds.
 */
export function lightDarkCount(css: string): number {
  return css.split('light-dark(').length - 1
}

/**
 * The CSS assets of a build's outputs only, by file name.
 */
export function cssAssets(assets: Readonly<Record<string, string>>): Record<string, string> {
  return Object.fromEntries(Object.entries(assets).filter(([name]) => name.endsWith('.css')))
}

/**
 * Each environment's resolved `build.cssTarget`, by environment name.
 */
export function cssTargetsOf(config: ResolvedConfig): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(config.environments).map(([name, options]) => [name, options.build.cssTarget]),
  )
}

/**
 * M1, a control: the floor from a normal-order `config` hook with no guard.
 */
export function mutantM1(): PluginOption {
  return { name: 'mutant-m1', config: () => ({ build: { cssTarget: [...FLOOR] } }) }
}

/**
 * M2, a control: guarded on `build.cssTarget`, still a normal-order `config` hook.
 */
export function mutantM2(): PluginOption {
  return {
    name: 'mutant-m2',
    config: (config) =>
      config.build?.cssTarget === undefined ? { build: { cssTarget: [...FLOOR] } } : undefined,
  }
}

/**
 * M3, a control: a `configEnvironment` hook ordered `post`, guarded on `build.cssTarget` alone.
 */
export function mutantM3(): PluginOption {
  return {
    name: 'mutant-m3',
    configEnvironment: {
      order: 'post',
      handler: (_name, options) =>
        options.build?.cssTarget === undefined ? { build: { cssTarget: [...FLOOR] } } : undefined,
    },
  }
}

/**
 * Runs `vite build` on `api`'s command line in `app`, with `args` after it, and returns the exit
 * code and the merged stdout and stderr.
 */
export function runViteCli(
  app: ScratchApp,
  api: FloorApi,
  args: readonly string[] = [],
): Promise<CliResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [api.bin, 'build', ...args], {
      cwd: app.root,
      env: { ...process.env, NO_COLOR: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let output = ''
    child.stdout.on('data', (chunk: Buffer) => {
      output += chunk.toString()
    })
    child.stderr.on('data', (chunk: Buffer) => {
      output += chunk.toString()
    })
    child.once('error', reject)
    child.once('close', (code) => {
      resolve({ code, output })
    })
  })
}

/**
 * The import line of a config file that runs the built plugin, by absolute path, so the scratch
 * app needs nothing installed.
 */
export const BUILT_PLUGIN_IMPORT = `import { navePlugin } from ${JSON.stringify(
  path.join(CORE_ROOT, 'dist', 'vite.js'),
)}`
