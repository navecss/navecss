/**
 * The build-end check that every import of Nave's own `cx` file was recognised as one. The
 * collector recognises an import by the specifier `@navecss/core/cx` as written, but a Vite alias
 * is resolved after the text is read, so an import through one (`#cx`) would be unfollowed and
 * every call made through it would ship with no rule. The module graph does not lie: it lists the
 * importers of the resolved file, and the specifiers each one writes are read from its parse, so
 * an importer that reaches the file through any specifier but the package's, whatever else its
 * text says and whatever else it imports, fails the build naming the importer and the specifier.
 * Vite leaves a module required through `createRequire()` out of the graph, so a module that takes
 * `cx` that way is found from its own parse, and fails the build as a plain `require()` of it does.
 * A module of a package `keepFor` lists is not judged by its imports, since `keepFor` stands in for
 * its calls, but by what it hands out of a `cx` it takes through a specifier of its own.
 */
import path from 'node:path'

import type { AstNode } from './vite-ast.ts'
import type { RenderContext } from './vite-types.ts'
import type { UsedContext } from './vite-used.ts'

import { CX_SOURCE } from './vite-collect.ts'
import { createRequireConsumerLines, isStoodInFor } from './vite-create-require-consumers.ts'
import { filePathOf } from './vite-css-id.ts'
import { handedOutSpecifiers } from './vite-cx-handed-out.ts'
import { isNaveOwn, moduleLabel } from './vite-module-kind.ts'
import { compareText } from './vite-problems.ts'
import { createRequireSpecifiersIn, type TakeKind } from './vite-require-takes.ts'
import { isRequiredAs } from './vite-required-file.ts'
import { type Importer, specifiersOf } from './vite-specifiers.ts'
import { parseOf } from './vite-takes-host.ts'

/**
 * The resolved id of Nave's `cx` file, and the answers already had about which specifiers reach it.
 */
interface Known {
  readonly answers: Map<string, boolean>
  readonly cxId: string
}

/**
 * The ids of the modules that import `cxId`, statically or dynamically.
 */
export function importerIdsOf(ctx: RenderContext, cxId: string): string[] {
  const info = ctx.getModuleInfo?.(cxId)
  return [...new Set([...(info?.importers ?? []), ...(info?.dynamicImporters ?? [])])]
}

/**
 * The importer `id` with its text, unless it is Nave's own or in a package `keepFor` stands in for.
 */
export async function candidateOf(
  ctx: RenderContext,
  context: UsedContext,
  id: string,
): Promise<Importer | undefined> {
  const code = ctx.getModuleInfo?.(id)?.code
  if (code === null || code === undefined || isNaveOwn(id)) return undefined
  return (await isStoodInFor(context, id)) ? undefined : { id, code }
}

/**
 * Whether `specifier` resolves to `cxId` from `importer`, asked once for each importer and
 * specifier: a subpath import (`#cx`) resolves through the nearest `package.json`, so the same
 * text can name different files from different importers. A relative specifier is asked too, since
 * it can name the installed file. Vite's resolver rejects a specifier its `import` conditions do
 * not match (a subpath import mapped under `require` only), and for it the answer is the one
 * `require()` gives from the importer: the file it loads is `cxId`, or none resolves and it is not
 * `cx`.
 */
export async function isResolvingToCx(
  ctx: RenderContext,
  specifier: string,
  importer: Importer,
  known: Known,
): Promise<boolean> {
  if (specifier === CX_SOURCE) return false
  const key = `${importer.id}\0${specifier}`
  const answered = known.answers.get(key)
  if (answered !== undefined) return answered
  let isCx: boolean
  try {
    const resolved = await ctx.resolve?.(specifier, importer.id)
    isCx = resolved?.id === known.cxId
  } catch {
    isCx = isRequiredAs(specifier, filePathOf(importer.id), filePathOf(known.cxId))
  }
  known.answers.set(key, isCx)
  return isCx
}

/**
 * Whether a take of `specifier` from `importer` loads Nave's `cx` file, judged by the file the take
 * loads at run time: Node's `require()` for a `createRequire()` take, which Vite leaves alone;
 * Node's or Vite's for a `require()` call, which a bundler may resolve in Node's place; Vite's
 * resolution for an `import`, which Vite bundles. The two resolvers can name different files for
 * the same specifier (a subpath import mapped under `import` and `require` separately), so the
 * answer for a take is its own kind's.
 */
async function isTakenAsCx(
  ctx: RenderContext,
  take: { readonly kind: TakeKind; readonly specifier: string },
  importer: Importer,
  known: Known,
): Promise<boolean> {
  const { kind, specifier } = take
  if (kind === 'imported') return isResolvingToCx(ctx, specifier, importer, known)
  const isRequired = isRequiredAs(specifier, filePathOf(importer.id), filePathOf(known.cxId))
  if (kind === 'created' || isRequired) return isRequired
  return isResolvingToCx(ctx, specifier, importer, known)
}

/**
 * Whether `importer` takes Nave's `cx` through `createRequire()`, by the package's specifier or
 * any other that Node's `require()` resolves to the file.
 */
async function isCreateRequiringCx(
  ctx: RenderContext,
  importer: Importer,
  known: Known,
): Promise<boolean> {
  if (!importer.code.includes('createRequire')) return false
  let specifiers: string[]
  try {
    specifiers = createRequireSpecifiersIn(parseOf(ctx, importer.code, importer.id) as AstNode)
  } catch {
    return false
  }
  for (const specifier of specifiers) {
    const take = { kind: 'created', specifier } as const
    if (specifier === CX_SOURCE || (await isTakenAsCx(ctx, take, importer, known))) return true
  }
  return false
}

/**
 * The line for one importer: the module, and the specifier it reaches `cx` through.
 */
function lineFor(label: string, specifiers: readonly string[]): string {
  if (specifiers.length === 0) {
    return `${label}: imports cx through a specifier the build does not read.`
  }
  return `${label}: imports cx from ${specifiers.map((specifier) => `'${specifier}'`).join(', ')}.`
}

/**
 * The line for `importer` when the collector did not read all of its imports of `cx`, or
 * `undefined` when it did: the specifiers it writes that reach the file other than as the
 * package's own, or, when there are none, the lack of the package's specifier in what it writes.
 */
async function lineOf(
  ctx: RenderContext,
  context: UsedContext,
  importer: Importer,
  known: Known,
): Promise<string | undefined> {
  const written = specifiersOf(ctx, importer)
  const unread: string[] = []
  const specifiers = written ?? []
  for (const specifier of specifiers) {
    if (await isResolvingToCx(ctx, specifier, importer, known)) unread.push(specifier)
  }
  const label = moduleLabel(context.root, importer.id)
  if (unread.length > 0) return lineFor(label, unread)
  if (await isCreateRequiringCx(ctx, importer, known)) return lineFor(label, [])
  // An escape in the specifier hides it from a search of the text, not from the parse.
  const isRead = written?.includes(CX_SOURCE) ?? importer.code.includes(CX_SOURCE)
  return isRead ? undefined : lineFor(label, [])
}

/**
 * The modules to check: those the graph lists as importers of `cx`, and those whose text holds a
 * `createRequire()`, which the graph does not link to what they require.
 */
function idsToCheck(ctx: RenderContext, importers: ReadonlySet<string>): Set<string> {
  const ids = new Set(importers)
  const graph = ctx.getModuleIds?.() ?? []
  for (const id of graph) {
    if (ctx.getModuleInfo?.(id)?.code?.includes('createRequire') === true) ids.add(id)
  }
  return ids
}

/**
 * The line for the module `id`, or `undefined` when the build read every take of `cx` it makes.
 */
async function moduleLineOf(
  ctx: RenderContext,
  context: UsedContext,
  input: { readonly id: string; readonly importers: ReadonlySet<string>; readonly known: Known },
): Promise<string | undefined> {
  const { id, importers, known } = input
  const code = ctx.getModuleInfo?.(id)?.code
  if (code === null || code === undefined || isNaveOwn(id)) return undefined
  const importer = { id, code }
  const label = moduleLabel(context.root, id)
  if (await isStoodInFor(context, id)) {
    const handedOut = await handedOutSpecifiers(ctx, importer, (take) =>
      isTakenAsCx(ctx, take, importer, known),
    )
    return handedOut.length > 0 ? lineFor(label, handedOut) : undefined
  }
  if (importers.has(id)) return lineOf(ctx, context, importer, known)
  return (await isCreateRequiringCx(ctx, importer, known)) ? lineFor(label, []) : undefined
}

/**
 * The lines for the modules that import Nave's `cx` through a specifier the collector did not read.
 */
async function cxLinesOf(ctx: RenderContext, context: UsedContext): Promise<string[]> {
  const resolved = await ctx.resolve?.(CX_SOURCE, path.join(context.root, 'index.html'))
  if (!resolved) return []
  const known = { cxId: resolved.id, answers: new Map<string, boolean>() }
  const importers = new Set(importerIdsOf(ctx, resolved.id))
  const lines: string[] = []
  for (const id of idsToCheck(ctx, importers)) {
    const line = await moduleLineOf(ctx, context, { id, importers, known })
    if (line) lines.push(line)
  }
  return lines.toSorted(compareText)
}

/**
 * The block for the modules that import `cx` unread: how many, each one, and the remedy.
 */
function cxBlockOf(lines: readonly string[]): string[] {
  if (lines.length === 0) return []
  const count = lines.length === 1 ? '1 module imports' : `${lines.length} modules import`
  return [
    `${count} cx through a specifier the build does not follow, so the atoms its calls name would not ship:`,
    ...lines,
    "Import cx from '@navecss/core/cx' directly where it is called.",
  ]
}

/**
 * Fails the build when a module imports Nave's `cx` through a specifier the collector did not
 * read, since every call it makes would ship with no rule, or takes a module of a package that
 * uses Nave through `createRequire()` (`required`, the lines `createRequireConsumerLines` gave),
 * which the build does not read.
 */
export async function checkCxImporters(
  ctx: RenderContext,
  context: UsedContext,
  required: readonly string[],
): Promise<void> {
  const lines = [...cxBlockOf(await cxLinesOf(ctx, context)), ...required]
  if (lines.length > 0) ctx.error(lines.join('\n'))
}

/**
 * Fails the build on the takes it could not read, at its end: the listed route's `failures`, with
 * the `createRequire()` take lines as their last paragraph, and else the modules that import `cx`
 * through a specifier the collector did not read, with those take lines after them.
 */
export async function checkUnreadTakes(
  ctx: RenderContext,
  context: UsedContext,
  failures: readonly string[],
): Promise<void> {
  const required = await createRequireConsumerLines(ctx, context)
  if (failures.length > 0) ctx.error([...failures, ...required].join('\n\n'))
  await checkCxImporters(ctx, context, required)
}
