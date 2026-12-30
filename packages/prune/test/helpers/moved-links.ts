/**
 * What the tests do with the apps of `moved-links-rows.ts`: write one, give its files the dates that
 * hide a move from webpack, move a link, and read what a page and the stylesheets then hold. Not a
 * test file and registers no tests.
 */
import { lutimesSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { gunzipSync } from 'node:zlib'

import type { MovedLink } from './moved-links-rows.ts'
import type { NextApp } from './next-app.ts'

import { MOVED_LINKS } from './moved-links-rows.ts'
import { link } from './symlinks.ts'

/**
 * A day ago, on the second: the one date of every file of an app.
 */
const DAY = 86_400_000
const DATE = new Date(Math.floor((Date.now() - DAY) / 1000) * 1000)

/**
 * Dates what is at `at`, and all it holds when it is a folder. A link is dated itself, and what it
 * leads to is left alone, as is what Next.js wrote.
 */
function dateAll(at: string, date: Date): void {
  const entries = readdirSync(at, { withFileTypes: true })
  for (const entry of entries) {
    const file = path.join(at, entry.name)
    if (entry.name === '.next') continue
    if (entry.isDirectory()) dateAll(file, date)
    lutimesSync(file, date, date)
  }
}

/**
 * Gives every file of the app one modification date, a day old, as a `git clone` gives many files
 * one. Webpack takes a file with the date it knows for the same file.
 */
export function dateFiles(app: NextApp): void {
  dateAll(app.dir, DATE)
}

/**
 * Dates files of the app as `dateFiles` does, or `days` before that.
 */
export function dateTargets(app: NextApp, targets: readonly string[], days = 0): void {
  const date = new Date(DATE.getTime() - days * DAY)
  for (const target of targets) lutimesSync(path.join(app.dir, target), date, date)
}

/**
 * Writes the rows' files, with each link leading to its first target, and dates everything. The
 * first page of row `j` is dated a day earlier: that row's two pages differ in their dates alone.
 */
export function writeMovedLinks(app: NextApp, rows: readonly MovedLink[]): void {
  for (const { files, place, targets } of rows) {
    app.write(files)
    link(app.dir, place, targets[0])
  }
  dateFiles(app)
  if (rows.includes(MOVED_LINKS.j)) dateTargets(app, [MOVED_LINKS.j.targets[0]], 1)
}

/**
 * Points the row's link at its second target, or back at its first one.
 */
export function moveLink(app: NextApp, { place, targets }: MovedLink, to: 'one' | 'two'): void {
  link(app.dir, place, targets[to === 'one' ? 0 : 1])
}

/**
 * The class an atom has: its name in kebab case.
 */
const classOf = (atom: string): string =>
  `nave-${atom.replaceAll(/[A-Z]/gu, (letter) => `-${letter.toLowerCase()}`)}`

/**
 * Which of the row's two atoms a page's HTML has the class of, and which its CSS has a rule for.
 */
export function shownBy(
  { atoms }: MovedLink,
  html: string,
  css: string,
): { readonly css: string[]; readonly page: string[] } {
  const hasRule = (atom: string): boolean =>
    new RegExp(String.raw`\.${classOf(atom)}(?![\w-])`, 'u').test(css)
  return {
    page: atoms.filter((atom) => html.includes(`class="${classOf(atom)}"`)),
    css: atoms.filter((atom) => hasRule(atom)),
  }
}

/**
 * Whether the cache webpack saved in `directory`, below `.next`, holds `text`.
 */
export function isInSavedCache(app: NextApp, directory: string, text: string): boolean {
  const saved = path.join(app.dir, '.next', directory)
  return readdirSync(saved)
    .filter((name) => /^\d+\.pack(?:\.gz)?$/u.test(name))
    .some((name) => {
      const pack = readFileSync(path.join(saved, name))
      return (name.endsWith('.gz') ? gunzipSync(pack) : pack).includes(text)
    })
}
