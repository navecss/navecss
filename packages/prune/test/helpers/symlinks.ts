/**
 * Puts symbolic links in a scratch app. Not a test file and registers no tests.
 */
import { mkdirSync, rmSync, symlinkSync } from 'node:fs'
import path from 'node:path'

/**
 * Puts a link at `place` that leads to `target`, both relative to `dir`, in place of what is there.
 */
export function link(dir: string, place: string, target: string): void {
  const file = path.join(dir, place)
  mkdirSync(path.dirname(file), { recursive: true })
  rmSync(file, { force: true })
  // A link to the folder that holds it is `.`: an empty text leads nowhere.
  symlinkSync(path.relative(path.dirname(file), path.join(dir, target)) || '.', file)
}

/**
 * Puts each link of `links` in `dir`: what it leads to, by where it is.
 */
export function linkAll(dir: string, links: Readonly<Record<string, string>>): void {
  for (const [place, target] of Object.entries(links)) link(dir, place, target)
}

/**
 * The files of an app by where each is: its text, or what it leads to when it is a symbolic link.
 */
export type AppFiles = Readonly<Record<string, string | { readonly linkTo: string }>>

/**
 * Writes the files of an app, those that are links as links.
 */
export function writeWithLinks(
  app: { readonly dir: string; readonly write: (files: Record<string, string>) => void },
  files: AppFiles,
): void {
  for (const [place, file] of Object.entries(files)) {
    if (typeof file === 'string') app.write({ [place]: file })
    else link(app.dir, place, file.linkTo)
  }
}
