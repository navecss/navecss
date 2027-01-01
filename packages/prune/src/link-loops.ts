/**
 * Symbolic links that lead back to a folder they are in. Such a link holds no file that folder does
 * not, but neither bundler comes to the end of a directory it is given with one below it. Turbopack
 * stops the build at a link to a folder above it, and never ends where two links lead to each
 * other's folders. Webpack follows the links until an array is full, so the build can hang, crash,
 * or exit 0 with nothing built. `messages.ts` and `stale-stylesheet-plugin.ts` ask here before a
 * bundler reads a directory.
 */
import path from 'node:path'

import { listing, realPathOf } from './folders.ts'
import { MODULES, packageFolderOf } from './package-folders.ts'
import { isInside } from './source-files.ts'

interface Folders {
  readonly inside: readonly string[]
  readonly linked: readonly string[]
}

/**
 * The folders a bundler meets in the one at `real`, by their real paths: those in it, and those its
 * links lead to. Both bundlers skip a name that starts with a dot.
 */
function foldersIn(real: string): Folders {
  const folders = listing({ path: real, real, isLinked: false, above: [] }).filter(
    ({ isDirectory, name }) => isDirectory && !name.startsWith('.'),
  )
  return {
    inside: folders.filter(({ isLinked }) => !isLinked).map((folder) => folder.real),
    linked: folders.filter(({ isLinked }) => isLinked).map((folder) => folder.real),
  }
}

/**
 * Whether one of the links in the folder at `real` leads to a folder it is in, itself included.
 */
function isLeadingBack(real: string, { linked }: Folders): boolean {
  return linked.some((target) => isInside(target, real))
}

/**
 * Whether `directory` itself holds a link to a folder it is in, itself included.
 */
export function hasLinkBack(directory: string): boolean {
  const real = realPathOf(directory)
  return real !== undefined && isLeadingBack(real, foldersIn(real))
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
 * How a bundler reads a directory at every depth: the folders it does not read, and whether it
 * stops at a link to a folder above. Turbopack does, even at one that it would not come back from,
 * since the way down again is through a name that starts with a dot.
 */
interface Reader {
  readonly isSkipped: (folder: string) => boolean
  readonly isStoppedByLinkBack: boolean
}

export const TURBOPACK: Reader = { isSkipped: () => false, isStoppedByLinkBack: true }

/**
 * Webpack takes a package by its name and version, and reads nothing in it.
 */
export const WEBPACK: Reader = {
  isSkipped: (folder) => packageFolderOf(folder) !== undefined,
  isStoppedByLinkBack: false,
}

/**
 * A search for the directories whose reading, at every depth, the bundler would not finish. It reads
 * each folder once at most, however many directories it is asked about.
 */
export function unfinishedReadings(reader: Reader): (directory: string) => boolean {
  const known = new Map<string, boolean>()
  const isUnfinished = (real: string): boolean => {
    if (reader.isSkipped(real) || linkless.has(real)) return false
    const found = known.get(real)
    if (found !== undefined) return found
    // A folder met again while it is being read is one that a link leads back to.
    known.set(real, true)
    const folders = foldersIn(real)
    const { inside, linked } = folders
    const isStopped =
      (reader.isStoppedByLinkBack && isLeadingBack(real, folders)) ||
      [...inside, ...linked].some((folder) => isUnfinished(folder))
    known.set(real, isStopped)
    if (linked.length === 0 && isKeptInStore(real) && inside.every((at) => linkless.has(at))) {
      linkless.add(real)
    }
    return isStopped
  }
  return (directory) => isUnfinished(realPathOf(directory) ?? directory)
}
