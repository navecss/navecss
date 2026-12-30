/**
 * Projects with a folder of `app/` or `pages/` that is a symbolic link to a folder, and what
 * reading one finds. The twin of such a project has a real folder in each link's place. Not a test
 * file and registers no tests.
 */
import { cpSync, existsSync } from 'node:fs'
import path from 'node:path'

import type * as Entries from '../../src/entries.ts'
import type * as Parts from '../../src/graph-parts.ts'
import type { GraphOptions } from '../../src/graph-types.ts'
import type * as Graphs from '../../src/graph.ts'
import type { Project } from './project.ts'

import { findEntries } from '../../src/entries.ts'
import { emptyGraph } from '../../src/graph-parts.ts'
import { readGraph } from '../../src/graph.ts'
import { makeProject } from './plugin-fixtures.ts'
import { linkAll } from './symlinks.ts'

/**
 * The functions that read a project: this package's own, or those of a copy of it.
 */
export interface Source {
  readonly emptyGraph: typeof Parts.emptyGraph
  readonly findEntries: typeof Entries.findEntries
  readonly readGraph: typeof Graphs.readGraph
}

export const SOURCE: Source = { emptyGraph, findEntries, readGraph }

/**
 * A project, as data.
 */
export interface FolderProject {
  /**
   * The files, project-relative; `../` leads above the project.
   */
  readonly files: Readonly<Record<string, string>>
  /**
   * What each link leads to, both project-relative, a link before those it is reached through.
   */
  readonly links: Readonly<Record<string, string>>
  /**
   * The project's path below the scratch directory; that directory itself when absent.
   */
  readonly name?: string
  readonly options?: Partial<GraphOptions>
}

/**
 * The project with its links.
 */
export function linkedProject({ files, links, name }: FolderProject): Project {
  const project = makeProject({ ...files }, name)
  linkAll(project.dir, links)
  return project
}

/**
 * The project with a copy of what each link leads to in its place, and no link.
 */
export function twinProject({ files, links, name }: FolderProject): Project {
  const project = makeProject({ ...files }, name)
  for (const [place, target] of Object.entries(links)) {
    const from = path.join(project.dir, target)
    if (existsSync(from)) cpSync(from, path.join(project.dir, place), { recursive: true })
  }
  return project
}

/**
 * What reading a project found, by paths relative to it.
 */
export interface FolderReading {
  readonly atoms: readonly string[]
  readonly entries: readonly string[]
  /**
   * The file, the package and the text of each problem.
   */
  readonly problems: readonly string[]
}

const inOrder = (names: Iterable<string>): string[] =>
  [...names].toSorted((a, b) => a.localeCompare(b))

/**
 * Reads the project with `source`.
 */
export async function folderReading(
  project: Project,
  options: Partial<GraphOptions> = {},
  source: Source = SOURCE,
): Promise<FolderReading> {
  const { dir } = project
  const graph = await source.readGraph(
    {
      cxModules: [],
      dir,
      keep: [],
      keepFor: {},
      modes: ['production'],
      ownAtoms: new Set(),
      ...options,
    },
    source.emptyGraph(),
  )
  const { files } = source.findEntries(dir, options.pageExtensions)
  return {
    atoms: inOrder(graph.atoms),
    entries: inOrder(files.map((file) => path.relative(dir, file))),
    problems: inOrder(
      graph.problems.map(({ file, pkg, text }) =>
        [file, ...(pkg === undefined ? [] : [`package ${pkg}`]), text].join(' | '),
      ),
    ),
  }
}
