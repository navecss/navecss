/**
 * The messages the plugin gives the bundler so it runs the plugin again when what the plugin read
 * changes: a `dependency` for each file, a `dir-dependency` for each directory files were selected
 * from. Never a directory as a `dependency`, and nothing outside the root Next.js infers, for
 * either bundler (Turbopack panics on a file outside it, and Next.js 16.2.0 on webpack crashed on
 * the next build).
 *
 * On webpack a file is not also declared when a declared directory reaches it. Next.js hands
 * webpack a `dir-dependency` as the directory alone, without its glob, and webpack reads that
 * directory at every depth but skips each entry whose name begins with a dot, so the directory
 * covers each file below it with no dot-named segment on the way (`.postcssrc.json` and a file in
 * `.config/` are still named) and webpack follows a symbolic link it meets there, so a file it
 * reaches through a link into `node_modules/` is covered too; given both, webpack can fail to hash
 * the directory, which killed the warm build with "Cannot read properties of undefined (reading
 * 'length')". Turbopack reads the glob and is given every file and every directory.
 *
 * Webpack does not read a folder of `node_modules/` it takes for a package: it goes by the name and
 * the version in the folder's `package.json`. In one with no name there it would miss every edit, so
 * the files read in it are named. In one with a name it goes by the version even when a file is
 * named, so they are not.
 *
 * From Next.js 16.4 on, `next dev` on Turbopack leaves names that start with a dot out of what it
 * watches in a directory, but not a directory it is given by name. So it is also given the
 * `.well-known` that each folder pages are looked for in does not hold yet.
 *
 * Webpack cannot hash a directory that holds a symbolic link to a file, at any depth, and then
 * drops every message of the stylesheet, so naming the files as well would not help:
 * `webpack-snapshot.ts` has that stylesheet built again each time.
 */
import type { Message } from 'postcss'

import { lstatSync, readFileSync } from 'node:fs'
import path from 'node:path'

import type { SelectedDirectory } from './entries.ts'

import { ENTRIES_GLOB } from './entries.ts'
import { realPlaceIn } from './folders.ts'
import { isInside } from './source-files.ts'

const PLUGIN = 'postcss-nave-prune'

const MODULES = 'node_modules'

/**
 * A part of a package's name as webpack reads it from a path, a scope's with its `@`.
 */
const PACKAGE_NAME_PART = /^@?[^.@][^@]*$/u

const WELL_KNOWN = '.well-known'

/**
 * Whether webpack's reading of `directory` reaches `file`: webpack reads a directory it is handed
 * at every depth, but skips each entry whose name begins with a dot.
 */
function isReachedByWebpack(directory: string, file: string): boolean {
  const relative = path.relative(directory, file)
  if (relative === '' || path.isAbsolute(relative)) return false
  return relative.split(path.sep).every((segment) => !segment.startsWith('.'))
}

/**
 * The folder of `node_modules/` that holds `directory`, or is it, and that webpack takes for a
 * package: `<name>/` or `@<scope>/<name>/`. Webpack starts at the first `node_modules/` of the path
 * and goes on to the one inside a package when there is one. A name that starts with a dot, or that
 * has an `@` further on, is no package's: webpack reads such a folder like any other, as it does a
 * store's `node_modules/.pnpm/`.
 */
function packageFolderOf(directory: string): string | undefined {
  const segments = directory.split(path.sep)
  let start = segments.indexOf(MODULES) + 1
  while (start > 0) {
    const end = start + (segments[start]?.startsWith('@') ? 2 : 1)
    const name = segments.slice(start, end)
    if (name.length < end - start || name.some((part) => !PACKAGE_NAME_PART.test(part))) break
    // What is in the `node_modules/` of a package, and in none of its packages, is the outer one's.
    if (segments[end] !== MODULES || end + 1 === segments.length) {
      return segments.slice(0, end).join(path.sep)
    }
    start = end + 1
  }
  return undefined
}

/**
 * Whether the `package.json` in `folder` gives a name.
 */
function hasPackageName(folder: string): boolean {
  try {
    const manifest = JSON.parse(readFileSync(path.join(folder, 'package.json'), 'utf8')) as {
      readonly name?: unknown
    }
    return Boolean(manifest.name)
  } catch {
    return false
  }
}

/**
 * Whether webpack takes a folder that holds `file` for a package and finds no name for it, so that
 * nothing tells it of an edit there. `named` keeps what was found, by folder.
 */
function isUnreadByWebpack(file: string, named: Map<string, boolean>): boolean {
  const folder = packageFolderOf(path.dirname(file))
  if (folder === undefined) return false
  const isNamed = named.get(folder) ?? hasPackageName(folder)
  named.set(folder, isNamed)
  return !isNamed
}

/**
 * Whether the plugin follows the link at `link` that leads to `target`. Webpack follows every link
 * it meets, except one held inside a folder it takes for a package. The plugin follows the links
 * whose real target lies below a `node_modules/` directory, such as a package pnpm installs under
 * `node_modules/.pnpm/` and links into `node_modules/`. A link to anywhere else, such as a workspace
 * package, is left alone: a file read there that no declared directory covers by its real path stays
 * named.
 */
function isFollowed(link: string, target: string): boolean {
  if (!target.split(path.sep).slice(0, -1).includes(MODULES)) return false
  return packageFolderOf(path.dirname(link)) === undefined
}

/**
 * The directories webpack's reading of `directory` reads: the directory itself and the real target
 * of each link the plugin follows that this reading meets, and so on through the links it meets
 * there. A target is read once, so links that lead back to each other end the search.
 */
function readingsOf(
  directory: string,
  followed: readonly (readonly [string, string])[],
): readonly string[] {
  const visited = new Set<string>()
  const pending = [directory]
  for (let reading = pending.pop(); reading !== undefined; reading = pending.pop()) {
    if (visited.has(reading)) continue
    visited.add(reading)
    for (const [link, target] of followed) {
      if (isReachedByWebpack(reading, link)) pending.push(target)
    }
  }
  return [...visited]
}

/**
 * Whether nothing is at `place` and something can be put there.
 */
function isFree(place: string): boolean {
  try {
    return lstatSync(place, { throwIfNoEntry: false }) === undefined
  } catch {
    // What would hold it is a file, or cannot be read.
    return false
  }
}

/**
 * The `.well-known` of each of the directories that pages are looked for in, outside
 * `node_modules/`, and that holds nothing of that name.
 */
function missingWellKnown(
  root: string,
  directories: readonly Pick<SelectedDirectory, 'glob' | 'path'>[],
): readonly Pick<SelectedDirectory, 'glob' | 'path'>[] {
  return directories
    .filter(
      ({ glob, path: directory }) =>
        glob === ENTRIES_GLOB && !path.relative(root, directory).split(path.sep).includes(MODULES),
    )
    .map(({ glob, path: directory }) => ({ glob, path: path.join(directory, WELL_KNOWN) }))
    .filter((directory) => isFree(directory.path))
}

/**
 * The messages for the files read and the directories selected from.
 */
export function dependencyMessages(input: {
  readonly directories: readonly Pick<SelectedDirectory, 'glob' | 'path'>[]
  readonly files: Iterable<string>
  /**
   * Whether the bundler is webpack, which takes a directory without its glob.
   */
  readonly isWebpack?: boolean
  /**
   * The folders reached through a symbolic link, by their path in the project, with the real path
   * of each. What is in one is declared by its real path only: on Linux, Turbopack tells only one
   * of two paths to a folder about an edit in it, and the page would keep the old code.
   */
  readonly linkedFolders?: ReadonlyMap<string, string>
  /**
   * The links the run met, each link's path with the real path it leads to.
   */
  readonly links?: Readonly<Record<string, string>>
  readonly parent: string | undefined
  /**
   * The root no declared path may leave.
   */
  readonly root: string
}): Message[] {
  const { root, parent, isWebpack = false, linkedFolders = new Map(), links = {} } = input
  const files = new Set(Array.from(input.files, (file) => realPlaceIn(linkedFolders, file)))
  // By its real path, a folder can be the same as one that is declared already.
  const byPlace = new Map(
    input.directories.map(({ glob, path: directory }) => {
      const place = realPlaceIn(linkedFolders, directory)
      return [`${place} ${glob}`, { path: place, glob }]
    }),
  )
  const directories = byPlace.values().toArray()
  const messages: Message[] = []
  // Only a directory that is declared can stand for a file: one outside the root gets no message.
  const declaredDirectories = directories.filter((directory) => isInside(root, directory.path))
  // What webpack reads through the declared directories does not depend on the file, so it is
  // worked out once.
  const followed = Object.entries(links).filter(([link, target]) => isFollowed(link, target))
  const readings = isWebpack
    ? declaredDirectories.flatMap((directory) => readingsOf(directory.path, followed))
    : []
  const named = new Map<string, boolean>()
  const isCovered = (file: string): boolean =>
    readings.some((reading) => isReachedByWebpack(reading, file)) && !isUnreadByWebpack(file, named)
  for (const file of files) {
    if (!isInside(root, file) || isCovered(file)) continue
    messages.push({ type: 'dependency', plugin: PLUGIN, file, parent })
  }
  const ahead = isWebpack ? [] : missingWellKnown(root, declaredDirectories)
  for (const directory of [...declaredDirectories, ...ahead]) {
    messages.push({
      type: 'dir-dependency',
      plugin: PLUGIN,
      dir: directory.path,
      glob: directory.glob,
      parent,
    })
  }
  return messages
}
