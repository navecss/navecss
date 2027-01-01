/**
 * What webpack does with a stylesheet of a project whose links loop, and of one whose links do not,
 * once the wrapper's plugin is there: each row's run, for the wrapper of the package or of a copy of
 * it, and what it gives. Not a test file and registers no tests.
 */
import fs, { rmSync, symlinkSync } from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import path from 'node:path'

import type * as Index from '../../src/index.ts'
import type { LoopingProject } from './looping-links.ts'
import type { Project } from './project.ts'

import { linkToFolder } from './folder-links.ts'
import { keptWith, standInWebpack } from './looping-links-webpack.ts'
import { LOOPING_PROJECTS, withoutLoops } from './looping-links.ts'
import { loopingProject } from './looping-messages.ts'
import { makeProject } from './plugin-fixtures.ts'

type WithNave = typeof Index.withNave

export const MARKED = { beforeRecord: false, afterwards: false }
export const UNTOUCHED = { beforeRecord: true, afterwards: true }

export interface WebpackRow {
  readonly expected: unknown
  readonly run: (withNave?: WithNave) => unknown
  readonly what: string
}

/**
 * The options that give a compiler the wrapper, or this package's own where there is none.
 */
const using = (withNave: WithNave | undefined): { readonly withNave?: WithNave } =>
  withNave === undefined ? {} : { withNave }

/**
 * Builds a stylesheet that declares the project in `dir`, and the directories of `others`.
 */
const buildIn =
  (dir: string, others: readonly string[] = []) =>
  (withNave?: WithNave): unknown =>
    standInWebpack(dir, using(withNave)).build([dir, ...others])

/**
 * A row that builds a stylesheet of `project`.
 */
const built = (project: LoopingProject, what: string, expected: unknown): WebpackRow => ({
  what,
  expected,
  run: (withNave) => buildIn(loopingProject(project).dir)(withNave),
})

/**
 * Lays out a package below `node_modules/.pnpm/` with a link that loops, and a link to it.
 */
function loopInStore(name: string): string {
  const kept = `node_modules/.pnpm/${name.replace('/', '+')}@1.0.0/node_modules/${name}`
  const { dir } = makeProject({ [`${kept}/lib/index.js`]: '' })
  linkToFolder(dir, `node_modules/${name}`, kept)
  linkToFolder(dir, `${kept}/lib/back`, kept)
  return dir
}

/**
 * Lays out packages in `node_modules`, real folders, that each hold a link to itself.
 */
function loopsInPackages(): string {
  const packages = ['x', '@s/y', 'x/node_modules/z']
  const { dir } = makeProject(
    Object.fromEntries(packages.map((name) => [`node_modules/${name}/index.js`, ''])),
  )
  for (const name of packages) {
    linkToFolder(dir, `node_modules/${name}/back`, `node_modules/${name}`)
  }
  return dir
}

/**
 * Lays out `node_modules/x`, a real folder that holds a link to itself, and `tools/pkg`, a link
 * to it.
 */
function packageBehindLink(): Project {
  const project = makeProject({
    'node_modules/x/package.json': '{"name":"x","version":"1.0.0"}',
    'tools/note.txt': '',
  })
  linkToFolder(project.dir, 'tools/pkg', 'node_modules/x')
  linkToFolder(project.dir, 'node_modules/x/back', 'node_modules/x')
  return project
}

/**
 * Lays out `node_modules/x` with a link that loops, and `vendor`, a link to a link to
 * `node_modules/`. The search meets `node_modules/` by its own path first.
 */
function packagesBehindLink(): string {
  const { dir } = makeProject({ 'node_modules/x/index.js': '', 'tools/note.txt': '' })
  linkToFolder(dir, 'node_modules/x/back', 'node_modules/x')
  linkToFolder(dir, 'tools/modules', 'node_modules')
  symlinkSync('tools/modules', path.join(dir, 'vendor'))
  return dir
}

/**
 * Lays out a folder that is reached through a link to a link, and holds a link whose text leads
 * elsewhere from the path webpack reads the folder at than from the folder itself: to a loop above
 * the project from the first, and nowhere from the second.
 */
function linkReadElsewhere(): string {
  // Below the scratch directory, so that the folder beside the project is in it too.
  const { dir } = makeProject(
    {
      'deep/er/pkg/note.txt': '',
      'tools/note.txt': '',
      '../beside/note.txt': '',
    },
    'apps/web',
  )
  linkToFolder(dir, '../beside/back', '../beside')
  linkToFolder(dir, 'tools/hop', 'deep/er/pkg')
  symlinkSync('tools/hop', path.join(dir, 'vendor'))
  symlinkSync('../../../beside', path.join(dir, 'deep/er/pkg/next'))
  return dir
}

const KEPT = 'node_modules/.pnpm/x@1.0.0/node_modules/x'

/**
 * Lays out a package below `node_modules/.pnpm/` with a folder `lib/`, a link to the package in
 * `node_modules/`, and an empty `vendor/`.
 */
function packageInStore(): string {
  const { dir } = makeProject({ [`${KEPT}/lib/index.js`]: '', 'vendor/note.txt': '' })
  linkToFolder(dir, 'node_modules/x', KEPT)
  return dir
}

/**
 * Counts how many times each folder is read while `task` runs, by its path relative to `dir`.
 */
function readsDuring({ dir }: Project, task: () => void): ReadonlyMap<string, number> {
  const reads = new Map<string, number>()
  const real = fs.readdirSync
  const counted = (place: fs.PathLike, ...rest: readonly unknown[]): unknown => {
    const name = path.relative(dir, String(place)) || '.'
    reads.set(name, (reads.get(name) ?? 0) + 1)
    return (real as (...args: readonly unknown[]) => unknown)(place, ...rest)
  }
  fs.readdirSync = counted as typeof real
  syncBuiltinESMExports()
  try {
    task()
  } finally {
    fs.readdirSync = real
    syncBuiltinESMExports()
  }
  return reads
}

const isInStore = (folder: string): boolean => folder.startsWith('node_modules/.pnpm/')

/**
 * The folders that were read in the package below `node_modules/.pnpm/`, and those of the project
 * itself. Core is linked into it from the workspace, and the folders of that are neither.
 */
function readIn(reads: ReadonlyMap<string, number>): {
  readonly own: string[]
  readonly store: string[]
} {
  const folders = reads
    .keys()
    .filter((folder) => !folder.startsWith('..'))
    .toArray()
    .toSorted((one, other) => one.localeCompare(other))
  return {
    own: folders.filter((folder) => !isInStore(folder)),
    store: folders.filter((folder) => isInStore(folder)),
  }
}

const { a, b, d, e, f, k, m, n, p } = LOOPING_PROJECTS

/**
 * The folders of project n without its loop that webpack reads, outside the store.
 */
const OWN_FOLDERS = ['.', 'app', 'app/shop', 'node_modules', 'node_modules/@navecss']
const IN_STORE = ['node_modules/.pnpm/x@1.0.0/node_modules/x']

/**
 * The rows, by the name each has in the criterion.
 */
export const WEBPACK_ROWS = {
  built: built(a, 'a loop below the project: it is marked before webpack records it', MARKED),
  'built, project b': built(b, 'the same', MARKED),
  'built, project d': built(d, 'the same', MARKED),
  'built, project e': built(e, 'the same', MARKED),
  'built, project f': built(f, 'the same', MARKED),
  'in the store': {
    what: 'a loop in a package below node_modules/.pnpm/, which a link leads to: it is marked',
    expected: MARKED,
    run: (withNave) => buildIn(loopInStore('x'))(withNave),
  },
  'in the store, of a scope': {
    what: 'the same',
    expected: MARKED,
    run: (withNave) => buildIn(loopInStore('@s/x'))(withNave),
  },
  kept: {
    what: 'its record is from before the loop: it is marked as it leaves the cache, and webpack is called back once',
    expected: { calls: 1, cacheable: false },
    run: (withNave) => {
      const { dir } = loopingProject(a)
      const kept = keptWith([dir])
      const calls = standInWebpack(dir, using(withNave)).take(kept)
      return { calls, cacheable: kept.buildInfo?.cacheable }
    },
  },
  'whole package': {
    what: 'a loop in packages in node_modules, real folders, one of them declared too: it is not touched',
    expected: UNTOUCHED,
    run: (withNave) => {
      const dir = loopsInPackages()
      return buildIn(dir, [path.join(dir, 'node_modules/x')])(withNave)
    },
  },
  'whole package, through a second link': {
    what: 'a link to a link to a package with a loop: webpack reads in the package there, so it is marked',
    expected: MARKED,
    run: (withNave) => {
      const { dir } = packageBehindLink()
      symlinkSync('tools/pkg', path.join(dir, 'vendor'))
      return buildIn(dir)(withNave)
    },
  },
  'package skipped first': {
    what: 'node_modules/ read by its own path, where its packages are skipped, and then by another, where they are not: it is marked',
    expected: MARKED,
    run: (withNave) => buildIn(packagesBehindLink())(withNave),
  },
  'link read elsewhere': {
    what: 'a link that leads to a loop only from the path webpack reads its folder at: it is marked',
    expected: MARKED,
    run: (withNave) => buildIn(linkReadElsewhere())(withNave),
  },
  'in the store, twice': {
    what: 'a loop below a folder of a package in the store is found in the next compilation too',
    expected: [MARKED, MARKED],
    run: (withNave) => {
      const dir = packageInStore()
      linkToFolder(dir, `${KEPT}/lib/back`, KEPT)
      const webpack = standInWebpack(dir, using(withNave))
      const first = webpack.build([dir])
      webpack.compile()
      return [first, webpack.build([dir])]
    },
  },
  'in the store, with a link': {
    what: 'a package in the store that holds a link is not remembered: a loop made later where it leads is found',
    expected: [UNTOUCHED, MARKED],
    run: (withNave) => {
      const dir = packageInStore()
      linkToFolder(dir, `${KEPT}/lib/vendor`, 'vendor')
      const webpack = standInWebpack(dir, using(withNave))
      const first = webpack.build([dir])
      linkToFolder(dir, 'vendor/x', KEPT)
      webpack.compile()
      return [first, webpack.build([dir])]
    },
  },
  'link above, past a dot name': built(
    k,
    'a link to a folder above that webpack does not come back from: it is not touched',
    UNTOUCHED,
  ),
  'kept, elsewhere': {
    what: 'a loop below another directory in its record only: it is marked as it leaves the cache',
    expected: { calls: 1, cacheable: false },
    run: (withNave) => {
      const { dir } = loopingProject(m)
      const kept = keptWith([dir, path.join(dir, '../../shared')])
      const calls = standInWebpack(dir, using(withNave)).take(kept)
      return { calls, cacheable: kept.buildInfo?.cacheable }
    },
  },
  'no loop': built(p, 'it is not touched', UNTOUCHED),
  'next compilation': {
    what: 'a loop made, and one removed, between two compilations is seen in the next',
    expected: [UNTOUCHED, MARKED, UNTOUCHED],
    run: (withNave) => {
      const { dir } = loopingProject(withoutLoops(a))
      const webpack = standInWebpack(dir, using(withNave))
      const before = webpack.build([dir])
      linkToFolder(dir, 'components/back', 'components')
      webpack.compile()
      const between = webpack.build([dir])
      rmSync(path.join(dir, 'components/back'))
      webpack.compile()
      return [before, between, webpack.build([dir])]
    },
  },
  'one search': {
    what: 'for two stylesheets in one compilation, each folder is read once at most',
    expected: { most: 1, own: OWN_FOLDERS },
    run: (withNave) => {
      const project = loopingProject(withoutLoops(n))
      const webpack = standInWebpack(project.dir, using(withNave))
      const reads = readsDuring(project, () => {
        webpack.build([project.dir, path.join(project.dir, 'app')])
        webpack.build([project.dir])
      })
      return { most: Math.max(...reads.values()), own: readIn(reads).own }
    },
  },
  remembered: {
    what: 'a package below node_modules/.pnpm/ with no link is not read in the next compilation, and the folders of the project are',
    expected: [
      { own: OWN_FOLDERS, store: IN_STORE },
      { own: OWN_FOLDERS, store: [] },
    ],
    run: (withNave) => {
      const project = loopingProject(withoutLoops(n))
      const webpack = standInWebpack(project.dir, using(withNave))
      const readOnce = (): ReturnType<typeof readIn> =>
        readIn(readsDuring(project, () => void webpack.build([project.dir])))
      const first = readOnce()
      webpack.compile()
      return [first, readOnce()]
    },
  },
} as const satisfies Record<string, WebpackRow>
