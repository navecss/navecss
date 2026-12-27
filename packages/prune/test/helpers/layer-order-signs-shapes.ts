/* eslint-disable unicorn/no-null -- a manifest is JSON, which has null and no undefined */
/**
 * The builds whose page manifest reads as data and holds its stylesheet lists in a shape the check
 * does not read, with what the check says of each: the file is named, no route is taken from it and
 * every other route is still checked. A page's manifest is rewritten from its own parsed value, in a
 * form the reader takes. Not a test file and registers no tests.
 */
import path from 'node:path'

import type { BuildSpec, KeyShape, RouteSpec } from './layer-order-next.ts'
import type { Said } from './layer-order-placed.ts'
import type { SignRow, SignRows } from './layer-order-signs.ts'
import type { Project } from './project.ts'

import { readManifestFile, writeManifestFile } from './layer-order-manifest-files.ts'
import {
  goodRoute,
  LAYERS_FILE,
  nextBuild,
  OVERRIDES_FILE,
  PLAIN_FILE,
  routeListing,
  withEntry,
} from './layer-order-next.ts'
import { unreadOf } from './layer-order-signs-rows.ts'
import { MANIFEST } from './layer-order-strict-synth-builds.ts'

type AppDirectory = 'app' | 'src/app'

export const APP_DIRECTORIES: readonly AppDirectory[] = ['app', 'src/app']

type Lists = Record<string, unknown>

/**
 * A page's lists rewritten: what `entryCSSFiles` becomes, or `REMOVED` for a manifest without it.
 */
interface Rewrite {
  readonly how: (lists: Lists, shape: KeyShape) => unknown
  readonly what: string
}

const REMOVED = Symbol('no entryCSSFiles')

/**
 * Whether a key is that of an entry Next.js brings itself.
 */
const isNextOwn = (key: string): boolean => key.includes('/node_modules/')

/**
 * The lists with the value of the page's own entry replaced.
 */
const withPageValue =
  (value: unknown): Rewrite['how'] =>
  (lists) =>
    Object.fromEntries(
      Object.entries(lists).map(([key, list]) => [key, key.endsWith('app/b/page') ? value : list]),
    )

/**
 * The lists with the key of every entry of the App Router directory rewritten by `rename`, which is
 * given the entry's path below that directory.
 */
const withKeys =
  (rename: (entry: string, shape: KeyShape) => string): Rewrite['how'] =>
  (lists, shape) =>
    Object.fromEntries(
      Object.entries(lists).map(([key, list]) => {
        const at = key.lastIndexOf('/app/')
        return [at === -1 ? key : rename(key.slice(at + 1), shape), list]
      }),
    )

export const UNCHANGED: Rewrite = { what: 'unchanged', how: (lists) => lists }

const REWRITES: Readonly<Record<string, readonly Rewrite[]>> = {
  a: [{ what: 'the property removed', how: () => REMOVED }],
  b: [
    { what: 'null', how: () => null },
    { what: 'a string', how: () => 'static/chunks/layers.css' },
    { what: 'a number', how: () => 7 },
  ],
  c: [
    { what: 'an empty array', how: () => [] },
    { what: 'an array', how: () => [{ path: LAYERS_FILE, inlined: false }] },
  ],
  d: [
    { what: 'a string beside lists', how: withPageValue(LAYERS_FILE) },
    { what: 'an object beside lists', how: withPageValue({ path: LAYERS_FILE, inlined: false }) },
    { what: 'null beside lists', how: withPageValue(null) },
    {
      what: 'a string for an entry that is not the page beside lists',
      how: (lists) =>
        Object.fromEntries(
          Object.entries(lists).map(([key, list]) => [key, isNextOwn(key) ? LAYERS_FILE : list]),
        ),
    },
  ],
  e: [
    {
      what: 'the keys of the other bundler',
      how: withKeys((entry, shape) =>
        shape === 'webpack' ? `[project]/renamed/${entry}` : `/not/the/project/${entry}`,
      ),
    },
    {
      what: 'the absolute keys of another project',
      how: withKeys((entry) => `/somewhere/else/${entry}`),
    },
    { what: 'relative keys', how: withKeys((entry) => entry) },
  ],
}

/**
 * Rewrites the lists of the route at `dir` from the manifest file's own parsed value.
 */
function rewrite(project: Project, dir: string, { how }: Rewrite, shape: KeyShape): void {
  const file = path.join(project.dir, '.next/server/app', dir, MANIFEST)
  const [[page, manifest]] = Object.entries(readManifestFile(file)) as [
    [string, { entryCSSFiles: Lists }],
  ]
  const { entryCSSFiles, ...rest } = manifest
  const changed = how(entryCSSFiles, shape)
  writeManifestFile(file, {
    [page]: changed === REMOVED ? rest : { ...rest, entryCSSFiles: changed },
  })
}

const INVERTED = [OVERRIDES_FILE, LAYERS_FILE]
const SLOT = 'b/@side'

/**
 * What the check says of a page out of order whose only stylesheets are its own.
 */
function inversionAt(route: string, appDirectory: AppDirectory): Said {
  return {
    kind: 'inversion',
    layer: 'overrides',
    layout: `${appDirectory}/layout`,
    route,
    stylesheet: OVERRIDES_FILE,
  }
}

/**
 * The slot beside `/b`, listed by that page and, with its own manifest, by the slot's.
 */
const withSlot = (route: RouteSpec): readonly RouteSpec[] => [
  withEntry(route, '@side/page', INVERTED),
  routeListing(SLOT, INVERTED),
]

/**
 * A build of `/a` and `/b` with the lists of `rewritten` rewritten.
 */
function rowOf(input: {
  readonly appDirectory: AppDirectory
  readonly how: Rewrite
  readonly name: string
  readonly rewritten: readonly string[]
  readonly routes: readonly RouteSpec[]
  readonly says: readonly Said[]
}): SignRow {
  const { appDirectory, how, name, rewritten, routes, says } = input
  return {
    name: `${name}, ${how.what}, ${appDirectory}`,
    says,
    make: async (shape) => {
      const plan: BuildSpec = { appDirectory, routes, shape }
      const project = await nextBuild(plan)
      for (const dir of rewritten) rewrite(project, dir, how, shape)
      return project
    },
  }
}

const good = (): RouteSpec[] => [goodRoute('a'), goodRoute('b')]
const slotted = (): RouteSpec[] => [goodRoute('a'), ...withSlot(routeListing('b', [PLAIN_FILE]))]

/**
 * Each unread shape on `/b`, by its letter: beside `/a` in order, beside `/a` out of order, and on
 * every route. Row f is every one of them on a `/b` that has a slot with a page of the same URL.
 */
export function shapeRows(appDirectory: AppDirectory): Record<string, SignRows> {
  const common = { appDirectory, rewritten: ['b'] }
  const rows = Object.entries(REWRITES).map(([letter, rewrites]): [string, SignRows] => [
    letter,
    rewrites.flatMap((how) => [
      rowOf({ ...common, how, name: letter, routes: good(), says: [unreadOf('b')] }),
      rowOf({
        ...common,
        how,
        name: `${letter}, /a out of order`,
        routes: [routeListing('a', INVERTED), goodRoute('b')],
        // No route that was read registers all seven in order, but /a registers all of them.
        says: [inversionAt('/a', appDirectory), unreadOf('b')],
      }),
      rowOf({
        ...common,
        how,
        name: `${letter}, every route`,
        rewritten: letter === 'd' ? ['b'] : ['a', 'b'],
        routes: letter === 'd' ? [goodRoute('b')] : good(),
        says: [
          letter === 'd' ? unreadOf('b') : unreadOf('a', 'b'),
          { kind: 'version', listed: [] },
        ],
      }),
    ]),
  ])
  const besideSlot = Object.values(REWRITES).flatMap((rewrites) =>
    rewrites.map((how) =>
      rowOf({
        ...common,
        how,
        name: 'f',
        routes: slotted(),
        says: [inversionAt('/b', appDirectory), unreadOf('b')],
      }),
    ),
  )
  return Object.fromEntries([...rows, ['f', besideSlot]])
}

/**
 * The same builds with each list rewritten to itself: what the check says of the build as made.
 */
export function unchangedRows(appDirectory: AppDirectory): SignRows {
  const common = { appDirectory, how: UNCHANGED, rewritten: ['b'] }
  return [
    rowOf({ ...common, name: 'control', routes: good(), says: [] }),
    rowOf({
      ...common,
      name: 'control, every route',
      rewritten: ['a', 'b'],
      routes: good(),
      says: [],
    }),
    rowOf({
      ...common,
      name: 'control, /a out of order',
      routes: [routeListing('a', INVERTED), goodRoute('b')],
      says: [inversionAt('/a', appDirectory)],
    }),
    rowOf({
      ...common,
      name: 'control, the slot',
      routes: slotted(),
      says: [{ kind: 'other', listed: [`/b (${appDirectory}/b/@side/page)`] }],
    }),
  ]
}

/**
 * The stated residual: a list that reads as empty cannot be told from a route with no CSS, so such a
 * route passes in silence beside one that registers all seven.
 */
export function emptyRows(appDirectory: AppDirectory): SignRows {
  const common = { appDirectory, rewritten: ['b'], routes: good(), says: [] }
  return [
    rowOf({ ...common, how: { what: 'no entry', how: () => ({}) }, name: 'empty' }),
    rowOf({
      ...common,
      how: {
        what: 'every list empty',
        how: (lists) => Object.fromEntries(Object.keys(lists).map((key) => [key, []])),
      },
      name: 'empty',
    }),
    // What Turbopack writes for a page with no CSS whose layouts have none either: no key of its own.
    rowOf({
      ...common,
      how: {
        what: 'only the empty lists of Next.js’s own entries',
        how: (lists) =>
          Object.fromEntries(
            Object.keys(lists)
              .filter((key) => isNextOwn(key))
              .map((key) => [key, []]),
          ),
      },
      name: 'empty',
    }),
    rowOf({
      ...common,
      how: UNCHANGED,
      name: 'a page with no CSS',
      routes: [goodRoute('a'), routeListing('b', [])],
    }),
  ]
}
