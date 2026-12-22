/**
 * What the plugin does when an environment's bundle is generated: settle whether the environment
 * wrote a stylesheet holding the atomic layer, read every such stylesheet against the set the
 * environment filtered with, and scan every CSS asset for a directive that survived. It reads
 * twice. Once before any other plugin's `generateBundle`, while every stylesheet Astro will inline
 * or rename is still in the bundle; and once after them all, for what other plugins add late. The
 * first pass only records what it read, and the second raises, so a failure is the post-ordered
 * plugin's, as it always was, and a stylesheet both passes read is one asset, not two. The second
 * pass then checks the layer order of each HTML page the bundle holds, which Vite has written by
 * then. Under `uncheckedLayerOrder: 'error'`, a client environment none of whose outputs held an
 * HTML page fails once its bundle closes, since the check read nothing there; a watch build prints
 * the failure and goes on.
 */
import type { Finding } from './directive/findings.ts'
import type { LayerReading } from './vite-emit.ts'
import type { BundleContext, BundleEntry, EnvironmentLike } from './vite-types.ts'
import type { UsedContext } from './vite-used.ts'

import { formatFinding } from './directive/findings.ts'
import { layerMessage, mismatchLines, readLayers } from './vite-emit.ts'
import { canWriteStylesheets, emittedSet } from './vite-emitted.ts'
import { viteNoPagesError } from './vite-layer-order-messages.ts'
import { checkLayerOrder, hasHtmlPage } from './vite-layer-order.ts'
import { scanAssets, scanMessage } from './vite-scan.ts'
import { noteWholeAssets, withoutWholeAssets } from './vite-whole.ts'

/**
 * What the first pass read of one bundle.
 */
interface Read {
  readonly layer: LayerReading
  readonly findings: Map<string, Finding>
  readonly assets: Set<string>
  /**
   * Whether a stylesheet holding the layer was in the bundle in either pass.
   */
  wrote: boolean
}

// Keyed by the output options both passes of one generate step are given: the bundle is not the
// same object in both.
const reads = new WeakMap<object, Read>()

/**
 * What the outputs of one environment gave the layer order check so far: whether it ran on one,
 * whether one held an HTML page, whether any `navePlugin()` entry asked for `'error'`, and how
 * many outputs started and how many finished. An output still unfinished when the bundle closes is
 * one that failed, in this plugin or another.
 */
interface Pages {
  checked: boolean
  held: boolean
  strict: boolean
  started: number
  finished: number
}

// Keyed by the environment, whose outputs are each generated in turn before its bundle closes.
const pagesBy = new WeakMap<object, Pages>()

/**
 * The record of what the environment's outputs gave the check, made on first use.
 */
function pagesOf(environment: object): Pages {
  const known = pagesBy.get(environment)
  if (known !== undefined) return known
  const pages: Pages = { checked: false, held: false, strict: false, started: 0, finished: 0 }
  pagesBy.set(environment, pages)
  return pages
}

/**
 * The text of a CSS asset's source.
 */
function sourceText(entry: BundleEntry): string {
  return typeof entry.source === 'string' ? entry.source : new TextDecoder().decode(entry.source)
}

/**
 * Whether a CSS asset of the bundle holds the atomic layer.
 */
function hasLayerAsset(bundle: Readonly<Record<string, BundleEntry>>): boolean {
  return Object.values(bundle).some(
    (entry) =>
      entry.type === 'asset' &&
      entry.fileName.toLowerCase().endsWith('.css') &&
      /@layer\s+atomic\b/.test(sourceText(entry)),
  )
}

/**
 * One generate step of one output: its bundle, and the key both passes of it share.
 */
interface Step {
  readonly bundle: Readonly<Record<string, BundleEntry>>
  readonly output: object
}

/**
 * Whether `environment` wrote a stylesheet holding the layer, in either pass. If it did it is a
 * writer; a server environment that fixed the first set and then wrote none was not the writer
 * after all, so the next environment to write decides the case.
 */
function didWrite(context: UsedContext, environment: EnvironmentLike, step: Step): boolean {
  const { state } = context
  if (reads.get(step.output)?.wrote === true || hasLayerAsset(step.bundle)) {
    state.writers.set(environment.name, environment.config.consumer)
    return true
  }
  if (state.emittedBy === environment.name && environment.config.consumer !== 'client') {
    state.emitted = undefined
    state.emittedBy = undefined
    state.firstWriter = undefined
    state.fixed.delete(environment.name)
  }
  return false
}

/**
 * Adds what the bundle holds now to what an earlier pass read of it.
 */
function accumulate(step: Step, layer: LayerReading | undefined, isWriter: boolean): Read {
  const { bundle, output } = step
  const before = reads.get(output) ?? {
    layer: new Map<string, LayerReading extends Map<string, infer A> ? A : never>(),
    findings: new Map<string, Finding>(),
    assets: new Set<string>(),
    wrote: false,
  }
  reads.set(output, before)
  before.wrote ||= isWriter
  // An asset still in the bundle is read as it is now; one a plugin took out since stands as the
  // first pass read it.
  if (layer) for (const [name, asset] of layer) before.layer.set(name, asset)
  const scanned = scanAssets(bundle)
  for (const finding of scanned.findings) before.findings.set(formatFinding(finding), finding)
  for (const name of scanned.names) before.assets.add(name)
  return before
}

/**
 * What the environment's stylesheets say of the layer against the set it filtered with, when it
 * wrote any.
 */
function readWritten(
  ctx: BundleContext,
  context: UsedContext,
  step: Step,
): { readonly emitted: ReadonlySet<string>; readonly layer: LayerReading } | undefined {
  const { environment } = ctx
  if (environment === undefined || context.options.atomic !== 'used') return undefined
  if (!canWriteStylesheets(context, environment)) return undefined
  if (!didWrite(context, environment, step)) return undefined
  noteWholeAssets(context, environment, step.bundle)
  const emitted = emittedSet(context, environment, (message) => {
    ctx.warn(message)
  })
  return {
    emitted,
    layer: readLayers(withoutWholeAssets(context, environment, step.bundle), emitted),
  }
}

/**
 * Fails the build when the layers say something is wrong.
 */
function failOnMismatch(ctx: BundleContext, lines: readonly string[]): void {
  if (lines.length > 0) ctx.error({ message: layerMessage(lines) })
}

/**
 * Fails the build when a directive survived into any CSS asset either pass read.
 */
function failOnFindings(ctx: BundleContext, read: Read): void {
  if (read.findings.size === 0) return
  ctx.error({ message: scanMessage(read.findings.values().toArray(), read.assets.size) })
}

/**
 * The second pass's verdict: what both passes read, against the set the environment filtered with,
 * and then the layer order of each HTML page the bundle holds.
 */
function raise(
  ctx: BundleContext,
  context: UsedContext,
  seen: {
    readonly bundle: Readonly<Record<string, BundleEntry>>
    readonly emitted: ReadonlySet<string> | undefined
    readonly output: object
    readonly read: Read
  },
): void {
  reads.delete(seen.output)
  const pages = ctx.environment === undefined ? undefined : pagesOf(ctx.environment)
  if (seen.emitted) failOnMismatch(ctx, mismatchLines(seen.read.layer, seen.emitted))
  failOnFindings(ctx, seen.read)
  checkLayerOrder(ctx, seen.bundle, context)
  if (pages !== undefined) {
    pages.checked = true
    pages.held ||= hasHtmlPage(seen.bundle)
  }
}

/**
 * Notes that an output of the environment started, and whether the entry it started for asked
 * for `'error'`.
 */
export function noteStartedOutput(environment: object | undefined, context: UsedContext): void {
  if (environment === undefined) return
  const pages = pagesOf(environment)
  pages.started += 1
  pages.strict ||= context.uncheckedLayerOrder === 'error'
}

/**
 * Notes that an output of the environment finished: it was written, or it was generated by a build
 * that writes no file (`build.write: false`).
 */
export function noteFinishedOutput(environment: object | undefined): void {
  if (environment !== undefined) pagesOf(environment).finished += 1
}

/**
 * Starts the record afresh as a build starts: a watch build that failed may not have closed its
 * bundle. Vite 8 starts a build before each output, so while every output so far has finished,
 * whether one of them held an HTML page is kept.
 */
export function forgetOutputs(environment: object | undefined): void {
  if (environment === undefined) return
  const pages = pagesBy.get(environment)
  pagesBy.delete(environment)
  if (pages !== undefined && pages.finished === pages.started)
    pagesOf(environment).held = pages.held
}

/**
 * Once an environment's bundle closes: under `uncheckedLayerOrder: 'error'`, fails the build of a
 * client environment whose outputs the check read and none of which held an HTML page. A server
 * environment writes none by design, and an environment with an output that did not finish is left
 * to that failure. Under `build.watch` the text is printed and nothing is thrown: Vite does not
 * await a watcher's `closeBundle`, so a throw there ends the process without the text.
 *
 * The record counts an output as finished at this plugin's post-ordered `writeBundle`, so four
 * things still put this text in place of another plugin's error, the build failing either way:
 * a later output's build that fails before its render starts, a `writeBundle` that is itself
 * post-ordered and runs after this one, a `closeBundle`, and, with `build.write: false` only, a
 * post-ordered `generateBundle` that runs after this one. Vite gives `closeBundle` no error to
 * tell them by.
 */
export function checkClosedEnvironment(ctx: {
  readonly environment?: object
  error(error: { message: string }): never
}): void {
  const environment = ctx.environment as EnvironmentLike | undefined
  if (environment === undefined) return
  const pages = pagesBy.get(environment)
  pagesBy.delete(environment)
  if (pages === undefined || !pages.strict || !pages.checked || pages.held) return
  if (pages.finished < pages.started || environment.config.consumer !== 'client') return
  const message = viteNoPagesError(environment.name)
  if (environment.config.build?.watch) environment.logger.error(message)
  else ctx.error({ message })
}

/**
 * The generate step of the plugin, for one environment's `bundle`, in the pass `pass`. `options`
 * are the output options both passes are given; a host that gives none is read by the bundle itself.
 */
export function checkBundle(
  ctx: BundleContext,
  context: UsedContext,
  step: {
    readonly bundle: Readonly<Record<string, BundleEntry>>
    readonly options: unknown
    readonly pass: 'post' | 'pre'
  },
): void {
  const { bundle, options, pass } = step
  const output = typeof options === 'object' && options !== null ? options : bundle
  const written = readWritten(ctx, context, { bundle, output })
  const read = accumulate({ bundle, output }, written?.layer, written !== undefined)
  if (pass === 'post') raise(ctx, context, { bundle, emitted: written?.emitted, output, read })
}
