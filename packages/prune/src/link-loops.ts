/**
 * Symbolic links that lead back to a folder they are in. Such a link holds no file that folder does
 * not, but neither bundler comes to the end of a directory it is given with one below it. Turbopack
 * stops the build at a link to a folder above it, and never ends where two links lead to each
 * other's folders. Webpack follows the links until an array is full, so the build can hang, crash,
 * or exit 0 with nothing built. `messages.ts` and `stale-stylesheet-plugin.ts` ask here before a
 * bundler reads a directory.
 */
import { readlinkSync, statSync } from 'node:fs'
import path from 'node:path'

import type { Found } from './folders.ts'

import { listing, realPathOf } from './folders.ts'
import { MODULES, packageFolderOf } from './package-folders.ts'
import { isInside } from './source-files.ts'

/**
 * A folder a bundler meets: the path it reads the folder at, and the folder's real path.
 */
interface Met {
  readonly readAt: string
  readonly real: string
}

/**
 * Where the link `link`, in the folder met at `from`, leads the bundler, or `undefined` where it
 * leads to no folder.
 */
type Follow = (from: Met, link: Found) => Met | undefined

/**
 * Turbopack reads a link's folder by its real path.
 */
const toRealFolder: Follow = (_from, { isDirectory, real }) =>
  isDirectory ? { readAt: real, real } : undefined

/**
 * Webpack takes one step of a link, the link's text read from the path of the folder that holds it,
 * and reads on at that path, which can be a link itself. The text can lead elsewhere from there than
 * from the folder's real path.
 */
const toWrittenPath: Follow = ({ readAt }, link) => {
  try {
    const next = path.resolve(readAt, readlinkSync(link.path))
    const real = realPathOf(next)
    return real !== undefined && statSync(real).isDirectory() ? { readAt: next, real } : undefined
  } catch {
    // The link was removed while the folder was being read.
    return
  }
}

interface Folders {
  readonly inside: readonly Met[]
  readonly linked: readonly Met[]
}

/**
 * What the folder at `real` holds.
 */
const entriesOf = (real: string): Found[] =>
  listing({ path: real, real, isLinked: false, above: [] })

/**
 * The folders a bundler meets in the one it met: those in it, and those its links lead to. Both
 * bundlers skip a name that starts with a dot.
 */
function foldersIn(from: Met, entries: readonly Found[], follow: Follow): Folders {
  const seen = entries.filter(({ name }) => !name.startsWith('.'))
  return {
    inside: seen
      .filter(({ isDirectory, isSymlink }) => isDirectory && !isSymlink)
      .map(({ name, real }) => ({ readAt: path.join(from.readAt, name), real })),
    linked: seen
      .filter(({ isSymlink }) => isSymlink)
      .map((link) => follow(from, link))
      .filter((met) => met !== undefined),
  }
}

/**
 * Whether one of the links in the folder at `real` leads to a folder it is in, itself included.
 */
function isLeadingBack(real: string, { linked }: Folders): boolean {
  return linked.some((target) => isInside(target.real, real))
}

/**
 * Whether `directory` itself holds a link to a folder it is in, itself included.
 */
export function hasLinkBack(directory: string): boolean {
  const real = realPathOf(directory)
  if (real === undefined) return false
  return isLeadingBack(real, foldersIn({ readAt: real, real }, entriesOf(real), toRealFolder))
}

/**
 * Folders of packages kept below a dot folder of `node_modules/`, such as `.pnpm/`, that hold no
 * link at any depth. They are most of what webpack reads, and an install puts another version at
 * another path, so each is read once in the life of the process.
 */
const linkless = new Set<string>()

/**
 * Whether the folder at `real` is in a package kept below a dot folder of `node_modules/`.
 */
function isKeptInStore(real: string): boolean {
  const segments = real.split(path.sep)
  const modules = segments.indexOf(MODULES)
  return modules !== -1 && segments[modules + 1]?.startsWith('.') === true
}

/**
 * Remembers the folder at `real`, whose folders are `inside`, when it is in a package kept in a
 * store and holds no link at any depth.
 */
function remember(real: string, entries: readonly Found[], inside: readonly Met[]): void {
  const isLinkless = entries.every(({ isSymlink }) => !isSymlink)
  if (isLinkless && isKeptInStore(real) && inside.every((folder) => linkless.has(folder.real))) {
    linkless.add(real)
  }
}

/**
 * How a bundler reads a directory at every depth: the folders it does not read, how it follows a
 * link, and whether it stops at a link to a folder above. Turbopack does, even at one that it would
 * not come back from, since the way down again is through a name that starts with a dot.
 */
interface Reader {
  readonly follow: Follow
  readonly isSkipped: (folder: string) => boolean
  readonly isStoppedByLinkBack: boolean
}

export const TURBOPACK: Reader = {
  follow: toRealFolder,
  isSkipped: () => false,
  isStoppedByLinkBack: true,
}

/**
 * Webpack takes a package by its name and version, and reads nothing in it when it gets there by the
 * package's own path: it goes by the path it reads a folder at.
 */
export const WEBPACK: Reader = {
  follow: toWrittenPath,
  isSkipped: (folder) => packageFolderOf(folder) !== undefined,
  isStoppedByLinkBack: false,
}

/**
 * A search for the directories whose reading, at every depth, the bundler would not finish. It reads
 * each folder once at most, however many directories it is asked about. What was found is kept by
 * the path a folder is read at, which decides what is skipped in it. A folder being read is known by
 * its real path, so that a loop is seen by whichever path it comes back.
 */
export function unfinishedReadings(reader: Reader): (directory: string) => boolean {
  const known = new Map<string, boolean>()
  const reading = new Set<string>()
  const listed = new Map<string, Found[]>()
  const isUnfinished = ({ readAt, real }: Met): boolean => {
    if (reader.isSkipped(readAt) || linkless.has(real)) return false
    // A folder met again while it is being read is one that a link leads back to.
    if (reading.has(real)) return true
    const found = known.get(readAt)
    if (found !== undefined) return found
    reading.add(real)
    const entries = listed.get(real) ?? entriesOf(real)
    listed.set(real, entries)
    const folders = foldersIn({ readAt, real }, entries, reader.follow)
    const { inside, linked } = folders
    const isStopped =
      (reader.isStoppedByLinkBack && isLeadingBack(real, folders)) ||
      [...inside, ...linked].some((folder) => isUnfinished(folder))
    reading.delete(real)
    known.set(readAt, isStopped)
    remember(real, entries, inside)
    return isStopped
  }
  return (directory) =>
    isUnfinished({ readAt: directory, real: realPathOf(directory) ?? directory })
}
