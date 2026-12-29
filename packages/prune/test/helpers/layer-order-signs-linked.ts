/**
 * The builds of an app whose page, layout or other entry file is a symbolic link to a file, or is
 * in a folder that is a link, with what the check says of each. webpack keys such an entry by the
 * link's place, and Turbopack by the file the link leads to, so one Turbopack key can stand for
 * several entries. Not a test file and registers no tests.
 */
import { existsSync, readdirSync, realpathSync } from 'node:fs'
import path from 'node:path'

import type { BuildSpec, KeyShape, RouteSpec } from './layer-order-next.ts'
import type { SignRow, SignRows } from './layer-order-signs.ts'
import type { Project } from './project.ts'

import { entryCssFiles } from './layer-order-next-lists.ts'
import { goodRoute, LAYERS_FILE, PLAIN_FILE, writeManifest } from './layer-order-next.ts'
import { INVERTED, stopOf } from './layer-order-placed-rows.ts'
import { unreadOf } from './layer-order-signs-rows.ts'
import { builtOf } from './layer-order-strict-synth-builds.ts'
import { pageCalling } from './plugin-fixtures.ts'
import { linkAll } from './symlinks.ts'

const PAGE = pageCalling("'flex'")
const TURBOPACK = '[project]/'
const IN_ORDER: readonly string[] = [LAYERS_FILE, PLAIN_FILE]

/**
 * An app with linked entries, as data.
 */
export interface LinkedApp {
  readonly appDirectory?: BuildSpec['appDirectory']
  readonly directory?: string
  /**
   * The files that hold a page's code, project-relative; `../` leads above the project.
   */
  readonly files: readonly string[]
  /**
   * What each link leads to, both project-relative.
   */
  readonly links: Readonly<Record<string, string>>
  /**
   * The page of the route in order beside the others, when it is not `ok/page.tsx` in the App
   * Router directory: that directory can be in a link.
   */
  readonly orderedPage?: string
  readonly pageExtensions?: readonly string[]
  readonly routes: readonly RouteSpec[]
}

/**
 * A path without what follows its last dot, as Next.js writes it in a key.
 */
function keyPathOf(file: string): string {
  return file.slice(0, -path.extname(file).length)
}

/**
 * The entry file a key's place names, or nothing when the project holds none there.
 */
function fileAt(place: string): string | undefined {
  const directory = path.dirname(place)
  if (!existsSync(directory)) return undefined
  const name = readdirSync(directory).find(
    (entry) => entry.split('.', 1)[0] === path.basename(place),
  )
  return name === undefined ? undefined : path.join(directory, name)
}

/**
 * The key of an entry in the bundler's shape, by the key a real file in its place would have. When
 * a link leads there, the entry's own or that of a folder it is in, webpack writes the place, and
 * Turbopack the file it leads to, below its root.
 */
function linkedKey(
  key: string,
  project: Project,
  { directory = path.basename(project.dir), shape }: BuildSpec,
): string {
  const root = shape === 'webpack' ? '' : project.dir.slice(0, -directory.length)
  const file = fileAt(shape === 'webpack' ? key : path.join(root, key.slice(TURBOPACK.length)))
  if (file === undefined || realpathSync(file) === file) return key
  return shape === 'webpack'
    ? keyPathOf(file)
    : `${TURBOPACK}${keyPathOf(path.relative(root, realpathSync(file)))}`
}

/**
 * The route's lists with the key of each linked entry as the bundler writes it. Entries that share a
 * file have one key on Turbopack, with the last one's list, which holds those of the layouts above
 * it. Turbopack can leave out an entry with no stylesheet of its own, as measured on real builds, so
 * these lists do: a linked page's key can be the only one of its route.
 */
function linkedLists(
  project: Project,
  build: BuildSpec,
  route: RouteSpec,
): Record<string, unknown> {
  const own = Object.keys(route.entries).filter((entry) => route.entries[entry]!.length > 0)
  const isKept = (key: string): boolean =>
    build.shape === 'webpack' || own.some((entry) => key.endsWith(`/app/${entry}`))
  return Object.fromEntries(
    Object.entries(entryCssFiles(project, build, route))
      .filter(([key]) => isKept(key))
      .map(([key, files]) => [linkedKey(key, project, build), files]),
  )
}

/**
 * The app as built: the plugin's run over its files and links, and the manifest of each route in
 * the bundler's key shape, beside a route with no linked entry whose layers are in order.
 */
async function linkedBuild(app: LinkedApp, shape: KeyShape): Promise<Project> {
  const { appDirectory = 'app', directory, files, links, pageExtensions, routes } = app
  const { orderedPage = `${appDirectory}/ok/page.tsx` } = app
  const project = await builtOf({
    files: Object.fromEntries([...files, orderedPage].map((f) => [f, PAGE])),
    prepare: ({ dir }) => linkAll(dir, links),
    routes: [],
    shape,
    ...(directory !== undefined && { directory }),
    ...(pageExtensions !== undefined && { pageExtensions }),
  })
  const build: BuildSpec = {
    appDirectory,
    routes,
    shape,
    ...(directory !== undefined && { directory }),
  }
  for (const route of [goodRoute(), ...routes]) {
    writeManifest(project, build, route, linkedLists(project, build, route))
  }
  return project
}

/**
 * A row of an app with linked entries.
 */
export function linkedRow(name: string, app: LinkedApp, says: SignRow['says']): SignRow {
  return { name, make: (shape) => linkedBuild(app, shape), says }
}

/**
 * A route at `dir` whose page lists `files` over a root layout with a plain stylesheet.
 */
export function pageRoute(dir: string, files: readonly string[]): RouteSpec {
  return { dir, entries: { layout: [PLAIN_FILE], [`${dir}/page`]: files } }
}

const SHOP_LINK = { 'app/shop/page.tsx': 'shared/shop.tsx' }

/**
 * A page linked to a file outside the App Router directory: in order, and out of order.
 */
export function linkedPageRows(): SignRows {
  return [
    linkedRow(
      'a, all seven in order',
      {
        files: ['shared/shop.tsx'],
        links: SHOP_LINK,
        routes: [{ dir: 'shop', entries: { 'shop/page': IN_ORDER } }],
      },
      [],
    ),
    linkedRow(
      'g, overrides first',
      { files: ['shared/shop.tsx'], links: SHOP_LINK, routes: [pageRoute('shop', INVERTED)] },
      [stopOf('/shop', 'app/layout')],
    ),
  ]
}

/**
 * The manifest of a linked page in an app that holds no link: its key names a file outside the App
 * Router directory in both shapes.
 */
export function unlinkedKeyRow(): SignRow {
  return {
    name: 'a, with no link in app/',
    make: async (shape) => {
      const app = {
        files: ['shared/shop.tsx', 'app/shop/page.tsx'],
        links: {},
        routes: [{ dir: 'shop', entries: { 'shop/page': IN_ORDER } }],
      }
      const project = await linkedBuild(app, shape)
      const key =
        shape === 'webpack'
          ? path.join(project.dir, 'shared/shop')
          : `[project]/${path.basename(project.dir)}/shared/shop`
      const list = IN_ORDER.map((file) => ({ inlined: false, path: file }))
      writeManifest(project, { shape, routes: [] }, app.routes[0]!, { [key]: list })
      return project
    },
    says: [unreadOf('shop')],
  }
}
