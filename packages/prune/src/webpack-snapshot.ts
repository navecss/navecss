/**
 * What `withNave()` does to webpack's config, for five ways webpack keeps something it should
 * build again: a stylesheet, in the first three, in the fourth a module whose imports lead elsewhere
 * now, and in the fifth a module reached through a symbolic link that does.
 *
 * The plugin it adds, for the first two (`stale-stylesheet-plugin.ts`): a stylesheet webpack lost
 * the record of, and one built before a dot-named page or folder came or went. It also keeps webpack
 * from reading the directories of a stylesheet where symbolic links loop.
 *
 * This package's version, added to the version of the cache webpack saves to disk: the plugin acts
 * only on a stylesheet built with it, and a cache saved by an earlier release of this package can
 * hold a stale one that webpack never builds. With a `next.config.ts` webpack does not notice
 * that this package was upgraded, so it would keep using that cache.
 *
 * A digest of what decides where an import goes in the project's `tsconfig.json` (or the file
 * `typescript.tsconfigPath` names in its place) or `jsconfig.json`, the configs it extends and
 * those Next.js reads when it looks for where `paths` start, added to the same version when one of
 * them sets `paths` or `baseUrl` or cannot be parsed: those
 * two as written, which files extend which, which of them Next.js finds when it looks for where
 * `paths` start, and the text of a config that cannot be parsed. Webpack does not know that config,
 * so after an edit to `paths` or `baseUrl` a saved cache still holds the components the old aliases
 * led to. This package reads the config as it is now, so the page would show one component and the
 * stylesheet hold the rules of another. An edit to `extends` drops the cache even when no import
 * moves; one to a setting such as `strict`, in a config that parses, leaves the digest as it was,
 * and the cache in use. Webpack takes the version once, when it starts, so what a running
 * `next dev` resolves after an edit is saved under the digest from before it, and can come back when
 * the edit is undone.
 *
 * A random part, added last to the same version once a symbolic link webpack went through has led
 * elsewhere, or when that cannot be known (`saved-links.ts`, which also gives the plugin that keeps
 * the list of those links).
 *
 * All of this can only make webpack build more: where links loop, webpack makes no record of the
 * stylesheet and builds it each time. None of it makes webpack skip a module, or changes what
 * another module or loader reads.
 */
import { readFileSync } from 'node:fs'

import type { ConfigFile } from './config-chain.ts'
import type { CachePlace } from './saved-links.ts'
import type { Webpack } from './stale-stylesheet-plugin.ts'

import { extendsChain, resolverConfigs, startChain } from './config-chain.ts'
import { READINGS } from './config-extends.ts'
import { digestOf } from './digest.ts'
import { ignoringFailure } from './ignoring-failure.ts'
import { compilerOptionsOf } from './path-aliases.ts'
import { savedLinks } from './saved-links.ts'
import { staleStylesheetPlugin } from './stale-stylesheet-plugin.ts'

/**
 * What is read or set of the config a `webpack` function returns.
 */
interface WebpackConfig {
  cache?: unknown
  plugins?: unknown[]
}

interface FilesystemCache extends CachePlace {
  readonly type: 'filesystem'
  readonly version?: string
}

/**
 * This package's `package.json`, one directory above this file in `src/` and in `dist/`.
 */
const MANIFEST = new URL('../package.json', import.meta.url)

/**
 * Whether `cache` is one webpack saves to disk.
 */
function isFilesystemCache(cache: unknown): cache is FilesystemCache {
  return (
    typeof cache === 'object' && cache !== null && 'type' in cache && cache.type === 'filesystem'
  )
}

/**
 * This package's name and version.
 */
function packageId(): string {
  const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8')) as {
    readonly name: string
    readonly version: string
  }
  return `${manifest.name} ${manifest.version}`
}

/**
 * The text of a file, or `false` when it cannot be opened: a value JSON keeps, so such a file is
 * never digested as one that reads `{}`.
 */
function textOf(file: string): string | false {
  try {
    return readFileSync(file, 'utf8')
  } catch {
    return false
  }
}

/**
 * What one config of the chain says about where an import goes: the file it is, the files it
 * extends under each reading, the ones that say where `paths` start, and its `baseUrl` and `paths`
 * as written. For one this package cannot parse, its whole text stands in for them, since Next.js
 * can read one it cannot.
 */
function importSettings({ file, config, extended, startConfigs }: ConfigFile): object {
  const { baseUrl, paths } = compilerOptionsOf(config)
  const text = config === undefined ? textOf(file) : undefined
  const extendedFiles = READINGS.map((reading) => extended[reading].map((one) => one.file))
  return { file, extends: extendedFiles, startConfigs, baseUrl, paths, text }
}

/**
 * Whether a config can have a say in where an import goes: it sets `baseUrl` or `paths`, `null`
 * included, or it could not be parsed.
 */
function canMoveImports({ config }: ConfigFile): boolean {
  const { baseUrl, paths } = compilerOptionsOf(config)
  return config === undefined || baseUrl !== undefined || paths !== undefined
}

/**
 * A digest of the settings the project's imports are resolved from, as a list, empty when no config
 * of the `extends` chain, under either reading or as Next.js looks for where `paths` start, can
 * have a say. It covers inputs, as written, and not the `paths` and `baseUrl` this package finds in
 * effect: those leave out a config this package cannot parse, and Next.js can read one, so an edit
 * to it can change what webpack resolves.
 */
function digestOfImportSettings(configs: readonly ConfigFile[]): string[] {
  const extended = READINGS.flatMap((reading) => extendsChain(configs, reading))
  const chain = [...new Set([...extended, ...startChain(configs)])]
  if (chain.every((config) => !canMoveImports(config))) return []
  return [digestOf(JSON.stringify(chain.map((config) => importSettings(config))))]
}

/**
 * The project a `webpack` function is called for: its directory, and the config `next.config`
 * names in place of `tsconfig.json`, if any.
 */
interface ProjectConfig {
  readonly dir: string
  readonly tsconfigPath: string | undefined
}

/**
 * The digest for the project in `dir`. When its config cannot be read, such as a symbolic link to
 * itself, a fixed marker stands in, so the cache saved by that build is never the one of a project
 * that sets neither option. The PostCSS plugin stops the build and says why.
 */
function importPathsDigest({ dir, tsconfigPath }: ProjectConfig): string[] {
  try {
    return digestOfImportSettings(resolverConfigs(dir, tsconfigPath))
  } catch {
    return ['config not read']
  }
}

/**
 * Adds this package's name and version, the digest of the project's import settings, and what
 * stands for a link that moved, to the version of a cache webpack saves to disk, so webpack drops
 * the cache an earlier release saved, the one saved before an edit to those settings, and the one
 * saved before the move. Adds the plugin that keeps the list of links. The `cache` object is
 * replaced, not written into, so a frozen one is no problem. Any other `cache` is left as it is.
 */
function versionSavedCache(config: WebpackConfig, project: ProjectConfig): void {
  const { cache } = config
  if (!isFilesystemCache(cache)) return
  const parts = [cache.version ?? '', packageId(), ...importPathsDigest(project)]
  ignoringFailure(() => {
    const links = savedLinks(cache)
    if (links === undefined) return
    if (links.id !== '') parts.push(links.id)
    config.plugins = [...(config.plugins ?? []), links.plugin]
  })
  config.cache = { ...cache, version: parts.join('|') }
}

/**
 * Keeps webpack from serving a stale stylesheet, or a page built from the files its imports led to
 * before: adds the plugin and versions the saved cache, on the config a `webpack` function
 * returned, whichever object that is. Anything that is not a config is left for Next.js to report.
 * @param config What the `webpack` function returned.
 * @param webpack The `webpack` Next.js passed to it.
 * @param project The project directory Next.js passed to it, and the config that `next.config` names
 * in place of `tsconfig.json`, if any.
 */
export function guardAgainstStaleStylesheet(
  config: unknown,
  webpack: Webpack,
  project: ProjectConfig,
): void {
  if (typeof config !== 'object' || config === null) return
  const target = config as WebpackConfig
  target.plugins = [...(target.plugins ?? []), staleStylesheetPlugin(webpack, project.dir)]
  versionSavedCache(target, project)
}
