/**
 * The builds that hold no page's manifest, a manifest of something other than a page, or a page's
 * manifest that gives no route, with what the check says of each. Not a test file and registers no
 * tests.
 */

import type { KeyShape } from './layer-order-next.ts'
import type { Said } from './layer-order-placed.ts'
import type { SignRow, SignRows } from './layer-order-signs.ts'
import type { Project } from './project.ts'

import { goodRoute, nextBuild, routeListing, writeBuildFile } from './layer-order-next.ts'
import {
  deleteOwnManifests,
  emptiedBuild,
  handlerApp,
  MANIFEST,
  plantRouteHandlerManifest,
  projectOf,
  refuseManifest,
  refuseRouteHandlerManifest,
  renameKey,
} from './layer-order-strict-synth-builds.ts'

const PAGE = 'export default 1\n'

/**
 * What the check says of page manifests it could take no route from.
 */
export function unreadOf(...dirs: readonly string[]): Said {
  return { kind: 'unreadable', listed: dirs.map((dir) => `server/app/${dir}/${MANIFEST}`) }
}

/**
 * An app whose App Router holds only a route handler, with and without `experimental.inlineCss`.
 */
export function handlerOnlyRows(): SignRows {
  return [
    { name: 'a handler alone', make: handlerApp, says: [] },
    {
      name: 'a handler alone, inlineCss',
      config: { isInlineCss: true },
      make: handlerApp,
      says: [],
    },
  ]
}

/**
 * A build with no record from the PostCSS plugin and no atom in its CSS, and no page's manifest.
 */
async function unrecordedBuild(shape: KeyShape): Promise<Project> {
  const files = { 'app/page.tsx': PAGE, 'app/layout.tsx': PAGE }
  const project = await projectOf(files, shape, [goodRoute('ok')])
  deleteOwnManifests(project)
  return project
}

/**
 *
 */
export function unrecordedRows(): SignRows {
  return [
    {
      isSilentByDefault: true,
      make: unrecordedBuild,
      name: 'no record and no atom',
      says: [{ kind: 'no manifest', listed: [] }],
    },
  ]
}

/**
 * Which files count: a refused handler's beside a page read whole, pages whose lists are all empty,
 * a handler's alone, and a refused page's.
 */
export function pageFileRows(): Record<string, SignRows> {
  return {
    a: [
      {
        name: 'a, a refused handler’s file beside a route read whole',
        make: async (shape) => {
          const project = await nextBuild({ shape, routes: [goodRoute()] })
          refuseRouteHandlerManifest(project)
          return project
        },
        says: [],
      },
    ],
    b: [
      {
        name: 'b, a handler’s file and pages whose lists are empty',
        make: async (shape) => {
          const project = await emptiedBuild(shape, [goodRoute('one'), goodRoute('two')])
          plantRouteHandlerManifest(project)
          return project
        },
        says: [{ kind: 'version', listed: [] }],
      },
    ],
    c: [{ name: 'c, a handler’s file alone and no page', make: handlerApp, says: [] }],
    d: [
      {
        name: 'd, a refused page’s file beside a route read whole',
        make: async (shape) => {
          const project = await nextBuild({ shape, routes: [goodRoute()] })
          refuseManifest(project, 'shop')
          return project
        },
        says: [unreadOf('shop')],
      },
    ],
  }
}

/**
 * A manifest file that reads as data and whose only key is not a page's.
 */
function routelessText(key: string): string {
  return `globalThis.__RSC_MANIFEST=(globalThis.__RSC_MANIFEST||{});globalThis.__RSC_MANIFEST["${key}"]={"entryCSSFiles":{}};`
}

/**
 * Makes a build of a route read whole beside `/shop`, which `doctor` is then done to.
 */
function beside(doctor: (project: Project) => void): SignRow['make'] {
  return async (shape) => {
    const project = await nextBuild({ shape, routes: [goodRoute(), routeListing('shop', [])] })
    doctor(project)
    return project
  }
}

/**
 * Files that read as data and give no route, beside a route read whole.
 */
export function routelessRows(): Record<string, SignRows> {
  return {
    g: [
      {
        name: 'g, a page’s file whose key is not a page’s',
        make: beside((project) => renameKey(project, 'shop')),
        says: [unreadOf('shop')],
      },
    ],
    h: [{ name: 'h, a handler’s file', make: beside(plantRouteHandlerManifest), says: [] }],
    l: [
      {
        name: 'l, a file of Next.js’s own route',
        make: beside((project) => {
          writeBuildFile(
            project,
            `server/app/_not-found/${MANIFEST}`,
            routelessText('/_not-found/pages'),
          )
        }),
        says: [],
      },
    ],
    m: [
      {
        name: 'm, a refused file and one whose key is not a page’s',
        make: beside((project) => {
          refuseManifest(project, 'shop')
          writeBuildFile(project, `server/app/about/${MANIFEST}`, routelessText('/about/pages'))
        }),
        says: [unreadOf('about', 'shop')],
      },
    ],
  }
}
