/**
 * Entry files that are symbolic links to a file, for the tests of the import graph: the modules
 * they hold, and what reading the project found. Not a test file and registers no tests.
 */
import type { Graph, GraphOptions } from '../../src/graph-types.ts'
import type { Project } from './project.ts'

import { emptyGraph } from '../../src/graph-parts.ts'
import { readGraph } from '../../src/graph.ts'
import { relativeTo } from '../../src/source-files.ts'

const CX = "import { cx } from '@navecss/core/cx'"

/**
 * A module that renders one atom, with `imports` first.
 */
export function rendering(atom: string, ...imports: readonly string[]): string {
  const call = `cx('${atom}')`
  return `${[CX, ...imports].join('\n')}\n\nexport default function Shown() {\n  return <div className={${call}} />\n}\n`
}

/**
 * A module with one `cx()` call the build cannot read, with `imports` first.
 */
export function unreadable(...imports: readonly string[]): string {
  return `${[CX, ...imports].join('\n')}\n\nexport const look = (value) => cx(value)\nexport default look\n`
}

/**
 * What reading the project found, by paths relative to it.
 */
export interface Reading {
  readonly atoms: readonly string[]
  readonly pagesDynamicPackages: readonly string[]
  /**
   * The file, the package and the text of each problem.
   */
  readonly problems: readonly string[]
  readonly stylesheets: readonly string[]
}

const inOrder = (names: Iterable<string>): string[] =>
  [...names].toSorted((a, b) => a.localeCompare(b))

/**
 * Reads the project's import graph.
 */
export async function graphOf(
  project: Project,
  options: Partial<GraphOptions> = {},
): Promise<Graph> {
  return readGraph(
    {
      cxModules: [],
      dir: project.dir,
      keep: [],
      keepFor: {},
      modes: ['production'],
      ownAtoms: new Set(),
      ...options,
    },
    emptyGraph(),
  )
}

/**
 * Reads the project and returns what it found.
 */
export async function readingOf(
  project: Project,
  options: Partial<GraphOptions> = {},
): Promise<Reading> {
  const graph = await graphOf(project, options)
  return {
    atoms: inOrder(graph.atoms),
    pagesDynamicPackages: inOrder(graph.pagesDynamicPackages),
    problems: inOrder(
      graph.problems.map(({ file, pkg, text }) =>
        [file, ...(pkg === undefined ? [] : [`package ${pkg}`]), text].join(' | '),
      ),
    ),
    stylesheets: inOrder([...graph.stylesheets].map((file) => relativeTo(project.dir, file))),
  }
}
