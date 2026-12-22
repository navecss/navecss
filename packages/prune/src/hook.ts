/**
 * The check `next build` runs after compiling: it reads what the PostCSS plugin recorded and the
 * CSS the build wrote, and stops the build, after printing why once, when the atoms the build
 * ships are not the atoms its code uses, or when an App Router route's layers are out of Nave's
 * order. The reason is printed here and the throw is one short line, because `next build` prints a
 * thrown hook error twice. Under `uncheckedLayerOrder: 'error'`, every route or file the layer
 * order check could not check stops the build too, and so does a build that lists no App Router
 * stylesheet while its App Router has a page, or that sets `experimental.inlineCss`.
 */
import path from 'node:path'

import type { LayerOrderCheck, UncheckedLayerOrder } from './layer-order.ts'
import type { NaveOptions } from './options.ts'
import type { PruneRecord } from './record.ts'

import { hasAppRouterPage } from './app-router-pages.ts'
import { hasPageManifest } from './layer-order-manifests.ts'
import { NEXT_INLINE_CSS_STOP, nextNoManifestStop } from './layer-order-stops.ts'
import { checkLayerOrder, nextVersion } from './layer-order.ts'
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
 * Prints the warning that the build read no use, when the record says so. It is for a build that
 * goes on to pass: beside a message that stops the build, it would offer a way back that is not the
 * remedy.
 */
function warnOfNoUse(record: PruneRecord): void {
  // eslint-disable-next-line no-console -- warnings go to the terminal running the build
  if (record.readsNoUse) console.warn(READS_NO_USE)
}

/**
 * Prints the other warnings the record asks for.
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
}

/**
 * Prints the warnings, then the messages that stop the build. The warning that the build read no
 * use comes first, and only when nothing stops the build.
 */
function conclude(
  record: PruneRecord,
  messages: readonly string[],
  count: number,
  orderWarnings: readonly string[],
): void {
  if (messages.length === 0) warnOfNoUse(record)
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
 * The layer order check's messages, or none when the config sets `experimental.inlineCss`.
 */
function orderCheckOf(dir: string, distDir: string, config: HookConfig): LayerOrderCheck {
  return config.isInlineCss === true ? { stops: [], warnings: [] } : checkLayerOrder(dir, distDir)
}

/**
 * The layer order check's messages under `uncheckedLayerOrder: 'error'`, where every warning stops
 * the build. A build that wrote no page's manifest, the file listing a page's stylesheets, while
 * its App Router has a page stops, since the check would read nothing; so does
 * `experimental.inlineCss`, under which it does not run, on a build that wrote such a file. A route
 * handler's manifest file is neither: a handler has no page.
 */
function stoppingOrderCheckOf(dir: string, distDir: string, config: HookConfig): LayerOrderCheck {
  const isWritten = hasPageManifest(dir, distDir)
  if (!isWritten && hasAppRouterPage(dir, config.pageExtensions)) {
    return { stops: [nextNoManifestStop(nextVersion(dir))], warnings: [] }
  }
  if (config.isInlineCss === true) {
    return { stops: isWritten ? [NEXT_INLINE_CSS_STOP] : [], warnings: [] }
  }
  return checkLayerOrder(dir, distDir, 'error')
}

/**
 * The layer order check's messages, as the option asks.
 */
function layerOrderOf(dir: string, distDir: string, config: HookConfig): LayerOrderCheck {
  return config.uncheckedLayerOrder === 'error'
    ? stoppingOrderCheckOf(dir, distDir, config)
    : orderCheckOf(dir, distDir, config)
}

/**
 * Checks a build that left no record: it stops when the CSS holds atoms. With no atom, the order
 * check runs only when the option asks every route to be checked, and what it prints then stops
 * the build.
 */
function checkWithoutRecord(dir: string, distDir: string, config: HookConfig): void {
  if (hasAtomRules(builtStylesheets(dir, distDir))) stop([NO_RECORD])
  if (config.uncheckedLayerOrder !== 'error') return
  const { stops } = stoppingOrderCheckOf(dir, distDir, config)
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
  const order = layerOrderOf(dir, distDir, config)
  const messages = [...(report ? [report.text] : []), ...unbundled, ...order.stops]
  conclude(
    record,
    messages,
    (report?.count ?? 0) + unbundled.length + order.stops.length,
    order.warnings,
  )
  await Promise.resolve()
}
