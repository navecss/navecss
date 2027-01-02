/**
 * Where the graph starts: every file Next.js renders or runs by convention, under `app/` or
 * `src/app/`, `pages/` or `src/pages/`, and the root files it loads (`proxy`, `instrumentation`,
 * `mdx-components`). A convention a later Next.js release adds is not read until this list
 * names it.
 */
import path from 'node:path'

import type { Folder, Found } from './folders.ts'

import { compareText } from './compare-text.ts'
import { folderAt, linksOf, listing } from './folders.ts'
import { isMarkdownFile, isReadableExtension, isSourceFile } from './source-files.ts'

const APP_CONVENTIONS = new Set([
  'default',
  'error',
  'forbidden',
  'global-error',
  'global-not-found',
  'layout',
  'loading',
  'not-found',
  'page',
  'route',
  'template',
  'unauthorized',
])

const ROOT_EXTENSIONS = ['cjs', 'cts', 'js', 'jsx', 'mjs', 'mts', 'ts', 'tsx']

const ROOT_CONVENTIONS = new Set([
  'instrumentation',
  'instrumentation-client',
  'mdx-components',
  'proxy',
])

/**
 * The glob of a folder of `app/` or `pages/`, which no other directory is given.
 */
export const ENTRIES_GLOB = '**/*'

/**
 * A directory the entries were selected from.
 */
export interface SelectedDirectory {
  readonly path: string
  /**
   * The names in the directory that took part in the selection, sorted: the entry files and the
   * subdirectories walked. Other files do not change what is selected.
   */
  readonly names: readonly string[]
  /**
   * Whether the selection descends into subdirectories.
   */
  readonly isRecursive: boolean
  /**
   * The pattern of file names a bundler needs to watch in the directory.
   */
  readonly glob: string
  /**
   * The names of the files the directory is watched for, there or not, where those are known.
   */
  readonly candidates?: readonly string[]
}

export interface Entries {
  readonly files: string[]
  readonly directories: SelectedDirectory[]
  /**
   * The entries under `pages/` or `src/pages/`, which are in `files` too.
   */
  readonly pagesFiles: string[]
  /**
   * The entries reached through a symbolic link, a file's or a folder's, by their path in the
   * project, with the real path of each.
   */
  readonly links: ReadonlyMap<string, string>
  /**
   * The folders reached through a symbolic link, by their path in the project, with the real path
   * of each.
   */
  readonly linkedFolders: ReadonlyMap<string, string>
}

/**
 * Whether a file name is a convention file (`page.tsx`), judged by the name before its extension,
 * or before one of the configured page extensions (`page.page.tsx` for `page.tsx`).
 */
function isConventionFile(
  name: string,
  conventions: ReadonlySet<string>,
  pageExtensions: readonly string[],
): boolean {
  const extension = path.extname(name)
  if (
    (isSourceFile(name) || isMarkdownFile(name)) &&
    conventions.has(name.slice(0, -extension.length))
  ) {
    return true
  }
  return pageExtensions.some(
    (configured) =>
      name.endsWith(`.${configured}`) && conventions.has(name.slice(0, -(configured.length + 1))),
  )
}

/**
 * Whether Next.js routes the pages in a directory of the App Router: not in a private folder. The
 * Pages Router has no private folders. Both route a dot directory, such as `.well-known`, and one
 * named `node_modules`.
 */
function isRouted(name: string): boolean {
  return !name.startsWith('_')
}

/**
 * Selects from the tree under `root`: files `isEntry` accepts, in it and in every directory below it
 * whose name `isEntered` accepts. A link to a folder is read as that folder. One that leads back to
 * a folder it was reached through is left out: it holds no file that folder does not, and following
 * it would not end.
 */
function walk(
  root: Folder,
  isEntry: (name: string) => boolean,
  isEntered: (name: string) => boolean,
): Entries {
  const entries: Found[] = []
  const walked: Folder[] = []
  const directories: SelectedDirectory[] = []
  const queue = [root]
  while (queue.length > 0) {
    const folder = queue.pop()!
    const found = listing(folder)
    const folders = found.filter((entry) => entry.isDirectory && isEntered(entry.name))
    const files = found.filter((entry) => !entry.isDirectory && isEntry(entry.name))
    const ahead = folders.filter(({ real }) => !folder.above.includes(real))
    // A link left out is not named, so pointing it at a folder that is read changes the list.
    const names = [...ahead.map(({ name }) => `${name}/`), ...files.map(({ name }) => name)]
    queue.push(...ahead.map((entry) => ({ ...entry, above: [...folder.above, entry.real] })))
    entries.push(...files)
    walked.push(folder)
    directories.push({
      path: folder.path,
      names: names.toSorted(compareText),
      isRecursive: true,
      glob: ENTRIES_GLOB,
    })
  }
  return {
    files: entries.map((entry) => entry.path),
    directories,
    pagesFiles: [],
    links: linksOf(entries),
    linkedFolders: linksOf(walked),
  }
}

/**
 * The root conventions of `base`: only the files directly in it.
 */
function rootEntries(base: Folder, pageExtensions: readonly string[]): Entries {
  const found = listing(base)
    .filter(
      (entry) =>
        !entry.isDirectory && isConventionFile(entry.name, ROOT_CONVENTIONS, pageExtensions),
    )
    .toSorted((a, b) => compareText(a.name, b.name))
  const extensions = [...new Set([...ROOT_EXTENSIONS, ...pageExtensions])]
  return {
    pagesFiles: [],
    links: linksOf(found),
    linkedFolders: linksOf([base]),
    files: found.map((entry) => entry.path),
    directories: [
      {
        path: base.path,
        names: found.map(({ name }) => name),
        isRecursive: false,
        glob: `{${[...ROOT_CONVENTIONS].join(',')}}.{${extensions.join(',')}}`,
        candidates: [...ROOT_CONVENTIONS].flatMap((name) =>
          extensions.map((extension) => `${name}.${extension}`),
        ),
      },
    ],
  }
}

/**
 * Whether the App Router directory `app` of the project in `dir` holds a file with one of `names`
 * where Next.js routes it.
 */
export function hasRoutedFile(dir: string, app: string, names: ReadonlySet<string>): boolean {
  return walk(folderAt(dir, app), (name) => names.has(name), isRouted).files.length > 0
}

/**
 * Every entry of the project in `dir`. `pageExtensions` are the config's, matched beside the
 * default extensions; one the package cannot read as code or Markdown is left out here, since
 * `withNave()` refuses it before a build gets this far.
 */
export function findEntries(dir: string, pageExtensions: readonly string[] = []): Entries {
  const extensions = pageExtensions.filter((extension) => isReadableExtension(extension))
  const parts: Entries[] = []
  const pagesFiles: string[] = []
  for (const base of [dir, path.join(dir, 'src')]) {
    const app = folderAt(dir, path.join(base, 'app'))
    const pages = walk(
      folderAt(dir, path.join(base, 'pages')),
      (name) => isSourceFile(name) || isMarkdownFile(name),
      () => true,
    )
    pagesFiles.push(...pages.files)
    parts.push(
      rootEntries(folderAt(dir, base), extensions),
      walk(app, (name) => isConventionFile(name, APP_CONVENTIONS, extensions), isRouted),
      pages,
    )
  }
  return {
    files: parts.flatMap((part) => part.files),
    directories: parts.flatMap((part) => part.directories),
    pagesFiles,
    links: new Map(parts.flatMap((part) => [...part.links])),
    linkedFolders: new Map(parts.flatMap((part) => [...part.linkedFolders])),
  }
}
