/**
 * What steers the plugin's read of the code besides the files it opens: the resolver's config
 * files and their chain, the `package.json` files it opens, the directories a specifier could have
 * matched in, the links through `node_modules` the packages were found by, and the entry files
 * reached through a link. A change to any of them after the plugin ran changes what the code
 * reaches, so the record holds each, and the build's check compares them with the disk.
 */
import { existsSync, realpathSync, statSync } from 'node:fs'
import { isBuiltin } from 'node:module'
import path from 'node:path'

import type { PathAlias } from './path-aliases.ts'

import { packagePlaces } from './package-places.ts'
import { packageNameOfSpecifier } from './packages.ts'
import { aliasCandidates } from './path-aliases.ts'
import {
  isDependencyPath,
  isMarkdownFile,
  isPathSpecifier,
  isRelativeSpecifier,
  isSourceFile,
} from './source-files.ts'

/**
 * The extensions a module can be imported without.
 */
export const MODULE_EXTENSIONS: ReadonlySet<string> = new Set([
  '.cjs',
  '.cts',
  '.js',
  '.json',
  '.jsx',
  '.mjs',
  '.mts',
  '.ts',
  '.tsx',
])

/**
 * The entries of a directory that could be what a specifier names: those called `stem`, or
 * `stem.` and an extension.
 */
export interface Stem {
  readonly directory: string
  readonly stem: string
}

export interface ResolutionInputs {
  /**
   * Files the resolution depends on, absolute, whether they exist or not: a config file that is
   * not there is one the resolver looked for.
   */
  readonly files: Set<string>
  /**
   * The `package.json` files that say which file a config extends when it names a package,
   * absolute. Apart from `files`, because `next dev` on webpack reads the config only as it starts.
   */
  readonly configManifests: Set<string>
  /**
   * The entries of directories that a specifier could have matched, by directory and stem.
   */
  readonly stems: Map<string, Stem>
  /**
   * Where a package was looked for through `node_modules`, absolute, nearest first: in a
   * directory that has a `node_modules`, the package's place in it (a link or a directory when the
   * package is there, nothing when it is not); in one that has none, the `node_modules` itself,
   * which a later install would create. Each entry file reached through a link is here too.
   */
  readonly links: Set<string>
  /**
   * The nearest `package.json` above a directory, once found.
   */
  readonly manifests: Map<string, string | undefined>
  /**
   * The (directory, package) pairs whose `node_modules` candidates were noted.
   */
  readonly probed: Set<string>
}

/**
 * Inputs with nothing noted yet.
 */
export function emptyInputs(): ResolutionInputs {
  return {
    files: new Set(),
    configManifests: new Set(),
    stems: new Map(),
    links: new Set(),
    manifests: new Map(),
    probed: new Set(),
  }
}

/**
 * The file an entry is read as: the file it leads to, by `links`, or the entry itself when the
 * graph would not read that file by its name (`shared/view`, `shared/view.es6`), which a bundler
 * can still build through a link called `page.js`. An entry reached through a link, a file's or a
 * folder's, is noted, since pointing the link elsewhere changes what the code reaches.
 */
export function followEntry(
  inputs: Pick<ResolutionInputs, 'links'>,
  entry: string,
  links: ReadonlyMap<string, string>,
): string {
  const file = links.get(entry)
  if (file === undefined) return entry
  inputs.links.add(entry)
  return isSourceFile(file) || isMarkdownFile(file) ? file : entry
}

/**
 * The nearest `package.json` at or above `directory`, or `undefined`. Each directory searched
 * that has none is noted with its absent `package.json`, since creating one changes which
 * `package.json` governs the files below.
 */
function nearestManifest(inputs: ResolutionInputs, directory: string): string | undefined {
  if (inputs.manifests.has(directory)) return inputs.manifests.get(directory)
  const file = path.join(directory, 'package.json')
  const parent = path.dirname(directory)
  let found: string | undefined
  if (existsSync(file)) {
    found = file
  } else {
    // A `package.json` created here would be the nearest one.
    inputs.files.add(file)
    if (parent !== directory) found = nearestManifest(inputs, parent)
  }
  inputs.manifests.set(directory, found)
  return found
}

/**
 * Notes the `package.json` that governs `directory`.
 */
function noteManifestOf(inputs: ResolutionInputs, directory: string): void {
  const manifest = nearestManifest(inputs, directory)
  if (manifest !== undefined) inputs.files.add(manifest)
}

/**
 * A file name without the extension a module is imported with, as the resolver's extension alias
 * reads it: `util.js` is looked for as `util.ts`.
 */
function stemOf(name: string): string {
  const extension = path.extname(name)
  return MODULE_EXTENSIONS.has(extension) ? name.slice(0, -extension.length) : name
}

/**
 * Notes that the entries of `directory` called `stem` steer the resolution.
 */
function noteStem(inputs: ResolutionInputs, directory: string, stem: string): void {
  inputs.stems.set(`${directory}\0${stem}`, { directory, stem })
}

/**
 * Notes the `package.json` in `directory`, or the place of the absent one: a later one could name
 * the file the directory gives. Both are noted by the real path, as the resolver returns files. On
 * Linux, Turbopack watches one path for each directory, so a file declared through a symbolic link
 * takes the events of the components in the directory, and a page stops following their edits.
 */
function noteManifestIn(inputs: ResolutionInputs, directory: string): void {
  const file = path.join(realpathSync(directory), 'package.json')
  inputs.files.add(existsSync(file) ? realpathSync(file) : file)
}

/**
 * Notes where a relative specifier could have matched: beside the path it names, and, if that is
 * a directory, in it.
 */
function noteRelative(
  inputs: ResolutionInputs,
  importerDirectory: string,
  specifier: string,
): void {
  const target = path.resolve(importerDirectory, specifier)
  noteStem(inputs, path.dirname(target), stemOf(path.basename(target)))
  try {
    if (!statSync(target).isDirectory()) return
  } catch {
    return
  }
  noteStem(inputs, target, 'index')
  noteManifestIn(inputs, target)
}

/**
 * Notes where a file the specifier resolved to could have been something else: beside it under
 * the same name with another extension, and, for an `index` file, beside its directory.
 */
function noteResolvedFile(inputs: ResolutionInputs, file: string): void {
  const directory = path.dirname(file)
  const stem = stemOf(path.basename(file))
  noteStem(inputs, directory, stem)
  if (stem === 'index') noteStem(inputs, path.dirname(directory), path.basename(directory))
}

/**
 * Notes each place a package named by `specifier` was looked for from `importerDirectory`. A name
 * no `node_modules` holds (an alias, a typo) notes nothing.
 */
function noteLinks(inputs: ResolutionInputs, importerDirectory: string, specifier: string): void {
  const name = packageNameOfSpecifier(specifier)
  const key = `${importerDirectory}\0${name}`
  if (inputs.probed.has(key)) return
  inputs.probed.add(key)
  const { found, looked } = packagePlaces(importerDirectory, name)
  if (found === undefined) return
  for (const place of looked) inputs.links.add(place)
  noteManifestIn(inputs, found)
}

/**
 * The specifier as written, and cut before each `?` or `#` in it. Any of them can be where a query
 * or a fragment starts, or a character of the file's name, and with no file there yet nothing tells
 * which. A `#` that opens the specifier is part of its name.
 */
function readingsOf(specifier: string): string[] {
  const cut = specifier.matchAll(/(?!^)[#?]/gu).map(({ index }) => specifier.slice(0, index))
  return [specifier, ...cut]
}

/**
 * Notes where a relative or absolute specifier was looked for: from the importer's directory, and,
 * for an absolute one, from the project directory `dir`.
 */
function notePath(
  inputs: ResolutionInputs,
  from: { readonly dir: string; readonly importerDirectory: string },
  specifier: string,
): void {
  for (const reading of readingsOf(specifier)) {
    if (specifier.startsWith('/')) noteRelative(inputs, from.dir, `.${reading}`)
    noteRelative(inputs, from.importerDirectory, reading)
  }
}

/**
 * Notes where a specifier an alias could have sent elsewhere was looked for: each path the
 * aliases list for it, as a relative specifier is noted.
 */
function noteAliasTargets(
  inputs: ResolutionInputs,
  aliases: readonly PathAlias[],
  specifier: string,
): void {
  const candidates = readingsOf(specifier).flatMap((reading) => aliasCandidates(aliases, reading))
  for (const candidate of candidates) {
    noteRelative(inputs, path.dirname(candidate), candidate)
  }
}

/**
 * Notes what resolving `specifier` from `importer` depended on, given the files it resolved to and
 * the `paths` aliases in effect where it is written.
 */
export function noteResolution(
  inputs: ResolutionInputs,
  input: {
    readonly aliases: readonly PathAlias[]
    /**
     * The project directory, which an absolute specifier starts from.
     */
    readonly dir: string
    readonly importer: string
    readonly resolved: readonly string[]
    readonly specifier: string
  },
): void {
  const { dir, importer, specifier, resolved, aliases } = input
  const importerDirectory = path.dirname(importer)
  noteManifestOf(inputs, importerDirectory)
  if (isPathSpecifier(specifier)) {
    notePath(inputs, { dir, importerDirectory }, specifier)
  } else if (!isBuiltin(specifier) && !specifier.startsWith('#')) {
    noteLinks(inputs, importerDirectory, specifier)
  }
  if (!isRelativeSpecifier(specifier)) noteAliasTargets(inputs, aliases, specifier)
  for (const file of resolved) {
    noteManifestOf(inputs, path.dirname(file))
    if (!isDependencyPath(file)) noteResolvedFile(inputs, file)
  }
}
