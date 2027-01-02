/**
 * The check `next build` runs after compiling: it reads what the PostCSS plugin recorded and the
 * CSS the build wrote, and stops the build, after printing why once, when the atoms the build
 * ships are not the atoms its code uses, or when an App Router route's layers are out of Nave's
 * order. The reason is printed here and the throw is one short line, because `next build` prints a
 * thrown hook error twice. Every route or file the layer order check could not check is warned
 * about, and so is a build that wrote no page's manifest while its App Router has a page. Under
 * `uncheckedLayerOrder: 'error'` each of those stops the build instead, and so does
 * `experimental.inlineCss`, under which the check does not run.
 */
import path from 'node:path'

import type { LayerOrderCheck, UncheckedLayerOrder } from './layer-order.ts'
import type { NaveOptions } from './options.ts'
import type { PruneRecord } from './record.ts'

import { hasAppRouterPage } from './app-router-pages.ts'
import { hasPageManifest } from './layer-order-manifests.ts'
import { NEXT_INLINE_CSS_STOP, nextNoManifestStop } from './layer-order-stops.ts'
import { LAYER_ORDER_WARNS, nextNoManifest } from './layer-order-texts.ts'
import { checkLayerOrder } from './layer-order.ts'
import { nextVersion } from './next-version.ts'
import { builtStylesheets, hasAtomRules, mismatchOf } from './output-check.ts'
import { readRecord } from './record.ts'
import { reportOf } from './report.ts'
import { staleMessage } from './stale.ts'
import {
  BOTH_PLUGINS,
  directiveLine,
  incomplete,
  markdownWarning,
  NO_RECORD,
  outputMismatch,
  pagesNotBundled,
  READS_NO_USE,
  stopLine,
} from './texts.ts'

/**
 * What Next.js hands `compiler.runAfterProductionCompile`.
 */
export interface HookMetadata {
  readonly projectDir: string
  /**
   * The build output directory, absolute (relative to `projectDir` is read the same way).
   */
  readonly distDir: string
}

/**
 * What the check reads from the resolved config.
 */
export interface HookConfig {
  readonly transpilePackages?: readonly string[]
  readonly bundlePagesRouterDependencies?: boolean | undefined
  /**
   * The `distDir` the plugin was told, relative to the project: where it wrote its record. A
   * wrapper applied outside `withNave()` can set another one, which is where Next.js writes the
   * CSS and what `HookMetadata` carries; the record stays where the plugin put it.
   */
  readonly recordDistDir?: string
  /**
   * The config's `pageExtensions`, absent when it sets none.
   */
  readonly pageExtensions?: readonly string[]
  /**
   * Whether the config sets `experimental.inlineCss`. Next.js then writes the CSS into the page
   * inside `<style>` instead of linking it. The layer order check is built for linked stylesheets,
   * and the option is experimental, so the check does not run.
   */
  readonly isInlineCss?: boolean
  /**
   * What the build does with an App Router route whose layer order it could not check; `'warn'`
   * when absent.
   */
  readonly uncheckedLayerOrder?: UncheckedLayerOrder
}

/**
 * The short line that ends a build, whose stack is its message: `next build` prints a thrown hook
 * error with a stack line pointing into its compiled config, which says nothing.
 */
class BuildStop extends Error {
  constructor(message: string) {
    super(message)
    this.stack = message
  }
}

/**
 * Prints each message once, through `console.error`, and throws the short line.
 */
function stop(messages: readonly string[], count: number = messages.length): never {
  for (const message of messages) {
    // eslint-disable-next-line no-console -- the hook prints the reason the build stops; the throw is a short line
    console.error(message)
  }
  throw new BuildStop(stopLine(count))
}

/**
 * The reason the record cannot be trusted or the setup is wrong, one message, or `undefined`.
 */
function setupMessage(input: {
  readonly dir: string
  readonly distDir: string
  readonly options: NaveOptions
  readonly pageExtensions?: readonly string[]
  readonly record: PruneRecord
  readonly recordDistDir: string
}): string | undefined {
  const { dir, distDir, record, recordDistDir, options, pageExtensions } = input
  const cache = `${recordDistDir}/cache`
  const stale = staleMessage({
    dir,
    cache,
    record,
    options,
    ...(pageExtensions !== undefined && { pageExtensions }),
  })
  if (stale !== undefined) return stale
  if (record.hasCorePlugin) return BOTH_PLUGINS
  if (record.failures.length > 0) return incomplete(record.failures, cache)
  const mismatch = mismatchOf(builtStylesheets(dir, distDir), record.atoms)
  if (mismatch === undefined) return undefined
  return outputMismatch({ ...mismatch, cache, output: `${distDir}/static` })
}

/**
 * The packages the Pages Router would not bundle, when they call `cx.dynamic()`.
 */
function unbundledPackages(record: PruneRecord, config: HookConfig): string[] {
  if (config.bundlePagesRouterDependencies === true) return []
  const transpiled = new Set(config.transpilePackages)
  return record.pagesDynamicPackages.filter((name) => !transpiled.has(name))
}

/**
 * Prints the warning that the build read no use, when the record says so and `withNave()` was given
 * no `keep`. It is for a build that goes on to pass: beside a message that stops the build, what it
 * says of `keep` is not the remedy.
 */
function warnOfNoUse(record: PruneRecord, options: NaveOptions): void {
  // eslint-disable-next-line no-console -- warnings go to the terminal running the build
  if (record.readsNoUse && options.keep === undefined) console.warn(READS_NO_USE)
}

/**
 * Prints the other warnings the record asks for, then those of the layer order check and, after
 * them, the line that says what stops a build on one.
 */
function warn(record: PruneRecord, orderWarnings: readonly string[]): void {
  // eslint-disable-next-line no-console -- warnings go to the terminal running the build
  if (record.markdown.length > 0) console.warn(markdownWarning(record.markdown))
  for (const warning of record.directiveWarnings) {
    // eslint-disable-next-line no-console -- warnings go to the terminal running the build
    console.warn(directiveLine(warning))
  }
  for (const warning of orderWarnings) {
    // eslint-disable-next-line no-console -- warnings go to the terminal running the build
    console.warn(warning)
  }
  // eslint-disable-next-line no-console -- warnings go to the terminal running the build
  if (orderWarnings.length > 0) console.warn(LAYER_ORDER_WARNS)
}

/**
 * Prints the warnings, then the messages that stop the build. The warning that the build read no
 * use comes first, and only when nothing stops the build.
 */
function conclude(
  build: { readonly options: NaveOptions; readonly record: PruneRecord },
  messages: readonly string[],
  count: number,
  orderWarnings: readonly string[],
): void {
  const { options, record } = build
  if (messages.length === 0) warnOfNoUse(record, options)
  warn(record, orderWarnings)
  if (messages.length > 0) stop(messages, count)
}

/**
 * The directory Next.js wrote the build to, relative to the project.
 */
function builtDistDir(metadata: HookMetadata): string {
  return path.isAbsolute(metadata.distDir)
    ? path.relative(metadata.projectDir, metadata.distDir)
    : metadata.distDir
}

/**
 * The layer order check's messages for a build that wrote no page's manifest, the file listing a
 * page's stylesheets, while its App Router has a page: the check has nothing to read.
 */
function missingManifestsOf(dir: string, value: UncheckedLayerOrder): LayerOrderCheck {
  const version = nextVersion(dir)
  return value === 'error'
    ? { stops: [nextNoManifestStop(version)], warnings: [] }
    : { stops: [], warnings: [nextNoManifest(version)] }
}

/**
 * The layer order check's messages. Both values of `uncheckedLayerOrder` name the same things, the
 * default as warnings and `'error'` as reasons to stop, save under `experimental.inlineCss`, where
 * the check does not run: the default is silent, and `'error'` stops a build that wrote a page's
 * manifest or whose App Router has a page. A route handler's manifest file is no page's, since a
 * handler has no page.
 */
function layerOrderOf(
  dir: string,
  distDir: string,
  config: HookConfig,
  isAppRouterWithoutNave = false,
): LayerOrderCheck {
  const { isInlineCss = false, pageExtensions, uncheckedLayerOrder: value = 'warn' } = config
  if (isInlineCss && value === 'warn') return { stops: [], warnings: [] }
  const isWritten = hasPageManifest(dir, distDir)
  if (!isWritten && hasAppRouterPage(dir, pageExtensions)) return missingManifestsOf(dir, value)
  if (isInlineCss) return { stops: isWritten ? [NEXT_INLINE_CSS_STOP] : [], warnings: [] }
  return checkLayerOrder(dir, distDir, value, { isAppRouterWithoutNave, pageExtensions })
}

/**
 * Checks a build that left no record: it stops when the CSS holds atoms. With no atom, the order
 * check runs only when the option asks every route to be checked, and what it prints then stops
 * the build.
 */
function checkWithoutRecord(dir: string, distDir: string, config: HookConfig): void {
  if (hasAtomRules(builtStylesheets(dir, distDir))) stop([NO_RECORD])
  if (config.uncheckedLayerOrder !== 'error') return
  const { stops } = layerOrderOf(dir, distDir, config)
  if (stops.length > 0) stop(stops)
}

/**
 * Checks the build. Resolves when the build may go on; prints the reason once and throws one
 * short line when it may not.
 * @param metadata What Next.js hands the hook.
 * @param options The options `withNave()` was called with.
 * @param config The parts of the resolved config the check reads.
 */
export async function checkBuild(
  metadata: HookMetadata,
  options: NaveOptions,
  config: HookConfig = {},
): Promise<void> {
  const dir = metadata.projectDir
  const distDir = builtDistDir(metadata)
  const recordDistDir = config.recordDistDir ?? distDir
  const record = readRecord({ dir, distDir: recordDistDir })
  if (record === undefined) {
    checkWithoutRecord(dir, distDir, config)
    return
  }
  const setup = setupMessage({
    dir,
    distDir,
    record,
    recordDistDir,
    options,
    ...(config.pageExtensions !== undefined && { pageExtensions: config.pageExtensions }),
  })
  if (setup !== undefined) stop([setup])
  const report = reportOf(record, options, dir)
  const unbundled = unbundledPackages(record, config).map((name) => pagesNotBundled(name))
  const order = layerOrderOf(dir, distDir, config, record.isAppRouterWithoutNave)
  const messages = [...(report ? [report.text] : []), ...unbundled, ...order.stops]
  conclude(
    { options, record },
    messages,
    (report?.count ?? 0) + unbundled.length + order.stops.length,
    order.warnings,
  )
  await Promise.resolve()
}
