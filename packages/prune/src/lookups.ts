/**
 * Where an import is looked for, given the `paths` and `baseUrl` in effect where it is written, as
 * Next.js's bundlers look for it. The two differ in places: which of two `paths` entries they take,
 * what they look for under `baseUrl`, and whether it comes before `node_modules`. The files of both
 * are read.
 *
 * Both are followed even though the plugin can tell which bundler runs it. The two share one
 * record of what was read, and webpack keeps the stylesheet of an earlier build in its cache, so a
 * webpack build can be checked against the record of a Turbopack one: what is read cannot depend on
 * the bundler. Reading a file one build does not bundle keeps too much CSS, which is safe.
 */
import { existsSync } from 'node:fs'
import { isBuiltin } from 'node:module'
import path from 'node:path'

import type { Reading } from './config-extends.ts'
import type { ConfigPaths } from './config-paths.ts'
import type { PathAlias } from './path-aliases.ts'

import { packageNameOfSpecifier } from './packages.ts'
import { capturedBy, substituted } from './path-aliases.ts'
import { isRelativeSpecifier, relativeTo } from './source-files.ts'

/**
 * The entry webpack takes for `name` among the ones that match it: the one that equals it, else
 * the one with the longest text before its star, the first of them when several are as long.
 */
function entryOnWebpack(matching: readonly PathAlias[], name: string): PathAlias | undefined {
  const exact = matching.find(({ pattern }) => pattern === name)
  if (exact) return exact
  return matching.toSorted((a, b) => b.pattern.indexOf('*') - a.pattern.indexOf('*'))[0]
}

/**
 * The entry Turbopack takes among the ones that match a name: the one with the longest text before
 * its star, the whole text of one without a star. Among several as long, one with a star comes
 * before one without, and the longest text after the star first.
 */
function entryOnTurbopack(matching: readonly PathAlias[]): PathAlias | undefined {
  const textBefore = ({ pattern }: PathAlias): number => pattern.split('*', 1)[0]?.length ?? 0
  return matching.toSorted(
    (a, b) => textBefore(b) - textBefore(a) || b.pattern.length - a.pattern.length,
  )[0]
}

/**
 * The entry to follow for `name` under `reading`: the one its bundler takes, or `undefined` when
 * nothing matches. When the star of the entry stands for no text, webpack leaves the star in a
 * target that has one, where no file is, and takes a target without one as written, so only those
 * are kept.
 */
function entryUnder(
  reading: Reading,
  paths: readonly PathAlias[],
  name: string,
): PathAlias | undefined {
  const matching = paths.filter(({ pattern }) => capturedBy(pattern, name) !== undefined)
  if (reading === 'turbopack') return entryOnTurbopack(matching)
  const entry = entryOnWebpack(matching, name)
  const isStarEmpty = entry?.pattern.includes('*') && capturedBy(entry.pattern, name) === ''
  if (!entry || !isStarEmpty) return entry
  return { ...entry, targets: entry.targets.filter((target) => !target.includes('*')) }
}

/**
 * The specifier that names `target` from `directory`. It is relative, so a `?` or `#` in the
 * project's own path is not read as a query, and keeps the slash at the end of one that names a
 * directory and never the file beside it.
 */
export function specifierOf(directory: string, target: string): string {
  const relative = relativeTo(directory, target)
  return `./${relative}${relative !== '' && target.endsWith('/') ? '/' : ''}`
}

/**
 * Where the `paths` entry `alias` sends `name`, in order, the targets that are declaration files
 * apart from the others, and the targets that end in a slash once more without it.
 */
function aliasTargets(
  alias: PathAlias | undefined,
  name: string,
): {
  readonly declarations: string[]
  readonly sources: string[]
  readonly unslashed: string[]
} {
  const captured = (alias && capturedBy(alias.pattern, name)) ?? ''
  const targets = alias?.targets ?? []
  const substitute = (isDeclaration: boolean): string[] =>
    targets
      .filter((target) => target.endsWith('.d.ts') === isDeclaration)
      .map((target) => substituted(target, captured))
  const unslashed = targets
    .filter((target) => target.endsWith('/'))
    .map((target) => path.resolve(substituted(target, captured)))
  return { sources: substitute(false), declarations: substitute(true), unslashed }
}

/**
 * A specifier without its query or fragment. One may open with `#`, which is then part of its name.
 */
function nameOf(specifier: string): string {
  const mark = specifier.slice(1).search(/[#?]/u)
  return mark === -1 ? specifier : specifier.slice(0, mark + 1)
}

/**
 * A specifier to resolve, and where.
 */
export interface Lookup {
  /**
   * The directory a bare specifier is looked for in, as in a `node_modules`; the `node_modules`
   * directories above the importer when left out.
   */
  readonly modules?: string
  readonly specifier: string
}

/**
 * Whether `modules` has a directory that `name`, looked up there as in a `node_modules`, can be read
 * from differently than a path: the one it names, or one with a `package.json` above it.
 */
function isPackageIn(modules: string, name: string): boolean {
  const directory = path.join(modules, packageNameOfSpecifier(name))
  const isWhole = path.join(modules, name) === directory
  return existsSync(isWhole ? directory : path.join(directory, 'package.json'))
}

/**
 * The places `baseUrl` gives `name`, to be tried one or the other. As a path, the file `k.js` comes
 * before the directory `k`, which webpack does. As a package in the directory `baseUrl` names, the
 * directory comes first, as on Turbopack, and the `exports` of its `package.json` count, as on both.
 */
function placesInBaseUrl(
  baseUrl: string | undefined,
  directory: string,
  { name, query }: { readonly name: string; readonly query: string },
): Lookup[][] {
  if (baseUrl === undefined || path.isAbsolute(name)) return [[]]
  const asPath = { specifier: `${specifierOf(directory, `${baseUrl}/${name}`)}${query}` }
  if (!isPackageIn(baseUrl, name)) return [[asPath]]
  return [[asPath], [{ specifier: `${name}${query}`, modules: baseUrl }]]
}

/**
 * The lists of lookups to try under one reading for `specifier` written in `directory`. In each, the
 * first that resolves is the one taken: each source target of the `paths` entry followed, then the
 * place `baseUrl` gives it and the specifier as written, in that order on Turbopack and in the other
 * on webpack, where a package comes first. A name Node also has is looked for under `baseUrl` first
 * on webpack too: for the browser, webpack takes that file unless `node_modules` has a package of
 * the name. What is left when nothing else is there comes last: the targets that end in a slash,
 * without it, since Turbopack takes `./lib/f.js/` to the file, and then the entry's declaration
 * targets, which hold no code. A relative specifier is only tried as written. An absolute one can
 * have an alias, which Turbopack follows and webpack does not, and `baseUrl` never applies to it.
 */
function lookupsFor(
  { baseUrl, paths, reading }: ConfigPaths,
  directory: string,
  specifier: string,
): Lookup[][] {
  if (isRelativeSpecifier(specifier)) return [[{ specifier }]]
  const name = nameOf(specifier)
  const query = specifier.slice(name.length)
  const written = (targets: readonly string[]): Lookup[] =>
    targets.map((target) => ({ specifier: `${specifierOf(directory, target)}${query}` }))
  const isAliasable = reading === 'turbopack' || !path.isAbsolute(name)
  const isBaseUrlFirst = reading === 'turbopack' || isBuiltin(name)
  const inBaseUrl = placesInBaseUrl(baseUrl, directory, { name, query })
  const alias = entryUnder(reading, isAliasable ? paths : [], name)
  const { sources, declarations, unslashed } = aliasTargets(alias, name)
  return inBaseUrl.map((places) => [
    ...written(sources),
    ...(isBaseUrlFirst ? [...places, { specifier }] : [{ specifier }, ...places]),
    ...written(unslashed),
    ...written(declarations),
  ])
}

/**
 * The lists of lookups to try for `specifier` written in `directory`, each on its own, given the
 * `paths` and `baseUrl` in effect there. The same list is given once.
 */
export function lookupListsFor(
  configPaths: readonly ConfigPaths[],
  directory: string,
  specifier: string,
): Lookup[][] {
  const lists = configPaths.flatMap((paths) => lookupsFor(paths, directory, specifier))
  return new Map(lists.map((list) => [JSON.stringify(list), list])).values().toArray()
}
