/**
 * A `createRequire()` take of a module of a package that uses Nave. Vite leaves a module required
 * that way out of the graph, and Node resolves it at run time from the built output, under the
 * `require` conditions, so the build can read neither the module nor which file it is: a dual
 * package's `require` entry is another file than the one Vite would read. So the take is judged
 * by the package its specifier names, not by the module: in a module the build transforms, outside
 * Nave's own and outside a package `keepFor` lists, a take of a JavaScript module of a package
 * that `keepFor` lists, or whose `package.json` declares `@navecss/core` in `dependencies`,
 * `peerDependencies` or `optionalDependencies`, fails the build, whether or not that module calls
 * `cx`. The remedy is to `import` the same specifier, which puts the module in the graph.
 */
import { readFile } from 'node:fs/promises'
import { createRequire, isBuiltin } from 'node:module'
import path from 'node:path'

import type { AstNode } from './vite-ast.ts'
import type { RenderContext } from './vite-types.ts'
import type { UsedContext } from './vite-used.ts'

import { filePathOf } from './vite-css-id.ts'
import { isDependencyId } from './vite-module-id.ts'
import { isNaveOwn, moduleLabel, packageNameOf } from './vite-module-kind.ts'
import { packageOfPath } from './vite-order.ts'
import { compareText } from './vite-problems.ts'
import { createRequireSpecifiersIn } from './vite-require-takes.ts'
import { parseOf } from './vite-takes-host.ts'

/**
 * The extensions of a JavaScript module; a file with any other (`.json`, a `.node` addon) is not
 * one, and a file with none is taken for one.
 */
const SCRIPT_EXTENSIONS: ReadonlySet<string> = new Set([
  '.cjs',
  '.cts',
  '.js',
  '.jsx',
  '.mjs',
  '.mts',
  '.ts',
  '.tsx',
])

/**
 * The dependency fields that make a package a Nave consumer when they declare `@navecss/core`.
 */
const CONSUMER_FIELDS = ['dependencies', 'peerDependencies', 'optionalDependencies'] as const

/**
 * A package's manifest, as far as this check reads it.
 */
interface Manifest {
  readonly name?: unknown
  readonly dependencies?: unknown
  readonly peerDependencies?: unknown
  readonly optionalDependencies?: unknown
}

/**
 * The package a take names: its name, and the directory its manifest sits in when the build found
 * it.
 */
interface Named {
  readonly name: string
  readonly directory: string | undefined
}

/**
 * Whether the file's extension, if it has one, is not a JavaScript module's.
 */
function isOtherThanScript(file: string): boolean {
  const extension = path.extname(file)
  return extension !== '' && !SCRIPT_EXTENSIONS.has(extension)
}

/**
 * Whether `specifier` names a package by its name (`@acme/ui/cn.js`, `acme-ui`), as opposed to a
 * path, a subpath import (`#ui`) or a URL.
 */
function isBare(specifier: string): boolean {
  return !/^(?:[./#]|[a-z][a-z\d+.-]*:)/iu.test(specifier) && !path.isAbsolute(specifier)
}

/**
 * The package name a bare specifier starts with: its first segment, or its first two for a scope.
 */
function bareNameOf(specifier: string): string {
  const segments = specifier.split('/')
  return specifier.startsWith('@') ? segments.slice(0, 2).join('/') : segments[0]!
}

/**
 * The manifest in `directory`, or `undefined` when it has none that parses.
 */
async function manifestIn(directory: string): Promise<Manifest | undefined> {
  try {
    return JSON.parse(await readFile(path.join(directory, 'package.json'), 'utf8')) as Manifest
  } catch {
    return undefined
  }
}

/**
 * The directory of the package `name` as Node finds it from `from`: the first `node_modules/<name>`
 * holding a manifest, walking up. A package linked into `node_modules` (a workspace package) is
 * found through its link.
 */
async function installedDirectoryOf(name: string, from: string): Promise<string | undefined> {
  let directory = from
  for (;;) {
    const candidate = path.join(directory, 'node_modules', name)
    if ((await manifestIn(candidate)) !== undefined) return candidate
    const parent = path.dirname(directory)
    if (parent === directory) return undefined
    directory = parent
  }
}

/**
 * The package installed under `node_modules` that holds `file`, named by its directory there, as a
 * bare specifier names it: a nested manifest (a `dist/package.json` setting `type`, or one with
 * another or an empty name) does not rename it.
 */
function installedPackageOf(file: string): Named | undefined {
  const normalized = file.replaceAll('\\', '/')
  const name = packageOfPath(normalized)
  if (name === undefined) return undefined
  const marker = 'node_modules/'
  const directory = `${normalized.slice(0, normalized.lastIndexOf(marker) + marker.length)}${name}`
  return { name, directory }
}

/**
 * The file `createRequire()` in `file` loads for the bare `specifier`, under the `require`
 * conditions, or `undefined` when it resolves to none from there.
 */
function requiredFileOf(specifier: string, file: string): string | undefined {
  try {
    return createRequire(file).resolve(specifier)
  } catch {
    return undefined
  }
}

/**
 * The package `specifier` names from the module `id`, or `undefined` when it names no JavaScript
 * module of an installed package. A bare specifier names its package by its first segments, and its
 * file is the one `require()` resolves it to (when it resolves to none, it is judged by its package
 * alone); any other is resolved, and names the package installed under `node_modules` that holds
 * the file.
 */
async function packageOfTake(
  ctx: RenderContext,
  input: { readonly id: string; readonly specifier: string },
): Promise<Named | undefined> {
  const { id, specifier } = input
  if (isBuiltin(specifier)) return undefined
  if (isBare(specifier)) {
    const from = filePathOf(id)
    const file = requiredFileOf(specifier, from)
    if (file !== undefined && isOtherThanScript(file)) return undefined
    const name = bareNameOf(specifier)
    return { name, directory: await installedDirectoryOf(name, path.dirname(from)) }
  }
  const resolved = await ctx.resolve?.(specifier, id)
  if (!resolved || !isDependencyId(resolved.id)) return undefined
  const file = filePathOf(resolved.id)
  return isOtherThanScript(file) ? undefined : installedPackageOf(file)
}

/**
 * Whether a manifest declares `@navecss/core` in one of the consumer fields.
 */
function isDeclaringCore(manifest: Manifest | undefined): boolean {
  return CONSUMER_FIELDS.some((field) => {
    const declared = manifest?.[field]
    return (
      typeof declared === 'object' && declared !== null && Object.hasOwn(declared, '@navecss/core')
    )
  })
}

/**
 * Whether the package is a Nave consumer other than `@navecss/core` itself: `keepFor` lists it, or
 * its manifest declares `@navecss/core`.
 */
async function isConsumer(context: UsedContext, named: Named): Promise<boolean> {
  if (named.name === '@navecss/core') return false
  if (Object.hasOwn(context.options.keepFor, named.name)) return true
  return named.directory !== undefined && isDeclaringCore(await manifestIn(named.directory))
}

/**
 * Whether the module is in a package `keepFor` lists, which `keepFor` stands in for.
 */
export async function isStoodInFor(context: UsedContext, id: string): Promise<boolean> {
  if (!isDependencyId(id)) return false
  const pkg = await packageNameOf(filePathOf(id), context.packageNames)
  return pkg !== undefined && Object.hasOwn(context.options.keepFor, pkg)
}

/**
 * The line for a module and the specifiers of its takes.
 */
function lineFor(label: string, specifiers: readonly string[]): string {
  const written = specifiers.map((specifier) => `'${specifier}'`).join(', ')
  const [them, it] =
    specifiers.length === 1 ? ['it', 'that specifier'] : ['them', 'those specifiers']
  return `${label}: requires ${written} through createRequire(), from a package that uses Nave, and the build does not read what createRequire() reaches, so the atoms named through ${them} would not ship. Import ${it} instead, so the build reads the module.`
}

/**
 * The specifiers of the module's `createRequire()` takes of a consumer package's module, each once.
 */
async function consumerSpecifiersOf(
  ctx: RenderContext,
  context: UsedContext,
  input: { readonly code: string; readonly id: string },
): Promise<string[]> {
  let specifiers: string[]
  try {
    specifiers = createRequireSpecifiersIn(parseOf(ctx, input.code, input.id) as AstNode)
  } catch {
    return []
  }
  const found: string[] = []
  for (const specifier of specifiers) {
    const named = await packageOfTake(ctx, { id: input.id, specifier })
    if (named && (await isConsumer(context, named))) found.push(specifier)
  }
  return found
}

/**
 * The line for module `id` when it takes a consumer package's module through `createRequire()`.
 */
async function lineOf(
  ctx: RenderContext,
  context: UsedContext,
  id: string,
): Promise<string | undefined> {
  const code = ctx.getModuleInfo?.(id)?.code
  if (!code?.includes('createRequire') || isNaveOwn(id)) return undefined
  if (await isStoodInFor(context, id)) return undefined
  const specifiers = await consumerSpecifiersOf(ctx, context, { code, id })
  return specifiers.length > 0 ? lineFor(moduleLabel(context.root, id), specifiers) : undefined
}

/**
 * The lines for every module of the build that takes a consumer package's module through
 * `createRequire()`, sorted: none when no module does.
 */
export async function createRequireConsumerLines(
  ctx: RenderContext,
  context: UsedContext,
): Promise<string[]> {
  const ids = [...(ctx.getModuleIds?.() ?? [])]
  const lines: string[] = []
  for (const id of ids) {
    const line = await lineOf(ctx, context, id)
    if (line !== undefined) lines.push(line)
  }
  return lines.toSorted(compareText)
}
