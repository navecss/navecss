/**
 * Projects with a symbolic link that leads back to a folder it is in, each beside a linked folder
 * that does not, and a runner that reads one in a process of its own: a search that follows such a
 * link never ends, so the process is killed after 30 seconds. Nothing here is built with Next.js,
 * whose own search of `app/` does not end on such a link. Not a test file and registers no tests.
 */
import { spawnSync } from 'node:child_process'
import path from 'node:path'

import type { FolderProject } from './linked-folders.ts'

import { linkedProject } from './linked-folders.ts'

/**
 * The files and links of a loop, and the entries the project has.
 */
interface LoopRow extends Pick<FolderProject, 'files' | 'links'> {
  readonly entries: readonly string[]
  readonly what: string
}

const FINE: Pick<FolderProject, 'files' | 'links'> = {
  files: { 'fine/page.tsx': 'export default 1\n' },
  links: { 'app/fine': 'fine' },
}

const LOOPS: Readonly<Record<string, LoopRow>> = {
  a: {
    what: 'a link to the folder that holds it',
    files: { 'app/note.txt': '' },
    links: { 'app/self': 'app' },
    entries: [],
  },
  b: {
    what: 'two links to the folder that holds them',
    files: { 'app/x/note.txt': '' },
    links: { 'app/x/self': 'app/x', 'app/x/other': 'app/x' },
    entries: [],
  },
  c: {
    what: 'a folder outside app/ that holds a link back to app/',
    files: { 'out/page.tsx': '' },
    links: { 'app/x': 'out', 'out/back': 'app' },
    entries: ['app/x/page.tsx'],
  },
  d: {
    what: 'two folders outside app/ that lead to each other',
    files: { 'one/page.tsx': '', 'two/page.tsx': '' },
    links: { 'app/one': 'one', 'one/two': 'two', 'two/one': 'one' },
    entries: ['app/one/page.tsx', 'app/one/two/page.tsx'],
  },
  e: {
    what: 'a loop in a private folder, and one in pages/',
    files: { 'app/_p/note.txt': '', 'pages/s/index.tsx': '' },
    links: { 'app/_p/back': 'app/_p', 'pages/s/back': 'pages/s' },
    entries: ['pages/s/index.tsx'],
  },
}

/**
 * The rows, by letter: each with the loop and the linked folder that does not loop.
 */
export const LOOP_ROWS: Readonly<Record<string, LoopRow>> = Object.fromEntries(
  Object.entries(LOOPS).map(([letter, row]) => [
    letter,
    {
      ...row,
      files: { ...FINE.files, ...row.files },
      links: { ...FINE.links, ...row.links },
      entries: [...row.entries, 'app/fine/page.tsx'].toSorted((a, b) => a.localeCompare(b)),
    },
  ]),
)

export const SOURCE_DIRECTORY = path.resolve(import.meta.dirname, '../../src')

const KILLED_AFTER_MS = 30_000

/**
 * What the process printed as JSON, or how it ended when it did not end by itself.
 */
function inChild(code: string, args: readonly string[], killedAfterMs: number): unknown {
  const child = spawnSync(process.execPath, ['--input-type=module', '-e', code, ...args], {
    encoding: 'utf8',
    killSignal: 'SIGKILL',
    timeout: killedAfterMs,
  })
  if (child.signal !== null) return `killed after ${killedAfterMs} ms`
  return child.status === 0 ? JSON.parse(child.stdout) : child.stderr
}

const WALK = `
const [source, dir] = process.argv.slice(1)
const { findEntries } = await import(source + '/entries.ts')
const files = findEntries(dir).files.map((file) => file.slice(dir.length + 1))
console.log(JSON.stringify(files.toSorted((a, b) => a.localeCompare(b))))`

const SEARCH = `
const [source, dir] = process.argv.slice(1)
const { hasAppRouterPage } = await import(source + '/app-router-pages.ts')
console.log(JSON.stringify(hasAppRouterPage(dir)))`

/**
 * The entries the code in `source` finds in the row's project.
 */
export function walkedEntries(
  row: LoopRow,
  source = SOURCE_DIRECTORY,
  killedAfterMs = KILLED_AFTER_MS,
): unknown {
  return inChild(WALK, [source, linkedProject(row).dir], killedAfterMs)
}

/**
 * Whether the code in `source` finds an App Router page in the row's project.
 */
export function foundPage(
  row: LoopRow,
  source = SOURCE_DIRECTORY,
  killedAfterMs = KILLED_AFTER_MS,
): unknown {
  return inChild(SEARCH, [source, linkedProject(row).dir], killedAfterMs)
}
