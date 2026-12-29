/**
 * The builds whose Turbopack-shape key lists a stylesheet and leads to no App Router entry: a link
 * that leads nowhere, no App Router directory, a link to a file that is not an entry, and a linked
 * folder with a private name, which Next.js does not read. The check runs on each by itself, since
 * the import graph reports some of these links too. Not a test file and registers no tests.
 */
import path from 'node:path'

import type { UncheckedLayerOrder } from '../../src/layer-order.ts'
import type { Project } from './project.ts'

import { checkLayerOrder } from '../../src/layer-order.ts'
import { LAYERS_FILE, routeListing, writeBuilt, writeManifest } from './layer-order-next.ts'
import { countCompared } from './layer-order-parity.ts'
import { expectedCheck } from './layer-order-placed.ts'
import { unreadOf } from './layer-order-signs-rows.ts'
import { makeProject, pageCalling } from './plugin-fixtures.ts'
import { linkAll } from './symlinks.ts'

const PAGE = pageCalling("'flex'")

/**
 * A project with links, and the file, project-relative, that the one key of `/x` names.
 */
interface UnlinkedRow {
  readonly files: Readonly<Record<string, string>>
  readonly key: string
  readonly links: Readonly<Record<string, string>>
  readonly name: string
}

/**
 * The projects where no entry is a link that leads to a file.
 */
export function noLinkedEntryRows(): readonly UnlinkedRow[] {
  return [
    {
      name: 'a, a broken link',
      files: { 'app/layout.jsx': PAGE },
      key: 'shared/gone',
      links: { 'app/x/page.jsx': 'shared/gone.jsx' },
    },
    { name: 'b, no app/ and no src/app/', files: {}, key: 'shared/page', links: {} },
    {
      name: 'c, a link to a file that is not an entry',
      files: { 'AGENTS.md': '# Notes\n', 'app/x/page.jsx': PAGE },
      key: 'AGENTS',
      links: { 'app/CLAUDE.md': 'AGENTS.md' },
    },
    {
      name: 'd, a linked folder with a private name',
      files: { 'app/layout.jsx': PAGE, 'outside/x/page.jsx': PAGE },
      key: 'outside/x/page',
      links: { 'app/_shared': 'outside' },
    },
  ]
}

/**
 * The row's project, with a manifest of `/x` whose one key names the row's file.
 */
function projectOfRow({ files, key, links }: UnlinkedRow): Project {
  const project = makeProject({ ...files })
  linkAll(project.dir, links)
  writeBuilt(project, { routes: [], shape: 'turbopack' })
  writeManifest(project, { routes: [], shape: 'turbopack' }, routeListing('x', []), {
    [`[project]/${path.basename(project.dir)}/${key}`]: [{ inlined: false, path: LAYERS_FILE }],
  })
  return project
}

/**
 * The rows for which `check` says something other than that it could read no route from the file:
 * each by its name and value of the option, with what it said or threw.
 */
export function noLinkedEntryDifferences(
  rows: readonly UnlinkedRow[],
  check: typeof checkLayerOrder = checkLayerOrder,
): Record<string, unknown> {
  const found: Record<string, unknown> = {}
  const values: readonly UncheckedLayerOrder[] = ['warn', 'error']
  for (const row of rows) {
    const project = projectOfRow(row)
    for (const value of values) {
      const said = saidOf(() => check(project.dir, '.next', value))
      if (JSON.stringify(said) !== JSON.stringify(expectedCheck([unreadOf('x')], value))) {
        found[`${row.name} (${value})`] = said
      }
    }
  }
  countCompared(rows.length)
  return found
}

/**
 * What the check returned, or the text of what it threw.
 */
function saidOf(run: () => ReturnType<typeof checkLayerOrder>): unknown {
  try {
    return run()
  } catch (error) {
    return String(error)
  }
}
