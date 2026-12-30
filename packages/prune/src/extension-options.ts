/**
 * The extensions the resolver tries for an import, in the orders that between them give every file
 * one of Next.js's bundlers can take.
 */

/**
 * The extensions neither bundler tries with its default options. Both pass over a file with one of
 * them for a later choice: the next target of an alias, a package, or the directory beside it. An
 * app's own list can hold them, so each kind of order is tried with them and without them.
 */
const UNTRIED_EXTENSIONS = new Set(['.cjs', '.cts', '.mts'])

/**
 * The order each bundler tries extensions in for a specifier written without one, with its default
 * options. They disagree on `.js` and `.mjs` beside `.ts`, `.tsx` or `.jsx`, and both files are read
 * then.
 *
 * An app can set its own list (`turbopack.resolveExtensions`, or webpack's `resolve.extensions`),
 * which this package does not read, so the order in `TYPESCRIPT_FIRST_EXTENSIONS` is tried too. A
 * list that puts first a file none of the three orders picks is not followed.
 */
const TURBOPACK_EXTENSIONS = ['.tsx', '.ts', '.jsx', '.js', '.mjs', '.json']
const WEBPACK_EXTENSIONS = ['.js', '.mjs', '.tsx', '.ts', '.jsx', '.json']

/**
 * A third order for a specifier written without an extension, with TypeScript files ahead of
 * JavaScript ones. It is tried as well as the bundlers' own, since an app's own list of extensions
 * can have a bundler take a file that the default list does not, and this order picks some of those.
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
 * The files `experimental.extensionAlias` can have webpack take for a JavaScript extension.
 * Without it, both bundlers take the file as written, so each specifier is resolved both without
 * it, in the bundlers' own orders, and with it, in the order of `TYPESCRIPT_FIRST_EXTENSIONS`.
 */
const EXTENSION_ALIAS = {
  '.cjs': ['.cts', '.cjs'],
  '.js': ['.ts', '.tsx', '.js'],
  '.jsx': ['.tsx', '.jsx'],
  '.mjs': ['.mts', '.mjs'],
}

/**
 * What each import is resolved with. The first three take a file as written, and the last two the
 * TypeScript file beside it first, with or without an extension. One order is enough for the
 * extensions neither bundler tries: the two differ only on files both try.
 */
export const EXTENSION_OPTIONS = [
  { extensions: TURBOPACK_EXTENSIONS },
  { extensions: WEBPACK_EXTENSIONS },
  { extensions: [...TURBOPACK_EXTENSIONS, ...UNTRIED_EXTENSIONS] },
  { extensions: TYPESCRIPT_FIRST_EXTENSIONS, extensionAlias: EXTENSION_ALIAS },
  {
    extensions: TYPESCRIPT_FIRST_EXTENSIONS.filter(
      (extension) => !UNTRIED_EXTENSIONS.has(extension),
    ),
    extensionAlias: EXTENSION_ALIAS,
  },
]
