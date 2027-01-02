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
 * 'length')". Turbopack reads the glob and is given every file, and every directory it can list.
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
 * `webpack-snapshot.ts` has that stylesheet built again each time. It does the same for a directory
 * with links that lead back to a folder they are in, which webpack would not finish reading.
 *
 * Turbopack resolves every link in a directory it lists, and stops the build at one that leads to a
 * folder it is in. So a directory that holds such a link is not declared: each file that a
 * declaration of it would have waited for is named instead, there or not. One with such a link
 * further down is declared without its depth.
 */
import type { Message } from 'postcss'

import { lstatSync, statSync } from 'node:fs'
import path from 'node:path'

import type { SelectedDirectory } from './entries.ts'

import { ENTRIES_GLOB } from './entries.ts'
import { folderAt, realPlaceIn } from './folders.ts'
import { hasLinkBack, TURBOPACK, unfinishedReadings } from './link-loops.ts'
import { isUnreadByWebpack, MODULES, packageFolderOf } from './package-folders.ts'
import { isInside } from './source-files.ts'

const PLUGIN = 'postcss-nave-prune'

const WELL_KNOWN = '.well-known'

/**
 * A directory to declare.
 */
type Declared = Pick<SelectedDirectory, 'candidates' | 'glob' | 'path'>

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
 * What a bundler is given: the directories, and the files by name.
 */
interface Given {
  readonly directories: readonly Declared[]
  readonly files: readonly string[]
}

/**
 * What webpack is given: every directory, and the files it does not read through one of them, or
 * reads without taking an edit there for a change.
 */
function givenToWebpack(
  directories: readonly Declared[],
  files: ReadonlySet<string>,
  links: Readonly<Record<string, string>>,
): Given {
  // What webpack reads through the directories does not depend on the file, so it is worked out once.
  const followed = Object.entries(links).filter(([link, target]) => isFollowed(link, target))
  const readings = directories.flatMap((directory) => readingsOf(directory.path, followed))
  const named = new Map<string, boolean>()
  const isCovered = (file: string): boolean =>
    readings.some((reading) => isReachedByWebpack(reading, file)) && !isUnreadByWebpack(file, named)
  return { directories, files: [...files].filter((file) => !isCovered(file)) }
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
function missingWellKnown(root: string, directories: readonly Declared[]): readonly Declared[] {
  return directories
    .filter(
      ({ glob, path: directory }) =>
        glob === ENTRIES_GLOB && !path.relative(root, directory).split(path.sep).includes(MODULES),
    )
    .map(({ glob, path: directory }) => ({ glob, path: path.join(directory, WELL_KNOWN) }))
    .filter((directory) => isFree(directory.path))
}

/**
 * Whether Turbopack can be given `file` by name, there or not: it stops the build where a folder, or
 * a link to one, has that name.
 */
function canBeNamed(file: string): boolean {
  try {
    return statSync(file, { throwIfNoEntry: false })?.isDirectory() !== true
  } catch {
    return false
  }
}

/**
 * The candidates of a directory that is not declared itself, by the real path of the directory where
 * a link in the root leads to it: on Linux, a second path to a folder can take the events of the
 * first.
 */
function namedCandidates(root: string, { candidates = [], path: directory }: Declared): string[] {
  const { isLinked, real } = folderAt(root, directory)
  return candidates
    .map((name) => path.join(isLinked ? real : directory, name))
    .filter((file) => canBeNamed(file))
}

/**
 * What Turbopack is given: every file, the directories it can list, without their depth where it
 * would not finish reading them, each `.well-known` that is not there, and the candidates of the
 * directories it cannot list. Each folder searched for entries is declared on its own, so what is
 * given without its depth loses only the folders no entry is looked for in.
 */
function givenToTurbopack(
  directories: readonly Declared[],
  files: ReadonlySet<string>,
  root: string,
): Given {
  const isUnfinished = unfinishedReadings(TURBOPACK)
  const unlisted = new Set(directories.filter((directory) => hasLinkBack(directory.path)))
  // A directory that loses its depth can be one that is declared without it already.
  const alone = new Set(directories.filter(({ glob }) => glob === '*').map(({ path: p }) => p))
  return {
    files: [
      ...files.union(
        new Set([...unlisted].flatMap((directory) => namedCandidates(root, directory))),
      ),
    ],
    directories: [
      ...directories
        .filter((directory) => !unlisted.has(directory))
        .flatMap(({ glob, path: directory }) => {
          if (glob !== ENTRIES_GLOB || !isUnfinished(directory)) {
            return [{ path: directory, glob }]
          }
          return alone.has(directory) ? [] : [{ path: directory, glob: '*' }]
        }),
      ...missingWellKnown(root, directories),
    ],
  }
}

/**
 * The directories to declare, each by its real path when it is reached through one of
 * `linkedFolders`. By that path, one can be the same as another: both are then one, with the
 * candidates of both.
 */
function byRealPlace(
  linkedFolders: ReadonlyMap<string, string>,
  directories: readonly Declared[],
): Declared[] {
  const byPlace = new Map<string, Declared>()
  for (const { candidates = [], glob, path: directory } of directories) {
    const place = realPlaceIn(linkedFolders, directory)
    const key = `${place} ${glob}`
    const known = byPlace.get(key)?.candidates ?? []
    byPlace.set(key, { path: place, glob, candidates: [...known, ...candidates] })
  }
  return byPlace.values().toArray()
}

/**
 * The messages for the files read and the directories selected from.
 */
export function dependencyMessages(input: {
  readonly directories: readonly Declared[]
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
  const messages: Message[] = []
  // Only a directory that is declared can stand for a file: one outside the root gets no message.
  const declaredDirectories = byRealPlace(linkedFolders, input.directories).filter((directory) =>
    isInside(root, directory.path),
  )
  const given = isWebpack
    ? givenToWebpack(declaredDirectories, files, links)
    : givenToTurbopack(declaredDirectories, files, root)
  for (const file of given.files) {
    if (isInside(root, file)) messages.push({ type: 'dependency', plugin: PLUGIN, file, parent })
  }
  for (const directory of given.directories) {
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
