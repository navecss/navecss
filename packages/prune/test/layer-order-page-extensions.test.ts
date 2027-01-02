/**
 * The layer order check on a project whose `pageExtensions` holds an extension with a dot of its
 * own, such as `page.jsx`. Next.js then names the root layout `app/layout.page.jsx` and keys it
 * `app/layout.page` in a route's manifest, since it drops only what follows the last dot. The check
 * reads such an entry as the kind it is: a layout, the page, a boundary.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import type { BuildSpec, RouteSpec } from './helpers/layer-order-next.ts'
import type { Project } from './helpers/project.ts'

import { nextInversion, nextOtherEntry } from '../src/layer-order-texts.ts'
import { checkLayerOrder } from '../src/layer-order.ts'
import { entryCssFiles } from './helpers/layer-order-next-lists.ts'
import {
  CONSUMER_FILE,
  isStopped,
  LAYERS_FILE,
  nextBuild,
  OVERRIDES_FILE,
  runOrderCheck,
  SHAPES,
  SILENT,
  stopMessage,
  writeManifest,
} from './helpers/layer-order-next.ts'
import { registerParity } from './helpers/layer-order-parity.ts'
import { registerIsolation } from './helpers/plugin-fixtures.ts'

registerIsolation()
registerParity()

const PAGE_EXTENSIONS = ['page.jsx', 'page.js']

/**
 * A build whose manifests key each entry of the App Router with `kept` after its name, as Next.js
 * does for a file `layout.<kept>.jsx`.
 */
async function buildKeeping(build: BuildSpec, kept = 'page'): Promise<Project> {
  const project = await nextBuild(build)
  for (const route of build.routes) {
    const lists = Object.entries(entryCssFiles(project, build, route))
    const renamed = lists.map(([key, files]) => [
      key.includes('/app/') ? `${key}.${kept}` : key,
      files,
    ])
    writeManifest(project, build, route, Object.fromEntries(renamed))
  }
  return project
}

const inversionOf = (route: string, layout: string, layer = 'overrides'): string =>
  nextInversion({
    conditions: [],
    layer,
    layout,
    route,
    stylesheet: layer === 'overrides' ? OVERRIDES_FILE : CONSUMER_FILE,
  })

const HOLDS: RouteSpec = {
  dir: 'shop',
  entries: { layout: [LAYERS_FILE], 'shop/layout': [], 'shop/page': [OVERRIDES_FILE] },
}

/**
 * Writes a root layout file named `file` under `app/(shop)/`, then returns what the check stops on.
 */
function stopsWithShopLayout(
  project: Project,
  file: string,
  pageExtensions?: readonly string[],
): readonly string[] {
  const layout = path.join(project.dir, 'app/(shop)', file)
  mkdirSync(path.dirname(layout), { recursive: true })
  writeFileSync(layout, 'export default ({ children }) => children\n')
  return checkLayerOrder(project.dir, '.next', 'warn', { pageExtensions }).stops
}

describe.each(SHAPES)('pageExtensions with a dot in it, %s keys', (shape) => {
  it.each(['warn', 'error'] as const)(
    'a route whose root layout registers all seven first prints nothing under %s, its page registering one of them after',
    async (uncheckedLayerOrder) => {
      const project = await buildKeeping({ shape, routes: [HOLDS] })
      const config = { pageExtensions: PAGE_EXTENSIONS, uncheckedLayerOrder }

      expect(await runOrderCheck(project, config)).toEqual(SILENT)
    },
  )

  it.each([
    ['the root layout', { layout: [OVERRIDES_FILE, LAYERS_FILE] }, 'app/layout', 'overrides'],
    [
      'a nested layout',
      { layout: [], 'shop/layout': [CONSUMER_FILE, LAYERS_FILE] },
      'app/shop/layout',
      'components.consumer',
    ],
    [
      'the page',
      { layout: [], 'shop/page': [OVERRIDES_FILE, LAYERS_FILE] },
      'app/layout',
      'overrides',
    ],
  ])('an inversion in %s stops the build', async (_name, entries, layout, layer) => {
    const project = await buildKeeping({ shape, routes: [{ dir: 'shop', entries }] })
    const printed = await runOrderCheck(project, { pageExtensions: PAGE_EXTENSIONS })

    expect(isStopped(printed)).toBe(true)
    expect(stopMessage(printed)).toContain(inversionOf('/shop', layout, layer))
    expect(printed.warnings).toEqual([])
  })

  it('an error file does not turn the stop into a warning', async () => {
    const entries = { error: [LAYERS_FILE], layout: [OVERRIDES_FILE, LAYERS_FILE], page: [] }
    const project = await buildKeeping({ shape, routes: [{ dir: '', entries }] })
    const printed = await runOrderCheck(project, { pageExtensions: PAGE_EXTENSIONS })

    expect(stopMessage(printed)).toContain(inversionOf('/', 'app/layout'))
  })

  it('a boundary that can change the order is named without the extension', async () => {
    const entries = { layout: [], 'shop/loading': [OVERRIDES_FILE], 'shop/page': [LAYERS_FILE] }
    const project = await buildKeeping({ shape, routes: [{ dir: 'shop', entries }] })
    const printed = await runOrderCheck(project, { pageExtensions: PAGE_EXTENSIONS })

    expect(printed.warnings).toEqual([nextOtherEntry(['/shop (app/shop/loading)'])])
  })

  it('an extension with two dots is read whole', async () => {
    const project = await buildKeeping({ shape, routes: [HOLDS] }, 'web.page')

    expect(await runOrderCheck(project, { pageExtensions: ['web.page.tsx', 'tsx'] })).toEqual(
      SILENT,
    )
  })

  it('a folder that ends like the extension keeps its name', async () => {
    const entries = { layout: [], 'v1.page/layout': [OVERRIDES_FILE, LAYERS_FILE] }
    const project = await buildKeeping({ shape, routes: [{ dir: 'v1.page', entries }] })
    const printed = await runOrderCheck(project, { pageExtensions: PAGE_EXTENSIONS })

    expect(stopMessage(printed)).toContain(inversionOf('/v1.page', 'app/v1.page/layout'))
  })

  it('beside a plain extension, files of both kinds are read', async () => {
    const build: BuildSpec = { shape, routes: [HOLDS] }
    const project = await nextBuild(build)
    const lists = Object.entries(entryCssFiles(project, build, HOLDS))
    const mixed = lists.map(([key, files]) => [
      key.endsWith('/shop/page') ? `${key}.page` : key,
      files,
    ])
    writeManifest(project, build, HOLDS, Object.fromEntries(mixed))

    expect(await runOrderCheck(project, { pageExtensions: ['page.jsx', 'jsx'] })).toEqual(SILENT)
  })

  it('control: an ending that no extension has names no layout', async () => {
    const entries = { layout: [OVERRIDES_FILE, LAYERS_FILE], page: [] }
    const project = await buildKeeping({ shape, routes: [{ dir: '', entries }] }, 'other')
    const printed = await runOrderCheck(project, { pageExtensions: PAGE_EXTENSIONS })

    expect(isStopped(printed)).toBe(false)
    expect(printed.warnings.join('\n')).toContain('/ (app/layout.other')
  })

  it('the stop names the root layout on disk when no layout lists a stylesheet', async () => {
    const entries = { '(shop)/shop/page': [OVERRIDES_FILE, LAYERS_FILE] }
    const project = await buildKeeping({ shape, routes: [{ dir: '(shop)/shop', entries }] })

    const stops = stopsWithShopLayout(project, 'layout.page.jsx', PAGE_EXTENSIONS)

    expect(stops).toEqual([inversionOf('/shop', 'app/(shop)/layout')])
  })

  it('every configured extension is read, not the first alone', async () => {
    const entries = { '(shop)/shop/page': [OVERRIDES_FILE, LAYERS_FILE] }
    const project = await buildKeeping({ shape, routes: [{ dir: '(shop)/shop', entries }] })

    const stops = stopsWithShopLayout(project, 'layout.page.jsx', ['api.js', 'page.jsx'])

    expect(stops).toEqual([inversionOf('/shop', 'app/(shop)/layout')])
  })

  it('with no pageExtensions, the stop names the root layout on disk', async () => {
    const entries = { '(shop)/shop/page': [OVERRIDES_FILE, LAYERS_FILE] }
    const project = await nextBuild({ shape, routes: [{ dir: '(shop)/shop', entries }] })

    const stops = stopsWithShopLayout(project, 'layout.jsx')

    expect(stops).toEqual([inversionOf('/shop', 'app/(shop)/layout')])
  })
})
