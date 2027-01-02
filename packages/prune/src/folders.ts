/**
 * The folders the entries are looked for in, read through symbolic links: what a folder holds, with
 * the path of each file and folder in the project and its real path.
 */
import { readdirSync, realpathSync, statSync } from 'node:fs'
import path from 'node:path'

/**
 * A file or a folder: its path in the project and its real path, and whether a symbolic link inside
 * the project leads there, its own or that of a folder it is in.
 */
export interface Place {
  readonly isLinked: boolean
  readonly path: string
  readonly real: string
}

/**
 * A folder being read, with the real paths of the folders it was reached through, itself included.
 */
export interface Folder extends Place {
  readonly above: readonly string[]
}

/**
 * What a folder holds.
 */
export interface Found extends Place {
  readonly isDirectory: boolean
  /**
   * Whether this entry is itself a symbolic link, one that leads nowhere included.
   */
  readonly isSymlink: boolean
  readonly name: string
}

/**
 * The real path of `place`, or `undefined` when nothing is there or a link in it leads nowhere.
 */
export function realPathOf(place: string): string | undefined {
  try {
    return realpathSync(place)
  } catch {
    return undefined
  }
}

/**
 * The folder at `place` in the project. It is linked only when a link inside the project leads
 * there, not when the project itself is reached through one.
 */
export function folderAt(dir: string, place: string): Folder {
  const real = realPathOf(place) ?? place
  const inProject = path.join(realPathOf(dir) ?? dir, path.relative(dir, place))
  return { path: place, real, isLinked: real !== place && real !== inProject, above: [real] }
}

/**
 * A symbolic link in a folder, as what it leads to, as Next.js reads it. One that leads nowhere
 * stays a file that nothing can read.
 */
function followed(link: Found): Found {
  const real = realPathOf(link.path)
  if (real === undefined) return link
  return { ...link, real, isLinked: true, isDirectory: statSync(real).isDirectory() }
}

/**
 * What `folder` holds, or nothing when it cannot be read.
 */
export function listing(folder: Folder): Found[] {
  let entries
  try {
    entries = readdirSync(folder.path, { withFileTypes: true })
  } catch {
    return []
  }
  return entries.map((entry) => {
    const found = {
      name: entry.name,
      path: path.join(folder.path, entry.name),
      real: path.join(folder.real, entry.name),
      isLinked: folder.isLinked,
      isDirectory: entry.isDirectory(),
      isSymlink: entry.isSymbolicLink(),
    }
    return entry.isSymbolicLink() ? followed(found) : found
  })
}

/**
 * The real path of each place that is linked, by its path in the project.
 */
export function linksOf(places: readonly Place[]): Map<string, string> {
  return new Map(places.filter(({ isLinked }) => isLinked).map((place) => [place.path, place.real]))
}

/**
 * The real path of `place` when it is in one of `folders`, the folders reached through a link, and
 * `place` itself otherwise.
 */
export function realPlaceIn(folders: ReadonlyMap<string, string>, place: string): string {
  if (folders.size === 0) return place
  for (let folder = place; path.dirname(folder) !== folder; folder = path.dirname(folder)) {
    const real = folders.get(folder)
    if (real !== undefined) return path.join(real, path.relative(folder, place))
  }
  return place
}
