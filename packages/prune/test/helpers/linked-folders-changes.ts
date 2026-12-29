/**
 * A built project with a linked folder in `app/` and one in `pages/`, and each change to it after
 * the build, with what the build's check names. Not a test file and registers no tests.
 */
import { cpSync, rmSync } from 'node:fs'
import path from 'node:path'

import type { Project } from './project.ts'
import type { SourceVariant } from './source-variant.ts'

import { hookMetadata, writeBuildOutput } from './build-output.ts'
import { linesOf, listen } from './hook-run.ts'
import { rendering } from './linked-entries.ts'
import { declaredBy } from './linked-folders-messages.ts'
import { linkedProject } from './linked-folders.ts'
import { runAtomic } from './plugin-run.ts'
import { link } from './symlinks.ts'

/**
 * The project before the change.
 */
export function changeable(): Project {
  return linkedProject({
    files: {
      'app/layout.jsx': rendering('flex'),
      'shared/shop/page.jsx': rendering('grid'),
      'shared/shop/in/unused.txt': '',
      'views/one/index.jsx': rendering('gap'),
    },
    links: { 'app/shop': 'shared/shop', 'pages/view': 'views/one' },
  })
}

export interface Change {
  readonly apply: (project: Project) => void
  /**
   * What the check says changed.
   */
  readonly names: string
  readonly what: string
}

const remove = (project: Project, file: string): void => {
  rmSync(path.join(project.dir, file))
}

/**
 * Points the link at a copy of the folder it leads to.
 */
function move(project: Project, place: string, from: string, to: string): void {
  cpSync(path.join(project.dir, from), path.join(project.dir, to), { recursive: true })
  link(project.dir, place, to)
}

/**
 * A project whose folder of `pages/` holds a link back to itself, and a folder beside `pages/`.
 */
export function looping(): Project {
  return linkedProject({
    files: {
      'pages/view/index.jsx': rendering('gap'),
      'views/one/index.jsx': rendering('grid'),
    },
    links: { 'pages/view/back': 'pages/view' },
  })
}

/**
 * What no build could see.
 */
export const UNSEEN_CHANGES: readonly Omit<Change, 'names'>[] = [
  { what: 'no change', apply: (project) => project.write({}) },
  {
    what: 'a module nobody imports added to a folder already there',
    apply: (project) => project.write({ 'shared/shop/in/unused.jsx': rendering('block') }),
  },
]

export const CHANGES: readonly Change[] = [
  {
    what: 'a page added in the folder of app/',
    apply: (project) => project.write({ 'shared/shop/more/page.jsx': rendering('block') }),
    names: 'app/shop/',
  },
  {
    what: 'a page edited in the folder of app/',
    apply: (project) => project.write({ 'shared/shop/page.jsx': rendering('block') }),
    names: 'shared/shop/page.jsx',
  },
  {
    what: 'a page removed from the folder of app/',
    apply: (project) => remove(project, 'shared/shop/page.jsx'),
    names: 'app/shop/',
  },
  {
    what: 'the link in app/ moved to a folder with the same files and text',
    apply: (project) => move(project, 'app/shop', 'shared/shop', 'shared/copy'),
    names: 'app/shop/page.jsx',
  },
  {
    what: 'the link in app/ removed',
    apply: (project) => remove(project, 'app/shop'),
    names: 'app/',
  },
  {
    what: 'a page added in the folder of pages/',
    apply: (project) => project.write({ 'views/one/more.jsx': rendering('block') }),
    names: 'pages/view/',
  },
  {
    what: 'a page edited in the folder of pages/',
    apply: (project) => project.write({ 'views/one/index.jsx': rendering('block') }),
    names: 'views/one/index.jsx',
  },
  {
    what: 'a page removed from the folder of pages/',
    apply: (project) => remove(project, 'views/one/index.jsx'),
    names: 'pages/view/',
  },
  {
    what: 'the link in pages/ moved to a folder with the same files and text',
    apply: (project) => move(project, 'pages/view', 'views/one', 'views/two'),
    names: 'pages/view/index.jsx',
  },
  {
    what: 'the link in pages/ removed',
    apply: (project) => remove(project, 'pages/view'),
    names: 'pages/',
  },
]

/**
 * The changes after which the check of a copy of the source, over what its plugin recorded, does
 * not name what `names` says.
 */
export async function missedChanges({
  checkBuild,
  prunePlugin,
}: Pick<SourceVariant, 'checkBuild' | 'prunePlugin'>): Promise<string[]> {
  const missed: string[] = []
  for (const { apply, names, what } of CHANGES) {
    const project = changeable()
    const { css } = await runAtomic(project)
    writeBuildOutput(project, css)
    // The copy's record takes the place of the one `runAtomic` left.
    await declaredBy(project, 'turbopack', prunePlugin)
    apply(project)
    const { errors } = listen()
    // The check throws when it names a change; what it printed says which.
    await Promise.allSettled([checkBuild(hookMetadata(project, '.next'), {}, {})])
    const isNamed = linesOf(errors.mock.calls).some((line) =>
      line.includes(`: ${names} changed after`),
    )
    if (!isNamed) missed.push(what)
  }
  return missed
}
