/**
 * Projects with linked folders, and what the plugin declares of their code to each bundler. Not a
 * test file and registers no tests.
 */
import type { Message } from 'postcss'

import path from 'node:path'
import postcss from 'postcss'

import type { Project } from './project.ts'

import { encodeHandoff, HANDOFF_VARIABLE } from '../../src/handoff.ts'
import { prunePlugin } from '../../src/postcss.ts'
import { rendering } from './linked-entries.ts'
import { linkedProject } from './linked-folders.ts'
import { ATOMIC_SHEET } from './plugin-run.ts'

const OWN_FOLDERS = /^(?:app|pages|shared|views)\b/u

/**
 * The folders of code of `LINKED_SRC` and `NESTED_LINKS`, links and targets.
 */
export const OTHER_FOLDERS = /^(?:app|real|sa|sb|src)\b/u

const LINKS = { 'app/shop': 'shared/shop', 'app/again': 'app/real', 'pages/view': 'views/one' }

/**
 * The folders are inside the project. One of them has a page in a folder of its own, and a page
 * that imports a module beside it. `app/again` leads to another folder of `app/`, so by its real
 * path that folder is found twice.
 */
export function declaredProject(): Project {
  return linkedProject({
    files: {
      'app/layout.jsx': rendering('flex'),
      'app/real/page.jsx': rendering('block'),
      'shared/shop/page.jsx': rendering('grid', "import './part'"),
      'shared/shop/part.jsx': rendering('gap'),
      'shared/shop/in/page.jsx': rendering('hidden'),
      'views/one/index.jsx': rendering('relative'),
    },
    links: LINKS,
  })
}

/**
 * A project whose `src/` is a link to a folder that holds a root file and a page.
 */
export const LINKED_SRC = {
  files: {
    'real/src/app/page.js': rendering('grid'),
    'real/src/proxy.js': 'export function proxy() {}\n',
  },
  links: { src: 'real/src' },
}

/**
 * A project with a linked folder inside a linked folder, a page in each.
 */
export const NESTED_LINKS = {
  files: {
    'sa/a/page.jsx': rendering('grid'),
    'sb/b/page.jsx': rendering('hidden'),
  },
  links: { 'app/a': 'sa/a', 'sa/a/b': 'sb/b' },
}

/**
 * The project's files of code, by their real paths.
 */
export const CODE: readonly string[] = [
  'app/layout.jsx',
  'app/real/page.jsx',
  'shared/shop/in/page.jsx',
  'shared/shop/page.jsx',
  'shared/shop/part.jsx',
  'views/one/index.jsx',
]

/**
 * What is declared of its folders: each one searched for entries, and, with `*`, each one an import
 * was looked for in.
 */
export const FOLDERS: readonly string[] = [
  'app **/*',
  'app/real **/*',
  'pages **/*',
  'shared/shop *',
  'shared/shop **/*',
  'shared/shop/in **/*',
  'views/one **/*',
]

/**
 * What a run declared of the project's own code, project-relative: each file, and each directory
 * with the pattern of names watched in it, one line for each message.
 */
export interface Declared {
  readonly directories: readonly string[]
  readonly files: readonly string[]
}

/**
 * What was declared by a path through one of `links`, those of `declaredProject()` when not given.
 */
export function throughLinks(
  { directories, files }: Declared,
  links: readonly string[] = Object.keys(LINKS),
): string[] {
  return [...directories, ...files].filter((line) =>
    links.some((link) => line.startsWith(`${link}/`) || line.startsWith(`${link} `)),
  )
}

/**
 * Runs the plugin over core's `atomic.css` as the bundler leaves it and returns what it declared.
 */
export async function declaredBy(
  project: Project,
  bundler: 'turbopack' | 'webpack',
  create: typeof prunePlugin = prunePlugin,
  own: RegExp = OWN_FOLDERS,
): Promise<Declared> {
  const { dir } = project
  const previous = process.env[HANDOFF_VARIABLE]
  process.env[HANDOFF_VARIABLE] = encodeHandoff({
    dir,
    distDir: '.next',
    options: {},
    root: dir,
    ...(bundler === 'webpack' && { isBundlerDir: true }),
  })
  try {
    const from = path.join(dir, ATOMIC_SHEET.file)
    const { messages } = await postcss([create()]).process(ATOMIC_SHEET.css, { from })
    return ownCode(dir, messages, own)
  } finally {
    if (previous === undefined) delete process.env[HANDOFF_VARIABLE]
    else process.env[HANDOFF_VARIABLE] = previous
  }
}

/**
 * The messages about the paths under the folders `own` matches, in order.
 */
function ownCode(dir: string, messages: readonly Message[], own: RegExp): Declared {
  const linesOf = (type: string, line: (message: Message) => string): string[] =>
    messages
      .filter((message) => message.type === type)
      .map((message) => path.relative(dir, line(message)))
      .filter((line) => own.test(line))
      .toSorted((a, b) => a.localeCompare(b))
  return {
    directories: linesOf('dir-dependency', ({ dir: place, glob }) => `${place} ${glob}`),
    files: linesOf('dependency', ({ file }) => String(file)),
  }
}
