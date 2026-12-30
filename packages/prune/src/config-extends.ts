/**
 * The files one `extends` value could name, under each of the ways Next.js's bundlers read it.
 */
import { realpathSync, statSync } from 'node:fs'
import path from 'node:path'
import { ResolverFactory } from 'oxc-resolver'

import { packageCopies } from './package-places.ts'
import { packageNameOfSpecifier } from './packages.ts'

/**
 * Whether a path is a file.
 */
export function isFile(file: string): boolean {
  return statSync(file, { throwIfNoEntry: false })?.isFile() === true
}

/**
 * The two ways Next.js's bundlers read a config: webpack as TypeScript does, and Turbopack in its
 * own way. They take a package `extends` names to different files, where Turbopack takes `main`, or
 * the `exports` entry under `require` or `node`, before the package's `tsconfig.json`; and they
 * read an extended config that is a symbolic link from different places (`placeOf`).
 */
export const READINGS = ['typescript', 'turbopack'] as const

export type Reading = (typeof READINGS)[number]

/**
 * The path that what the config in `file` names is relative to. Turbopack reads an extended config
 * that is a symbolic link from the place it links to, and webpack from the link. Both read the
 * project's own config, `project`, from the project.
 */
export function placeOf(file: string, project: string, reading: Reading): string {
  return reading === 'turbopack' && file !== project && isFile(file) ? realpathSync(file) : file
}

export type FindPackageConfig = (from: string, value: string) => Readonly<Record<Reading, string[]>>

/**
 * A resolver of the config a package provides, through `exports` when it has them, else the file
 * the `field` of its `package.json` names, else the JSON file called `name` in it.
 * `extensionAlias` names the files looked for in place of one with the extension it lists.
 */
function packageConfigResolver(
  conditionNames: string[],
  field: string,
  name: string,
  extensionAlias: Record<string, string[]> = {},
): ResolverFactory {
  return new ResolverFactory({
    conditionNames,
    extensionAlias,
    extensions: ['.json'],
    mainFields: [field],
    mainFiles: [name],
  })
}

/**
 * What `value` names from `directory`. A copy of the package whose `exports` do not give it is
 * passed over for the next one up, where the resolver alone stops, as Node does.
 */
function findInCopies(
  factory: ResolverFactory,
  directory: string,
  value: string,
): string | undefined {
  const copies = packageCopies(directory, packageNameOfSpecifier(value))
  for (const { from } of copies) {
    const { path: file } = factory.sync(from, value)
    if (file !== undefined) return file
  }
  return undefined
}

/**
 * A file as a list, empty for none.
 */
function listOfOne(file: string | undefined): string[] {
  return file === undefined ? [] : [file]
}

/**
 * Finds the config a package provides, under each reading. TypeScript's takes the file the
 * `tsconfig` field names, else the `tsconfig.json`, and tries `main` for a package that has
 * neither. Turbopack's looks for the value in every `node_modules` up the tree, and only then for
 * the `tsconfig` in it, so a package further up that has a `main` wins over a nearer one that has
 * only a `tsconfig.json`. Both pass over a copy of the package whose `exports` do not give the
 * value. A reading that finds nothing takes the file of the other. What it reads is kept, so each
 * read of a chain makes its own.
 */
export function createPackageConfigFinder(): FindPackageConfig {
  const conditions = ['require', 'types', 'node']
  // TypeScript takes the `.json` beside a script that `exports` names. The second resolver is left
  // without that, so a `main` that names a script reads as it did.
  const typescript = [
    packageConfigResolver(conditions, 'tsconfig', 'tsconfig', { '.js': ['.json'] }),
    packageConfigResolver(conditions, 'main', 'tsconfig'),
  ]
  const turbopack = packageConfigResolver(['require', 'node'], 'main', 'index')
  return (from, value) => {
    const directory = path.dirname(from)
    const asTypeScript = typescript
      .map((factory) => findInCopies(factory, directory, value))
      .find((file) => file !== undefined)
    const asTurbopack = [value, `${value}/tsconfig`]
      .map((one) => findInCopies(turbopack, directory, one))
      .find((file) => file !== undefined)
    return {
      typescript: listOfOne(asTypeScript ?? asTurbopack),
      turbopack: listOfOne(asTurbopack ?? asTypeScript),
    }
  }
}

/**
 * The paths a relative or absolute `extends` value could name from the config at `from`: the path as
 * written and with `.json`, and the `tsconfig.json` in it when neither is a file. That last one is a
 * lenient reading: both bundlers refuse a directory there, so their build stops by itself.
 */
function pathCandidates(from: string, value: string): string[] {
  const target = path.resolve(path.dirname(from), value)
  if (target.endsWith('.json')) return [target]
  const files = [target, `${target}.json`]
  return files.some((file) => isFile(file)) ? files : [...files, path.join(target, 'tsconfig.json')]
}

/**
 * Whether an `extends` value is a path, and not the name of a package.
 */
export function isPathValue(value: string): boolean {
  return value.startsWith('.') || path.isAbsolute(value)
}

/**
 * The paths an `extends` value could name under `reading`, from `place`, where it reads the config:
 * a path, or the file a package of that name provides.
 */
export function extendsCandidates(
  place: string,
  value: string,
  reading: Reading,
  findPackageConfig: FindPackageConfig,
): string[] {
  return isPathValue(value)
    ? pathCandidates(place, value)
    : findPackageConfig(place, value)[reading]
}
