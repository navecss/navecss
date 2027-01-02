/**
 * What the plugin declares for a project whose links loop, and what it records: the project is laid
 * out on disk and read in a process of its own, ended after 30 seconds, since a search that follows
 * such a link never ends. Not a test file and registers no tests.
 */
import { spawnSync } from 'node:child_process'
import path from 'node:path'

import type { LoopingProject } from './looping-links.ts'
import type { Project } from './project.ts'

import { encodeHandoff, HANDOFF_VARIABLE } from '../../src/handoff.ts'
import { linkFolders, linkToFolder } from './folder-links.ts'
import { rendering } from './linked-entries.ts'
import { SOURCE_DIRECTORY } from './linked-folders-loops.ts'
import { makeProject } from './plugin-fixtures.ts'
import { CORE_ROOT } from './project.ts'

export type Bundler = 'turbopack' | 'webpack'

const PACKAGE_DIRECTORY = path.resolve(import.meta.dirname, '../..')

/**
 * Where the projects are below the scratch directory, as an app of a monorepo is below its root. The
 * first folder is named like the one the real builds make.
 */
const PLACE = '.top/apps/web'
const ROOT = '../..'

const KILLED_AFTER_MS = 30_000

/**
 * Lays the project out on disk.
 */
export function loopingProject(row: LoopingProject): Project {
  const project = makeProject(
    {
      'app/layout.jsx': 'export default (props) => props.children\n',
      'app/page.jsx': rendering('flex'),
      ...row.files,
    },
    PLACE,
  )
  const { installedIn = [] } = row
  for (const folder of installedIn) {
    const core = path.relative(project.dir, CORE_ROOT)
    linkToFolder(project.dir, `${folder}/node_modules/@navecss/core`, core)
  }
  linkFolders(project.dir, row.links)
  return project
}

const RUN = `
const [source, from] = process.argv.slice(1)
const { readFileSync } = await import('node:fs')
const { default: postcss } = await import('postcss')
const { prunePlugin } = await import(source + '/postcss.ts')
const { messages } = await postcss([prunePlugin()]).process(readFileSync(from, 'utf8'), { from })
process.stdout.write(JSON.stringify(messages))`

interface DeclaredPath {
  readonly dir?: string
  readonly file?: string
  readonly glob?: string
  readonly type: string
}

/**
 * What a run declared, by paths relative to the project: a file as its path, and a directory as its
 * path and the pattern of names watched in it.
 */
export interface LoopDeclared {
  readonly directories: readonly string[]
  readonly files: readonly string[]
}

export interface RunChoice {
  readonly bundler: Bundler
  readonly pageExtensions?: readonly string[]
  /**
   * The root no declared path may leave, relative to the project.
   */
  readonly root?: string
  /**
   * The directory of the source that is run: this package's `src/`, or a copy of it.
   */
  readonly source?: string
}

/**
 * Runs the plugin over core's `atomic.css` in the project, as the bundler leaves it, and returns the
 * messages in the order the bundler gets them.
 */
export function messagesOf(project: Project, choice: RunChoice): readonly DeclaredPath[] {
  const { bundler, pageExtensions, root = ROOT, source = SOURCE_DIRECTORY } = choice
  const handoff = encodeHandoff({
    dir: project.dir,
    distDir: '.next',
    options: {},
    root: path.join(project.dir, root),
    ...(pageExtensions !== undefined && { pageExtensions }),
    ...(bundler === 'webpack' && { isBundlerDir: true }),
  })
  const from = path.join(project.dir, 'node_modules/@navecss/core/dist/atomic.css')
  const child = spawnSync(process.execPath, ['--input-type=module', '-e', RUN, source, from], {
    cwd: PACKAGE_DIRECTORY,
    encoding: 'utf8',
    env: { ...process.env, [HANDOFF_VARIABLE]: handoff },
    killSignal: 'SIGKILL',
    timeout: KILLED_AFTER_MS,
  })
  if (child.signal !== null) throw new Error(`killed after ${KILLED_AFTER_MS} ms`)
  if (child.status !== 0) throw new Error(child.stderr)
  return JSON.parse(child.stdout) as readonly DeclaredPath[]
}

const inOrder = (lines: Iterable<string>): string[] =>
  [...lines].toSorted((a, b) => a.localeCompare(b))

/**
 * What a run over the project declares, sorted.
 */
export function declaredIn(project: Project, choice: RunChoice): LoopDeclared {
  const relative = (place = ''): string => path.relative(project.dir, place) || '.'
  const messages = messagesOf(project, choice)
  return {
    files: inOrder(
      messages.flatMap(({ file, type }) => (type === 'dependency' ? [relative(file)] : [])),
    ),
    directories: inOrder(
      messages.flatMap(({ dir, glob, type }) =>
        type === 'dir-dependency' ? [`${relative(dir)} ${glob}`] : [],
      ),
    ),
  }
}

/**
 * `declared` with each directory of `change` declared by another pattern, or not at all where it
 * names none, and `files` named besides.
 */
export function changed(
  declared: LoopDeclared,
  {
    directories = {},
    files = [],
  }: {
    readonly directories?: Readonly<Record<string, string | undefined>>
    readonly files?: readonly string[]
  },
): LoopDeclared {
  for (const line of Object.keys(directories)) {
    if (!declared.directories.includes(line)) throw new Error(`${line} is not declared`)
  }
  return {
    directories: inOrder(
      declared.directories.flatMap((line) =>
        Object.hasOwn(directories, line) ? (directories[line] ?? []) : [line],
      ),
    ),
    files: inOrder(new Set([...declared.files, ...files])),
  }
}
