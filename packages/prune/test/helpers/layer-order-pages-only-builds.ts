/**
 * Every synthetic build of the layer order rows that has a record from the PostCSS plugin, and what
 * the record says of the App Router's stylesheets, changed by hand. Not a test file and registers no
 * tests.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import type { KeyShape } from './layer-order-next.ts'
import type { SignRow } from './layer-order-signs.ts'
import type { Project } from './project.ts'

import { BASE_BUILDS } from './layer-order-base-builds.ts'
import { nextBuild } from './layer-order-next.ts'
import { everyPlacedFixture } from './layer-order-placed-rows-named.ts'
import { compactRows } from './layer-order-signs-compact.ts'
import { noPageManifestRows } from './layer-order-signs-copies.ts'
import { FOLDER_ROWS } from './layer-order-signs-folders.ts'
import {
  handlerOnlyRows,
  pageFileRows,
  routelessRows,
  wholeFileRows,
} from './layer-order-signs-rows.ts'
import { APP_DIRECTORIES, emptyRows, shapeRows } from './layer-order-signs-shapes.ts'
import { SHOWN_ROWS } from './layer-order-signs-shown.ts'
import { buildRow, rows } from './layer-order-strict-synth.ts'

/**
 * A build, and what the check is run with beside the value of the option.
 */
export type Build = Pick<SignRow, 'config' | 'distDir' | 'make' | 'name' | 'options'>

/**
 * The record's file of a project.
 */
function recordFile(project: Pick<Project, 'dir'>, distDir = '.next'): string {
  return path.join(project.dir, distDir, 'cache/navecss-prune.json')
}

/**
 * Whether the build left a record.
 */
export function hasRecord(project: Project, distDir?: string): boolean {
  return existsSync(recordFile(project, distDir))
}

/**
 * Sets whether the record says that the App Router loads none of Nave's CSS; `undefined` takes the
 * field out, as in a record an earlier version wrote.
 */
export function setSays(
  project: Pick<Project, 'dir'>,
  says: boolean | undefined,
  distDir?: string,
): void {
  const file = recordFile(project, distDir)
  const record = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>
  writeFileSync(file, JSON.stringify({ ...record, isAppRouterWithoutNave: says }))
}

/**
 * The rows where the check reads nothing from a page, or reads a page in part.
 */
function signRows(): SignRow[] {
  const shaped = APP_DIRECTORIES.flatMap((directory) => [
    ...Object.values(shapeRows(directory)).flat(),
    ...emptyRows(directory),
  ])
  const grouped = [noPageManifestRows(), pageFileRows(), routelessRows(), FOLDER_ROWS, SHOWN_ROWS]
  return [
    ...grouped.flatMap((group) => Object.values(group).flat()),
    ...handlerOnlyRows(),
    ...wholeFileRows(),
    ...compactRows(),
    ...shaped,
  ]
}

/**
 * The fixtures that are manifests and stylesheets alone, each beside a record and atoms in the CSS.
 */
function placedBuilds(): Build[] {
  return everyPlacedFixture().map(({ name, prepare, routes, sheets = {} }) => ({
    name,
    make: async (shape: KeyShape) => {
      const project = await nextBuild({ routes, shape, sheets })
      prepare?.(project)
      return project
    },
  }))
}

export const PLACED_GROUP = 'the stylesheets outside the layouts and page'

/**
 * Every build, by the group it is of.
 */
export const BUILD_GROUPS: Readonly<Record<string, () => Build[]>> = {
  'the recorded builds': () =>
    Object.entries(BASE_BUILDS).map(([name, build]) => ({ ...build, name })),
  'the whole-reading table': () =>
    rows().map((row) => ({ name: `row ${row.id}`, make: (shape) => buildRow(row, shape) })),
  [PLACED_GROUP]: placedBuilds,
  'the builds that read nothing from a page': signRows,
}
