/**
 * A project with a linked folder in `app/` and one in `pages/`, and what the plugin declares of its
 * code to each bundler. Not a test file and registers no tests.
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
 * What was declared by a path through one of the project's links.
 */
export function throughLinks({ directories, files }: Declared): string[] {
  return [...directories, ...files].filter((line) =>
    Object.keys(LINKS).some((link) => line.startsWith(`${link}/`) || line.startsWith(`${link} `)),
  )
}

/**
 * Runs the plugin over core's `atomic.css` as the bundler leaves it and returns what it declared.
 */
export async function declaredBy(
  project: Project,
  bundler: 'turbopack' | 'webpack',
  create: typeof prunePlugin = prunePlugin,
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
    return ownCode(dir, messages)
  } finally {
    if (previous === undefined) delete process.env[HANDOFF_VARIABLE]
    else process.env[HANDOFF_VARIABLE] = previous
  }
}

/**
 * The messages about the project's folders of code, in order.
 */
function ownCode(dir: string, messages: readonly Message[]): Declared {
  const linesOf = (type: string, line: (message: Message) => string): string[] =>
    messages
      .filter((message) => message.type === type)
      .map((message) => path.relative(dir, line(message)))
      .filter((line) => /^(?:app|pages|shared|views)\b/u.test(line))
      .toSorted((a, b) => a.localeCompare(b))
  return {
    directories: linesOf('dir-dependency', ({ dir: place, glob }) => `${place} ${glob}`),
    files: linesOf('dependency', ({ file }) => String(file)),
  }
}
