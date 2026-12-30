/**
 * Which files the graph reads as code and which it only notes.
 */
import { lstatSync, realpathSync, statSync } from 'node:fs'
import path from 'node:path'

const SOURCE_EXTENSIONS = new Set(['.cjs', '.cts', '.js', '.jsx', '.mjs', '.mts', '.ts', '.tsx'])
const MARKDOWN_EXTENSIONS = new Set(['.md', '.mdx'])
const STYLESHEET_EXTENSIONS = new Set(['.css', '.sass', '.scss'])

/**
 * Whether the file is JavaScript or TypeScript, which the graph parses.
 */
export function isSourceFile(file: string): boolean {
  return SOURCE_EXTENSIONS.has(path.extname(file)) && !file.endsWith('.d.ts')
}

/**
 * Whether the file is Markdown or MDX, which the graph does not read and names.
 */
export function isMarkdownFile(file: string): boolean {
  return MARKDOWN_EXTENSIONS.has(path.extname(file))
}

/**
 * Whether files with this extension are ones the graph reads or names: JavaScript, TypeScript,
 * Markdown or MDX. The extension is what follows the first dot of a file name, so it may hold a
 * dot of its own (`page.tsx`).
 */
export function isReadableExtension(extension: string): boolean {
  const file = `x.${extension}`
  return isSourceFile(file) || isMarkdownFile(file)
}

/**
 * Whether the file is a stylesheet Next.js runs PostCSS over.
 */
export function isStylesheetFile(file: string): boolean {
  return STYLESHEET_EXTENSIONS.has(path.extname(file))
}

/**
 * The file a path leads to: the real path of a symbolic link to a file, and the path itself for
 * anything else, a link that leads nowhere or to a folder included.
 */
export function realFileOf(file: string): string {
  try {
    return lstatSync(file).isSymbolicLink() && statSync(file).isFile() ? realpathSync(file) : file
  } catch {
    return file
  }
}

/**
 * Whether the path lies under a `node_modules` directory.
 */
export function isDependencyPath(file: string): boolean {
  return file.split(path.sep).includes('node_modules')
}

/**
 * Whether a path is inside the `node_modules` directory of one of `packages`, at any depth: a
 * package installed inside that one counts too.
 */
export function isInPackages(file: string, packages: readonly string[]): boolean {
  const place = `${file.split(path.sep).join('/')}/`
  return packages.some((name) => place.includes(`/node_modules/${name}/`))
}

/**
 * Whether a specifier is relative to the file that writes it: `.`, `..`, or one that begins with
 * `./` or `../`. One that only begins with a dot (`.app/Card`) can be an alias.
 */
export function isRelativeSpecifier(specifier: string): boolean {
  return /^\.\.?(?:$|[/\\])/u.test(specifier)
}

/**
 * Whether a specifier names a path: it is relative or absolute. An absolute one can also have an
 * alias.
 */
export function isPathSpecifier(specifier: string): boolean {
  return isRelativeSpecifier(specifier) || path.isAbsolute(specifier)
}

/**
 * The path relative to `dir` with forward slashes, `../` included for a file outside it.
 */
export function relativeTo(dir: string, file: string): string {
  return path.relative(dir, file).split(path.sep).join('/')
}

/**
 * Whether `file` lies inside `root`, or is `root`. A path is outside when its first segment below
 * the root is `..`, not when it merely begins with two dots.
 */
export function isInside(root: string, file: string): boolean {
  const relative = path.relative(root, file)
  return !(relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative))
}
