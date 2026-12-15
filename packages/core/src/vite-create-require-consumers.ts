/**
 * A `createRequire()` take of a JavaScript module of a package that uses Nave. Vite leaves a module
 * required that way out of the graph, and Node resolves it at run time from the built output,
 * under the `require` conditions, so the build can read neither the module nor which file it is.
 * So the take is judged by the package that holds the file, not by the module: in a module the
 * build transforms, outside Nave's own and outside a package `keepFor` lists, a take of a
 * JavaScript module (anything but `.json` and `.node`) of a package that uses Nave
 * (`vite-consumer-packages.ts`) fails the build, whether or not that module calls `cx`. A bare
 * specifier names its package; any other names the file `require()` loads from the requiring
 * module, Vite's resolver only where `require()` resolves none, and the package that holds it,
 * the one installed under `node_modules`, or, outside it, the nearest `package.json` above the
 * file that names itself or else the root package's, with each manifest with no name on the way up
 * that declares a consumer field judged too: the take fails when any of them uses Nave. The remedy
 * is to `import` the same specifier, which puts the module in the graph, or `atomic: 'all'` where
 * the requiring module is not the application's to change or the specifier has no `import` entry.
 *
 * A module of a package `keepFor` lists is not judged so, since `keepFor` stands in for the
 * package's own calls. But a `createRequire()` take of a JavaScript file of its own package whose
 * result the module hands on, which is any use but calls, fails the build too, since what it hands
 * on may be Nave's `cx` and the build does not read the file. The file is the package's own when
 * the one `require()` loads from the module lies inside the module's installed package directory,
 * links followed, and not under a `node_modules` folder of it, where another package's files are.
 * The same remedies apply.
 */
import { isBuiltin } from 'node:module'
import path from 'node:path'

import type { AstNode } from './vite-ast.ts'
import type { RenderContext } from './vite-types.ts'
import type { UsedContext } from './vite-used.ts'

import {
  installedDirectoryOf,
  isRootPackage,
  isUsingNave,
  type Judge,
  judgeOf,
  type Named,
  nearestPackageOf,
} from './vite-consumer-packages.ts'
import { filePathOf } from './vite-css-id.ts'
import { handedOutSpecifiers } from './vite-cx-handed-out.ts'
import { isDependencyId } from './vite-module-id.ts'
import { isNaveOwn, moduleLabel, packageNameOf } from './vite-module-kind.ts'
import { packageOfPath } from './vite-order.ts'
import { compareText } from './vite-problems.ts'
import { createRequireSpecifiersIn } from './vite-require-takes.ts'
import { isInsideDirectory, requiredFileOf } from './vite-required-file.ts'
import { parseOf } from './vite-takes-host.ts'

/**
 * The extensions of a file Node's `require()` does not load as JavaScript; every other file, one
 * with an extension of its own or none, is taken for a JavaScript module.
 */
const NON_SCRIPT_EXTENSIONS: ReadonlySet<string> = new Set(['.json', '.node'])

/**
 * Whether the file is one `require()` loads as something other than JavaScript.
 */
function isOtherThanScript(file: string): boolean {
  return NON_SCRIPT_EXTENSIONS.has(path.extname(file))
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
 * The file Vite's resolver gives for `specifier` from the module `id`, when `require()` resolves it
 * to none: an absolute path, or `undefined` when Vite resolves none either, rejects it, or gives
 * an id that is no file.
 */
async function viteFileOf(
  ctx: RenderContext,
  input: { readonly id: string; readonly specifier: string },
): Promise<string | undefined> {
  try {
    const resolved = await ctx.resolve?.(input.specifier, input.id)
    const file = resolved ? filePathOf(resolved.id) : undefined
    return file !== undefined && path.isAbsolute(file) ? file : undefined
  } catch {
    return undefined
  }
}

/**
 * The packages that hold the JavaScript file `file`, which the take is judged by: the one installed
 * under `node_modules`, or, outside it, the one whose `package.json` is the nearest above the file
 * that names itself or is the root package's, with the manifests with no name above the file that
 * declare a consumer field.
 */
async function packagesOfFile(judge: Judge, file: string): Promise<Named[] | undefined> {
  const installed = installedPackageOf(file)
  if (installed) return [installed]
  const owner = await nearestPackageOf(judge, file)
  return owner && [owner, ...owner.nameless]
}

/**
 * The packages `specifier` names from the module `id`, or `undefined` when it names no JavaScript
 * module of a package. A bare specifier names its package by its first segments, and is judged by
 * that package alone when `require()` resolves it to none; any other names the file `require()`
 * loads from the module, or, where it resolves none, the one Vite's resolver gives.
 */
async function packageOfTake(
  ctx: RenderContext,
  judge: Judge,
  input: { readonly id: string; readonly specifier: string },
): Promise<Named[] | undefined> {
  const { id, specifier } = input
  if (isBuiltin(specifier)) return undefined
  const from = filePathOf(id)
  const required = requiredFileOf(specifier, from)
  if (isBare(specifier)) {
    if (required !== undefined && isOtherThanScript(required)) return undefined
    const name = bareNameOf(specifier)
    return [{ name, directory: await installedDirectoryOf(judge, name, path.dirname(from)) }]
  }
  const file = required ?? (await viteFileOf(ctx, input))
  return file === undefined || isOtherThanScript(file) ? undefined : packagesOfFile(judge, file)
}

/**
 * Whether a take of the package is one the build fails on: the package uses Nave, or it is the
 * build's own root package.
 */
async function isConsumer(judge: Judge, named: Named): Promise<boolean> {
  return (await isRootPackage(judge, named)) || (await isUsingNave(judge, named))
}

/**
 * Whether a take of any of the packages is one the build fails on.
 */
async function isAnyConsumer(judge: Judge, packages: readonly Named[]): Promise<boolean> {
  for (const named of packages) {
    if (await isConsumer(judge, named)) return true
  }
  return false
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
 * Whether `createRequire()` in the module `id` loads for `specifier` a JavaScript file of the
 * package the module is installed in, by the file Node's `require()` loads, links followed. A
 * dependency installed inside the package (under its own `node_modules`) is another package's file.
 */
function isOwnFileTake(id: string, specifier: string): boolean {
  const from = filePathOf(id)
  const file = isBuiltin(specifier) ? undefined : requiredFileOf(specifier, from)
  if (file === undefined || !path.isAbsolute(file) || isOtherThanScript(file)) return false
  const own = installedPackageOf(from)
  return own?.directory !== undefined && isInsideDirectory(file, own.directory)
}

/**
 * The line for a module and the specifiers of its takes.
 */
function lineFor(label: string, specifiers: readonly string[]): string {
  const written = specifiers.map((specifier) => `'${specifier}'`).join(', ')
  const [names, those, unloadable] =
    specifiers.length === 1
      ? [
          'It names your own code or a package that uses Nave or depends on one that does',
          'that specifier',
          'that specifier does',
        ]
      : [
          'They name your own code or packages that use Nave or depend on one that does',
          'those specifiers',
          'one of them does',
        ]
  return `${label}: requires ${written} through createRequire(). ${names}, and the build does not read what createRequire() reaches, so it cannot tell what that code names, and a Nave class named there would ship with no rule. Import ${those} instead. If this module is not yours to change, or ${unloadable} not load through import, ship every atom with atomic: 'all' in navePlugin().`
}

/**
 * The line for a module of a package `keepFor` lists and the specifiers of its `createRequire()`
 * takes of JavaScript files of its own package whose result it hands on.
 */
function ownFileLineFor(label: string, specifiers: readonly string[]): string {
  const written = specifiers.map((specifier) => `'${specifier}'`).join(', ')
  const [hands, names, those, unloadable] =
    specifiers.length === 1
      ? [
          'hands on what it returns',
          'That specifier names a file of the package this module is in',
          'that specifier',
          'that specifier does',
        ]
      : [
          'hands on what they return',
          'Those specifiers name files of the package this module is in',
          'those specifiers',
          'one of them does',
        ]
  return `${label}: requires ${written} through createRequire() and ${hands}. ${names}, and keepFor stands in for that package's own calls, but the build does not read what createRequire() reaches, so it cannot tell whether what this module hands on is Nave's cx. If it is, a call your code makes through it names classes that ship with no rule, and no keepFor or cxModules entry changes that. Import ${those} instead. If this package is not yours to change, or ${unloadable} not load through import, ship every atom with atomic: 'all' in navePlugin().`
}

/**
 * The specifiers of the module's `createRequire()` takes of a consumer package's module, each once.
 */
async function consumerSpecifiersOf(
  ctx: RenderContext,
  judge: Judge,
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
    const packages = await packageOfTake(ctx, judge, { id: input.id, specifier })
    if (packages && (await isAnyConsumer(judge, packages))) found.push(specifier)
  }
  return found
}

/**
 * The line for module `id` when it takes a consumer package's module through `createRequire()`,
 * or, in a package `keepFor` lists, hands on a file of its own package it takes that way.
 */
async function lineOf(
  ctx: RenderContext,
  context: UsedContext,
  judge: Judge,
  id: string,
): Promise<string | undefined> {
  const code = ctx.getModuleInfo?.(id)?.code
  if (!code?.includes('createRequire') || isNaveOwn(id)) return undefined
  const label = moduleLabel(context.root, id)
  if (await isStoodInFor(context, id)) {
    const handedOn = await handedOutSpecifiers(ctx, { id, code }, ({ kind, specifier }) =>
      Promise.resolve(kind === 'created' && isOwnFileTake(id, specifier)),
    )
    return handedOn.length > 0 ? ownFileLineFor(label, handedOn) : undefined
  }
  const specifiers = await consumerSpecifiersOf(ctx, judge, { code, id })
  return specifiers.length > 0 ? lineFor(label, specifiers) : undefined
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
  const judge = judgeOf(context.options.keepFor, context.root)
  const lines: string[] = []
  for (const id of ids) {
    const line = await lineOf(ctx, context, judge, id)
    if (line !== undefined) lines.push(line)
  }
  return lines.toSorted(compareText)
}
