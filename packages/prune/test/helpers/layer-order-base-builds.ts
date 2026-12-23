/**
 * The builds that judging a stylesheet outside a route's layouts and page changes nothing for, and
 * what the check prints for each: the list the committed records in
 * `fixtures/layer-order-base.json` are of. The records were taken from the release before that
 * change by `support/record-layer-order-base.ts`, which uses these same builds. Not a test file and
 * registers no tests.
 */
import type { checkBuild, HookConfig } from '../../src/hook.ts'
import type { NaveOptions } from '../../src/options.ts'
import type { KeyShape } from './layer-order-next.ts'
import type { Recorded } from './layer-order-record.ts'
import type { Project } from './project.ts'

import { hookMetadata } from './build-output.ts'
import {
  CONSUMER_FILE,
  goodRoute,
  LAYERS_FILE,
  nextBuild,
  OPTIONS,
  OVERRIDES_FILE,
  PLAIN_FILE,
  routeListing,
  writeBuildFile,
} from './layer-order-next.ts'
import { recording } from './layer-order-record.ts'
import {
  BUILT_INS,
  builtOf,
  emptiedBuild,
  HANDLER_APP_FILES,
  PLAIN_CSS,
  refuseManifest,
  withoutRecord,
} from './layer-order-strict-synth-builds.ts'
import { buildRow, rowOf } from './layer-order-strict-synth.ts'
import { ATOMIC_CSS } from './project.ts'

/**
 * One build: how it is made, and what the check is run with beside the option.
 */
export interface BaseBuild {
  readonly config?: HookConfig
  readonly make: (shape: KeyShape) => Promise<Project>
  readonly options?: NaveOptions
}

/**
 * The rows of the whole-reading table with no entry outside the layouts and the page.
 */
const ROW_IDS = [
  'a',
  'b',
  'c',
  'e',
  'f',
  'f2',
  'g',
  'h',
  'i',
  'j',
  'k',
  'l',
  'm',
  'm2',
  'm3 missing',
  'm3 external',
]

const INVERTED = [OVERRIDES_FILE, LAYERS_FILE]

export const BASE_BUILDS: Readonly<Record<string, BaseBuild>> = {
  ...Object.fromEntries(
    ROW_IDS.map((id): [string, BaseBuild] => [
      `row ${id}`,
      { make: (shape) => buildRow(rowOf(id), shape) },
    ]),
  ),
  'every route in order': { make: (shape) => nextBuild({ shape, routes: [goodRoute()] }) },
  'an inverted route beside one that registers some layers': {
    make: (shape) =>
      nextBuild({
        shape,
        routes: [routeListing('a', INVERTED), routeListing('b', [CONSUMER_FILE])],
      }),
  },
  'an inverted route under experimental.inlineCss': {
    config: { isInlineCss: true },
    make: (shape) => nextBuild({ shape, routes: [routeListing('shop', INVERTED)] }),
  },
  'a manifest that cannot be read': {
    make: async (shape) => {
      const project = await nextBuild({ shape, routes: [goodRoute()] })
      refuseManifest(project, 'shop')
      return project
    },
  },
  'lists that read as empty, with atoms': {
    make: (shape) => emptiedBuild(shape, [goodRoute(), ...BUILT_INS()]),
  },
  'the Pages Router alone': {
    make: async (shape) => {
      const page = 'pages/index.tsx'
      const project = await builtOf({
        files: { [page]: HANDLER_APP_FILES[page]! },
        routes: [],
        shape,
      })
      writeBuildFile(project, 'server/pages-manifest.json', '{"/":"pages/index.js"}\n')
      return project
    },
  },
  'no record, with atoms': { make: (shape) => withoutRecord(shape, [goodRoute()], ATOMIC_CSS) },
  'no record and no atom, some layers': {
    make: (shape) =>
      withoutRecord(shape, [routeListing('shop', [OVERRIDES_FILE, CONSUMER_FILE])], PLAIN_CSS),
  },
  'no record and no atom, inverted': {
    make: (shape) => withoutRecord(shape, [routeListing('shop', INVERTED)], PLAIN_CSS),
  },
  'no record and no CSS of Nave': {
    make: (shape) =>
      withoutRecord(shape, [routeListing('shop', []), routeListing('p', [PLAIN_FILE])], PLAIN_CSS),
  },
  'options other than the recorded ones': {
    options: { keep: ['block'] },
    make: (shape) => nextBuild({ shape, routes: [goodRoute()] }),
  },
}

/**
 * The two values of the option, as the build check is given them.
 */
export const BASE_VALUES: Readonly<Record<string, HookConfig>> = {
  default: {},
  'opt-in': { uncheckedLayerOrder: 'error' },
}

/**
 * What a run printed, with the project's own directory named the same on every machine.
 */
function portable(recorded: Recorded, project: Project): Recorded {
  const text = JSON.stringify(recorded).replaceAll(
    JSON.stringify(project.dir).slice(1, -1),
    '<app>',
  )
  return JSON.parse(text) as Recorded
}

/**
 * What `run`, a build check, prints for a build under one value of the option.
 */
export async function recordOfBuild(
  run: typeof checkBuild,
  build: BaseBuild,
  shape: KeyShape,
  value: HookConfig,
): Promise<Recorded> {
  const project = await build.make(shape)
  const { config, options = OPTIONS } = build
  const recorded = await recording(() =>
    run(hookMetadata(project), options, { ...config, ...value }),
  )
  return portable(recorded, project)
}
