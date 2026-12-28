/**
 * The extensions the resolver tries for an import, in the orders that between them give every file
 * one of Next.js's bundlers can take.
 */

/**
 * The extensions tried for a specifier written without one. With their default options, where
 * Next.js's bundlers agree on which of two files wins, this order gives that file. They disagree on
 * `.js` beside `.ts`, `.tsx` or `.jsx`, and on `.mjs` beside those three. Neither tries the
 * extensions in `UNTRIED_EXTENSIONS`, so a file with one of them comes after every other.
 *
 * An app can set its own list (`turbopack.resolveExtensions`, or webpack's `resolve.extensions`),
 * which this package does not read, so the order in `TYPESCRIPT_FIRST_EXTENSIONS` is tried too, and
 * where the two orders pick different files both are read. A list that puts first a file neither
 * picks, such as `.jsx` ahead of `.js`, is not followed.
 */
const EXTENSIONS = ['.tsx', '.ts', '.js', '.jsx', '.mjs', '.json', '.mts', '.cts', '.cjs']

/**
 * A second order for a specifier written without an extension, with TypeScript files ahead of
 * JavaScript ones. It is tried as well as `EXTENSIONS`, since an app's own list of extensions can
 * have a bundler take a file that the default list does not, and this order picks some of those.
 */
const TYPESCRIPT_FIRST_EXTENSIONS = [
  '.ts',
  '.tsx',
  '.mts',
  '.cts',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.json',
]

/**
 * The extensions neither bundler tries with its default options. Both pass over a file with one of
 * them for a later choice: the next target of an alias, a package, or the directory beside it. An
 * app's own list can hold them, so each order is tried with them and without them.
 */
const UNTRIED_EXTENSIONS = new Set(['.cjs', '.cts', '.mts'])

/**
 * An order of extensions without the ones neither bundler tries.
 */
function onlyTried(extensions: readonly string[]): string[] {
  return extensions.filter((extension) => !UNTRIED_EXTENSIONS.has(extension))
}

/**
 * The files `experimental.extensionAlias` can have webpack take for a JavaScript extension.
 * Without it, both bundlers take the file as written, so each specifier is resolved both without
 * it, in the order of `EXTENSIONS`, and with it, in the order of `TYPESCRIPT_FIRST_EXTENSIONS`.
 */
const EXTENSION_ALIAS = {
  '.cjs': ['.cts', '.cjs'],
  '.js': ['.ts', '.tsx', '.js'],
  '.jsx': ['.tsx', '.jsx'],
  '.mjs': ['.mts', '.mjs'],
}

/**
 * What each import is resolved with: each order, with the extensions neither bundler tries and
 * without them. The first two take a file as written, and the last two the TypeScript file beside
 * it first, with or without an extension.
 */
export const EXTENSION_OPTIONS = [
  { extensions: EXTENSIONS },
  { extensions: onlyTried(EXTENSIONS) },
  { extensions: TYPESCRIPT_FIRST_EXTENSIONS, extensionAlias: EXTENSION_ALIAS },
  { extensions: onlyTried(TYPESCRIPT_FIRST_EXTENSIONS), extensionAlias: EXTENSION_ALIAS },
]
