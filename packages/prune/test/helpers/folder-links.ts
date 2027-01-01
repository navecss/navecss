/**
 * Makes symbolic links to folders for a test, and checks that each leads where it is said to. Not a
 * test file and registers no tests.
 */
import { lstatSync, mkdirSync, realpathSync, rmSync, statSync, symlinkSync } from 'node:fs'
import path from 'node:path'

/**
 * Makes the link at `place`, both paths relative to `dir`, and checks it. An empty target leads
 * nowhere, as does one where there is no folder, and a test with such a link tests nothing: both
 * throw.
 */
export function linkToFolder(dir: string, place: string, target: string): void {
  if (target === '') throw new Error(`the link ${place} has an empty target`)
  const link = path.join(dir, place)
  const folder = path.join(dir, target)
  if (statSync(folder, { throwIfNoEntry: false })?.isDirectory() !== true) {
    throw new Error(`the link ${place} leads to no folder: ${target}`)
  }
  mkdirSync(path.dirname(link), { recursive: true })
  rmSync(link, { force: true })
  // A link to the folder that holds it is `.`: an empty text leads nowhere.
  symlinkSync(path.relative(path.dirname(link), folder) || '.', link, 'dir')
  checkLink(dir, place, target)
}

/**
 * Throws unless `place` is a link that leads to the folder `target`.
 */
export function checkLink(dir: string, place: string, target: string): void {
  const link = path.join(dir, place)
  const isRight =
    lstatSync(link).isSymbolicLink() &&
    statSync(link).isDirectory() &&
    realpathSync(link) === realpathSync(path.join(dir, target))
  if (!isRight) throw new Error(`${place} is not a link to the folder ${target}`)
}

/**
 * Makes each link of `links` in `dir`, by the folder it leads to.
 */
export function linkFolders(dir: string, links: Readonly<Record<string, string>>): void {
  for (const [place, target] of Object.entries(links)) linkToFolder(dir, place, target)
}
