/**
 * Projects with no linked folder in `app/` or `pages/`, or as one of them, and everything the
 * plugin finds, records and declares for each. `fixtures/no-linked-folder.json` holds what it did
 * before it read linked folders. Not a test file and registers no tests.
 */
import { symlinkSync } from 'node:fs'
import path from 'node:path'

import type { Declared } from './linked-folders-messages.ts'
import type { FolderProject, FolderReading, Source } from './linked-folders.ts'
import type { Project } from './project.ts'

import { prunePlugin } from '../../src/postcss.ts'
import { writeBuildOutput } from './build-output.ts'
import { runCheck } from './hook-run.ts'
import { rendering, unreadable } from './linked-entries.ts'
import { declaredBy } from './linked-folders-messages.ts'
import { folderReading, linkedProject, SOURCE } from './linked-folders.ts'
import { runAtomic } from './plugin-run.ts'
import { recordOf } from './project.ts'

const FILES: FolderProject['files'] = {
  'app/layout.jsx': rendering('flex'),
  'app/shop/page.jsx': rendering('grid', "import './part'", "import '../../lib/part'"),
  'app/shop/part.jsx': rendering('gap'),
  'pages/old.jsx': unreadable(),
  'lib/part.jsx': rendering('block'),
}

interface UnchangedRow extends FolderProject {
  /**
   * Whether the whole project is reached through a link beside it.
   */
  readonly isReachedByLink?: boolean
  readonly what: string
}

export const UNCHANGED_ROWS: Readonly<Record<string, UnchangedRow>> = {
  a: { what: 'no symbolic link', name: 'web', files: FILES, links: {} },
  b: {
    what: 'the whole project reached through a link',
    name: 'web',
    files: FILES,
    links: {},
    isReachedByLink: true,
  },
  c: {
    what: 'linked entry files, and no linked folder',
    name: 'web',
    files: {
      ...FILES,
      'shared/one.jsx': rendering('hidden', "import './two'"),
      'shared/two.jsx': rendering('relative'),
    },
    links: { 'app/linked/page.jsx': 'shared/one.jsx', 'pages/linked.jsx': 'shared/one.jsx' },
  },
  d: {
    what: 'a linked folder of ordinary modules, imported by a page',
    name: 'web',
    files: {
      'app/layout.jsx': rendering('flex'),
      'app/shop/page.jsx': rendering('grid', "import '../../lib/part'"),
      'shared/lib/part.jsx': rendering('hidden'),
    },
    links: { lib: 'shared/lib' },
  },
  e: {
    what: 'a linked folder that only a private folder holds',
    name: 'web',
    files: { ...FILES, 'shared/lib/page.jsx': rendering('hidden') },
    links: { 'app/_private/in': 'shared/lib' },
  },
}

/**
 * What the plugin finds, records and declares for the project of a row, and what the build's check
 * says after it, by paths relative to the project.
 */
export interface Everything {
  readonly check: readonly string[]
  readonly declared: Readonly<Record<'turbopack' | 'webpack', Declared>>
  readonly read: FolderReading
  readonly record: Readonly<Record<string, unknown>>
}

/**
 * The row's project, by its real path or through the link.
 */
function projectOfRow(row: UnchangedRow): Project {
  const project = linkedProject(row)
  if (row.isReachedByLink !== true) return project
  const dir = path.join(project.dir, '../link')
  symlinkSync(project.dir, dir, 'dir')
  return { ...project, dir }
}

/**
 * Whether a line of what was declared may be there without having been in `fixtures/`: on Turbopack
 * a `.well-known` in a folder pages are looked for in, and on webpack a file below a
 * `node_modules/`.
 */
const MAY_BE_NEW = {
  turbopack: { directories: /(?:^|\/)\.well-known \*\*\/\*$/u, files: undefined },
  webpack: { directories: undefined, files: /(?:^|\/)node_modules\//u },
} as const

/**
 * The lines, without those that may be new and that `old` does not hold.
 */
const kept = (
  lines: readonly string[],
  old: readonly string[],
  allowed: RegExp | undefined,
): string[] => lines.filter((line) => old.includes(line) || allowed?.test(line) !== true)

/**
 * What `now` declares, without the lines that may be new and that `before` does not hold.
 */
export function withoutAllowed(now: Everything, before: Everything): Everything {
  const declaredTo = (bundler: 'turbopack' | 'webpack'): Declared => ({
    directories: kept(
      now.declared[bundler].directories,
      before.declared[bundler].directories,
      MAY_BE_NEW[bundler].directories,
    ),
    files: kept(
      now.declared[bundler].files,
      before.declared[bundler].files,
      MAY_BE_NEW[bundler].files,
    ),
  })
  return {
    ...now,
    declared: { turbopack: declaredTo('turbopack'), webpack: declaredTo('webpack') },
  }
}

const isOwn = (key: string): boolean => !key.startsWith('../') && !key.includes('node_modules')

/**
 * The fields a record gained since `fixtures/` was written.
 */
const NEW_FIELDS = new Set(['isAppRouterWithoutNave'])

/**
 * The part of a record that is of the project's own files: core's, which the plugin also reads,
 * have a digest that changes with core.
 */
function ownRecord(project: Project): Record<string, unknown> {
  const fields = Object.entries(recordOf(project)).filter(([name]) => !NEW_FIELDS.has(name))
  return Object.fromEntries(
    fields.map(([name, value]: [string, unknown]) => [
      name,
      typeof value === 'object' && value !== null && !Array.isArray(value)
        ? Object.fromEntries(Object.entries(value).filter(([key]) => isOwn(key)))
        : value,
    ]),
  )
}

/**
 * Reads the project, runs the plugin over it as each bundler does, and checks the build.
 */
export async function everythingOf(
  row: UnchangedRow,
  source: Source = SOURCE,
  create: typeof prunePlugin = prunePlugin,
): Promise<Everything> {
  const project = projectOfRow(row)
  const declared = {
    turbopack: await declaredBy(project, 'turbopack', create),
    webpack: await declaredBy(project, 'webpack', create),
  }
  const record = ownRecord(project)
  const { css } = await runAtomic(project)
  writeBuildOutput(project, css)
  const { errors, warnings } = await runCheck(project)
  const read = await folderReading(project, {}, source)
  return { check: [...errors, ...warnings], declared, read, record }
}
