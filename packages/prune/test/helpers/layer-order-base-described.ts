/**
 * The second list beside `layer-order-base-builds.ts` and `layer-order-base-apps.ts`: every other
 * layer order fixture of these tests, each with the rule that describes it or the recorded build it
 * is of the same kind as. `layer-order-base-inventory.ts` finds the fixtures. Not a test file and
 * registers no tests.
 */
/**
 * What changes a build's output, by the build it describes. `judged`: a route with a stylesheet
 * outside its layouts and page. `fix`: the text of that route's listing. `page manifest`: an App
 * Router with no manifest of a page. `no route`: a page's manifest that names no page of the
 * project. `list shape`: a manifest whose stylesheet lists are in a shape the check does not read.
 * `linked entry`: a page, layout or other entry file that is a symbolic link to a file, or is in a
 * folder that is a symbolic link. `no CSS of Nave`: an app whose Pages Router loads Nave's CSS, and
 * whose record can say that the App Router loads none of it.
 */
export type Rule =
  'fix' | 'judged' | 'linked entry' | 'list shape' | 'no CSS of Nave' | 'no route' | 'page manifest'

export interface Described {
  readonly by?: readonly Rule[]
  /**
   * The recorded builds or apps that the fixtures no rule describes are of the same kind as.
   */
  readonly like?: readonly string[]
}

/**
 * The helpers that make an app or doctor a build, and the named apps, as `inventory` names them.
 */
const MAKERS: Readonly<Record<string, Described>> = {
  'app good': { like: ['good'] },
  'app bad': { like: ['bad'] },
  'app coreonly': { like: ['coreonly'] },
  'app group': { like: ['group'] },
  'app inline': { like: ['bad'] },
  'app jsfirst': { like: ['jsfirst'] },
  'app nested': { like: ['nested'] },
  'app other': { like: ['other'] },
  'app pagecss': { like: ['pagecss'] },
  'app prec': { like: ['bad'] },
  'app statement': { like: ['good'] },
  'app tokensfirst': { like: ['tokensfirst'] },
  'external import-behind-js-first': { like: ['good'] },
  'external import-first': { like: ['an external stylesheet ahead of the layers'] },
  'external link': { like: ['good'] },
  'external link-precedence': { like: ['good'] },
  'external statement-first': { like: ['good'] },
  'named g: out of order with some of the seven, then a missing file, and no entry to place': {
    like: ['row e', 'row b'],
  },
  'helper boundaryApp': { by: ['judged'] },
  'helper deleteAllManifests': { by: ['page manifest'] },
  'helper deleteOwnManifests': { by: ['page manifest'] },
  'helper deleteSheet': { like: ['row b', 'row m3 missing'] },
  'helper doctorManifests': { by: ['list shape'] },
  'helper emptiedBuild': { like: ['lists that read as empty, with atoms'] },
  'helper entryFiles': { by: ['judged', 'fix'] },
  'helper handlerApp': { by: ['page manifest'] },
  'helper lockManifest': { like: ['a manifest that cannot be read'] },
  'helper noRecordFiles': {
    like: [
      'no record and no CSS of Nave',
      'no record and no atom, inverted',
      'no record and no atom, some layers',
      'no record, with atoms',
    ],
  },
  'helper plantRouteHandlerManifest': { by: ['page manifest'] },
  'helper refuseManifest': { like: ['a manifest that cannot be read'] },
  'helper refuseRouteHandlerManifest': { by: ['page manifest'] },
  'helper renameKey': { by: ['no route'] },
  'helper renameOwnManifests': { by: ['page manifest'] },
  'helper rootBoundaryFiles': { by: ['judged'] },
  'helper shopFiles': { by: ['judged', 'fix'] },
  'helper sixRouteFiles': { like: ['an external stylesheet ahead of the layers', 'good'] },
  'helper withEntry': { by: ['judged'] },
  'helper withoutRecord': { like: ['no record, with atoms', 'no record and no atom, inverted'] },
  'helper writeGenerated': { by: ['judged'] },
  'helper writeHandlerApp': { by: ['page manifest'] },
  'helper writeMixed': { by: ['no CSS of Nave'] },
  'helper linkedLayoutBuild': { by: ['linked entry', 'no CSS of Nave'] },
  'helper mixedApp': { by: ['no CSS of Nave'] },
  'helper mixedBuild': { by: ['no CSS of Nave'] },
  'helper writeMixedFixed': { like: ['good'] },
  'helper writePagesOnly': { like: ['the Pages Router alone'] },
  'helper writeSomeLayers': { like: ['a route that registers some layers', 'good'] },
  'helper writeTwoRoots': { like: ['good'] },
}

/**
 * The test files that make builds of their own, each with how many calls make one: a build added
 * to a file changes its count, so it is described again.
 */
const FILES: Readonly<Record<string, Described>> = {
  'build/layer-order-default-folders.test.ts: 1 build': { by: ['linked entry'], like: ['good'] },
  'build/layer-order-default-pages-only-emptied.test.ts: 1 build': { by: ['no CSS of Nave'] },
  'build/layer-order-default-pages-only.test.ts: 1 build': { by: ['no CSS of Nave'] },
  'build/layer-order-default-signs.test.ts: 2 builds': {
    by: ['page manifest'],
    like: ['good', 'group', 'no record and no CSS of Nave'],
  },
  'build/layer-order-default-unchanged.test.ts: 1 build': { like: ['good', 'bad'] },
  'build/layer-order-next-builtins.test.ts: 3 builds': {
    by: ['judged'],
    like: ['good', 'boundaries with no CSS', 'bad'],
  },
  'build/layer-order-next-modes.test.ts: 6 builds': {
    like: ['bad', 'bad under experimental.inlineCss'],
  },
  'build/layer-order-next-output.test.ts: 1 build': {
    like: ['good', 'jsfirst', 'tokensfirst', 'coreonly', 'pagecss', 'nested', 'other'],
  },
  'build/layer-order-next-pages.test.ts: 2 builds': { by: ['no CSS of Nave'] },
  'build/layer-order-strict-line.test.ts: 2 builds': {
    like: ['an external stylesheet ahead of the layers', 'bad under experimental.inlineCss'],
  },
  'build/layer-order-strict-modes.test.ts: 3 builds': {
    like: [
      'good',
      'bad',
      'bad under experimental.inlineCss',
      'the Pages Router alone',
      'a route that registers some layers',
    ],
  },
  'build/layer-order-strict-options.test.ts: 4 builds': {
    by: ['judged', 'no CSS of Nave'],
    like: [
      'good',
      'a route that registers some layers',
      'an external stylesheet ahead of the layers',
    ],
  },
  'build/layer-order-strict-pages.test.ts: 2 builds': {
    by: ['page manifest', 'no CSS of Nave'],
    like: ['good', 'the Pages Router alone', 'a route that registers some layers'],
  },
  'build/layer-order-default-shared.test.ts: 1 build': { by: ['linked entry'] },
  'build/layer-order-default-shown.test.ts: 1 build': { by: ['linked entry'] },
  'build/linked-entries.test.ts: 1 build': { by: ['linked entry'], like: ['good'] },
  'build/linked-folders-dev.test.ts: 1 build': { by: ['linked entry'] },
  'build/linked-folders.test.ts: 1 build': { by: ['linked entry'], like: ['good'] },
  'chromium/layer-order-default-apps.test.ts: 1 build': { by: ['judged'] },
  'chromium/layer-order-default-boundaries.test.ts: 3 builds': { by: ['judged'], like: ['bad'] },
  'chromium/layer-order-default-fixes.test.ts: 5 builds': { by: ['judged', 'fix'] },
  'chromium/layer-order-default-linked.test.ts: 1 build': { by: ['linked entry'] },
  'chromium/layer-order-default-slots.test.ts: 2 builds': { by: ['judged'] },
  'chromium/layer-order-next-boundaries.test.ts: 4 builds': {
    by: ['judged'],
    like: ['good', 'bad'],
  },
  'chromium/layer-order-next-external.test.ts: 1 build': {
    like: ['an external stylesheet ahead of the layers', 'good'],
  },
  'chromium/layer-order-next-fixes.test.ts: 2 builds': {
    by: ['judged', 'fix'],
    like: ['bad', 'a route that registers some layers'],
  },
  'chromium/layer-order-next-matrix.test.ts: 6 builds': {
    by: ['list shape'],
    like: ['good', 'bad', 'group', 'nested', 'other'],
  },
  'chromium/layer-order-next-reader.test.ts: 1 build': {
    like: ['good', 'bad', 'jsfirst', 'tokensfirst', 'coreonly', 'pagecss', 'nested'],
  },
  'chromium/layer-order-next-routers.test.ts: 1 build': { like: ['bad', 'the Pages Router alone'] },
  'chromium/layer-order-strict-boundaries.test.ts: 2 builds': { by: ['judged'] },
  'chromium/layer-order-strict-routes.test.ts: 1 build': {
    by: ['judged', 'fix'],
    like: ['a route that registers some layers', 'an external stylesheet ahead of the layers'],
  },
  'layer-order-default-pages-only-mutants.test.ts: 2 builds': { by: ['no CSS of Nave'] },
  'layer-order-default-pages-only-record.test.ts: 4 builds': { by: ['no CSS of Nave'] },
  'layer-order-default-pages-only.test.ts: 4 builds': { by: ['no CSS of Nave'] },
  'layer-order-default-parity.test.ts: 8 builds': {
    by: ['judged', 'no route', 'page manifest'],
    like: ['an inverted route under experimental.inlineCss', 'no record and no atom, inverted'],
  },
  'layer-order-default-rows.test.ts: 2 builds': { by: ['judged'] },
  'layer-order-default-unchanged.test.ts: 1 build': { by: ['judged'] },
  'layer-order-next-build-level.test.ts: 13 builds': {
    by: ['list shape'],
    like: ['lists that read as empty, with atoms', 'row a', 'every route in order'],
  },
  'layer-order-next-edges.test.ts: 10 builds': { like: ['row a', 'row b', 'every route in order'] },
  'layer-order-next-mutants.test.ts: 4 builds': {
    by: ['judged'],
    like: ['row a', 'row b', 'row e'],
  },
  'layer-order-next-reading.test.ts: 12 builds': {
    by: ['judged'],
    like: ['row a', 'row b', 'row c', 'row e', 'row f2'],
  },
  'layer-order-next-reads.test.ts: 1 build': { like: ['every route in order'] },
  'layer-order-next-unread-files.test.ts: 10 builds': {
    by: ['page manifest'],
    like: ['a manifest that cannot be read'],
  },
  'layer-order-strict-line.test.ts: 18 builds': {
    by: ['judged', 'page manifest', 'list shape'],
    like: [
      'row a',
      'row b',
      'row e',
      'every route in order',
      'an inverted route under experimental.inlineCss',
      'no record and no atom, some layers',
    ],
  },
  'layer-order-strict-guard-15.test.ts: 8 builds': {
    by: ['judged'],
    like: ['row a', 'row b', 'row i'],
  },
  'layer-order-strict-synth-construction.test.ts: 12 builds': {
    by: ['judged', 'page manifest'],
    like: ['row a', 'row b', 'row e'],
  },
  'layer-order-strict-synth-handlers.test.ts: 15 builds': {
    by: ['page manifest'],
    like: ['every route in order'],
  },
  'layer-order-strict-synth-hook.test.ts: 15 builds': {
    by: ['page manifest', 'list shape'],
    like: [
      'an inverted route under experimental.inlineCss',
      'no record, with atoms',
      'no record and no atom, some layers',
      'options other than the recorded ones',
    ],
  },
  'layer-order-strict-synth-manifests.test.ts: 19 builds': {
    by: ['no route', 'list shape', 'page manifest'],
    like: ['a manifest that cannot be read', 'lists that read as empty, with atoms'],
  },
  'layer-order-strict-synth-mutants.test.ts: 12 builds': {
    by: ['judged', 'page manifest'],
    like: ['row a', 'row e', 'an inverted route beside one that registers some layers'],
  },
  'layer-order-strict-synth-options.test.ts: 2 builds': {
    like: ['every route in order', 'options other than the recorded ones'],
  },
  'layer-order-strict-synth-pass-mutants.test.ts: 4 builds': {
    by: ['judged'],
    like: ['row a', 'row e'],
  },
  'layer-order-strict-synth-rows.test.ts: 11 builds': {
    by: ['judged'],
    like: ['row a', 'row e', 'an inverted route beside one that registers some layers'],
  },
}

/**
 * The tables of builds where the check reads nothing from a page, each with how many calls make one.
 */
const TABLES: Readonly<Record<string, Described>> = {
  'helpers/layer-order-signs-compact.ts: 1 build': { by: ['list shape'] },
  'helpers/layer-order-signs-copies.ts: 1 build': { by: ['page manifest'] },
  'helpers/layer-order-signs-linked.ts: 1 build': { by: ['linked entry'] },
  'helpers/layer-order-signs-rows.ts: 5 builds': {
    by: ['no route', 'page manifest'],
    like: ['a manifest that cannot be read', 'lists that read as empty, with atoms'],
  },
  'helpers/layer-order-signs-shapes.ts: 1 build': {
    by: ['judged', 'list shape'],
    like: ['lists that read as empty, with atoms', 'every route in order'],
  },
}

/**
 * The second list.
 */
export const DESCRIBED: Readonly<Record<string, Described>> = { ...MAKERS, ...FILES, ...TABLES }
