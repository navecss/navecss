/**
 * The printed texts of the layer order check on Next.js, frozen: every text the check prints today
 * keeps its bytes whatever the opt-in adds, and each text the opt-in stops the build with is its
 * warning with the stated insertions, or is one of the four written new. The frozen copies below
 * are written out here as templates, never produced from the source.
 */
import { describe, expect, it } from 'vitest'

import {
  NEXT_INLINE_CSS_STOP,
  nextExternalImportStop,
  nextMissingFileStop,
  nextNoManifestStop,
  nextOtherEntryStop,
  nextSomeLayersStop,
  nextUnreadableManifestStop,
  nextUnreadableVersionStop,
} from '../src/layer-order-stops.ts'
import {
  nextExternalImport,
  nextInversion,
  nextMissingFile,
  nextOtherEntry,
  nextSomeLayers,
  nextUnreadableManifest,
  nextUnreadableVersion,
} from '../src/layer-order-texts.ts'
import { stopLine } from '../src/texts.ts'

const PRUNE = 'https://github.com/navecss/navecss/tree/main/packages/prune#layer-order'
const NEXT_RECIPE =
  'https://github.com/navecss/navecss/tree/main/packages/core#layer-order-on-nextjs'

const ROUTE = '/sentinel-route'
const SHEET = 'static/sentinel/sheet.css'
const LAYER = 'sentinel.layer'
const CONDITION = '(min-width: 600px)'
const THREE = ['/a (one)', '/b (two)', '/c (three)']
const ONE = ['/only (single)']
const FILES_TWO = [
  'server/app/a/page_client-reference-manifest.js',
  'server/app/b/page_client-reference-manifest.js',
]
const FILES_ONE = ['server/app/a/page_client-reference-manifest.js']
const DIST = '.sentinel-dist'
const VERSION = '99.88.77-sentinel'

/**
 * The sentence the warnings carry that the opt-in makes false, and the one that replaces it.
 */
const NOT_DOCUMENTED =
  "Next.js does not document the files that list a route's stylesheets, so the build stops only on a list it read whole."
const CHECKS_WHOLE =
  "Next.js does not document the files that list an App Router route's stylesheets, so the build checks the order only on a list it read whole."
const STOPS = "with uncheckedLayerOrder: 'error', the build stops because"

/**
 * The routes of one text, singular or plural.
 */
function routes(list: readonly string[]): string {
  return `${list.length} App Router ${list.length === 1 ? 'route' : 'routes'}: ${list.join(', ')}`
}

/**
 * The frozen templates of the warnings and the inversion, as the guard's printed texts state them.
 */
const FROZEN = {
  inversion: (layout: string, conditions: readonly string[]): string =>
    `withNave(): the layers on route ${ROUTE} are out of Nave's order: @layer ${LAYER} is registered in ${SHEET} before Nave's layers are.${
      conditions.length === 0
        ? ''
        : ` It is registered under ${conditions.join(' and ')}, and the build counts it whether or not ${conditions.length === 1 ? 'that holds' : 'those hold'} where the page is viewed; the same fix clears it.`
    } Make @navecss/core/layers, or a stylesheet that opens with @import url('@navecss/core/layers');, the first import of ${layout}. An inline <style> does not fix this: on the App Router, Next.js places its stylesheets ahead of it. Or open each stylesheet of yours that declares @layer ${LAYER} with @import url('@navecss/core/layers');. See "Layer order on Next.js" in the @navecss/core README: ${NEXT_RECIPE}`,
  someLayers: (list: readonly string[]): string =>
    `withNave(): the layer order was not checked on ${routes(list)}. Their stylesheets, as Next.js lists them, register some of Nave's seven layers and not all, and a list like that may not be whole. ${NOT_DOCUMENTED} Make @navecss/core/layers the first import of each one's root layout: the order then holds, and the build checks it. See "Layer order" in the @navecss/prune README: ${PRUNE}`,
  otherEntry: (list: readonly string[]): string =>
    `withNave(): the layer order was not checked on ${routes(list)}. Each entry beside a route is neither a layout nor the page, and has a stylesheet that registers one of Nave's layers (a bare @layer tokens or @layer components counts). The layouts above that entry, if any, do not register all seven first, outside any condition, so the order can depend on where Next.js links that stylesheet, which the build cannot read. Make @navecss/core/layers the first import of each route's root layout. If the entry is above the root layout, as app/template is above app/(shop)/layout, open that stylesheet with @import url('@navecss/core/layers'); too. The stylesheet then cannot change the order, and the build checks the route. See "Layer order" in the @navecss/prune README: ${PRUNE}`,
  externalImport: (list: readonly string[]): string =>
    `withNave(): the layer order was not checked on ${routes(list)}. Each imports a stylesheet from another site with an @import ahead of Nave's layers, if the route uses them at all, and the build cannot read which layers that stylesheet declares. Next.js can move such an @import above @navecss/core/layers and the order statement, whatever order your CSS writes them in. Load that stylesheet with <link rel="stylesheet" href="..."> in the root layout's <head> instead of the @import: Next.js renders it after its own stylesheets, and the build then checks the route. See "Layer order on Next.js" in the @navecss/core README: ${NEXT_RECIPE}`,
  missingFile: (list: readonly string[], dist: string): string =>
    `withNave(): the layer order was not checked on ${routes(list)}. Next.js lists a stylesheet for each that is not in ${dist}, ahead of Nave's layers if the route uses them at all, so the build cannot read the order past it. ${NOT_DOCUMENTED} Run next build again, and if this repeats, report it to @navecss/prune with this output and your Next.js version. See "Layer order" in the @navecss/prune README: ${PRUNE}`,
  unreadableManifest: (files: readonly string[], dist: string, version: string): string =>
    `withNave(): the layer order was not checked on the App Router routes in ${files.length} ${files.length === 1 ? 'file' : 'files'} under ${dist} that the build could not read: ${files.join(', ')}. ${NOT_DOCUMENTED} Report it to @navecss/prune with this output: this build ran Next.js ${version}. Nothing checks the order on those routes: keep @navecss/core/layers the first import of each root layout. See "Layer order" in the @navecss/prune README: ${PRUNE}`,
  unreadableVersion: (version: string): string =>
    `withNave(): this build's CSS holds Nave's atoms, and no App Router route's stylesheets, as the App Router lists them, register all seven of Nave's layers, so the order was checked on no App Router route. If only your Pages Router loads Nave's CSS, and no App Router route does, this is expected and there is nothing to report. Otherwise, the layer order could not be read for Next.js ${version}: the lists of each App Router route's stylesheets are not documented, and a Next.js release can change them. Report it to @navecss/prune with this output. Until a release of @navecss/prune reads this version, nothing checks the order: keep @navecss/core/layers the first import of your root layout. See "Layer order" in the @navecss/prune README: ${PRUNE}`,
  stopLine: (count: number): string =>
    `Nave stopped the build: ${count} ${count === 1 ? 'problem' : 'problems'}, listed above.`,
}

/**
 * The frozen texts written new for the opt-in, from the construction's own bytes.
 */
const NEW = {
  unreadableVersion: (version: string): string =>
    `withNave(): ${STOPS} the order was checked on no App Router route: this build's CSS holds Nave's atoms, and no App Router route's stylesheets, as the App Router lists them, register all seven of Nave's layers. If the build also stopped on App Router files it could not read, start there: the routes in them were not read at all. If only your Pages Router loads Nave's CSS, and no App Router route does, import @navecss/core/layers first in each App Router root layout: every App Router page then registers all seven, and this stop no longer applies. Otherwise, the layer order could not be read for Next.js ${version}: the lists of each App Router route's stylesheets are not documented, and a Next.js release can change them. Report it to @navecss/prune with this output. Until a release of @navecss/prune reads this version, builds on it stop here; uncheckedLayerOrder: 'warn' lets them pass with this as a warning, and nothing then checks the order: keep @navecss/core/layers the first import of each App Router root layout. See "Layer order" in the @navecss/prune README: ${PRUNE}`,
  inlineCss: `withNave(): ${STOPS} the layer order was not checked on any App Router route: this config sets experimental.inlineCss, and with it the check does not run. The check is built for the stylesheets the App Router links, and with this option, which Next.js marks experimental, Next.js writes their CSS into the page inside <style> instead of linking them. Remove experimental.inlineCss, or set uncheckedLayerOrder: 'warn', under which the check does not run and prints nothing. See "Layer order" in the @navecss/prune README: ${PRUNE}`,
  noManifest: (version: string): string =>
    `withNave(): ${STOPS} the layer order was not checked on any App Router route: your App Router has pages, and the build wrote none of the files in which Next.js lists their stylesheets where this package looks for them. ${CHECKS_WHOLE} Report it to @navecss/prune with this output: this build ran Next.js ${version}. Until a release of @navecss/prune finds those files, builds on Next.js ${version} stop here; uncheckedLayerOrder: 'warn' lets them pass, and nothing then checks the order: keep @navecss/core/layers the first import of each App Router root layout. See "Layer order" in the @navecss/prune README: ${PRUNE}`,
}

describe('AC-layer-order-strict-03: every text the check prints today keeps its bytes', () => {
  it.each([
    ['unconditional, the root layout', 'app/layout', [] as string[]],
    ['conditional, a group layout', 'app/(shop)/layout', [CONDITION]],
    ['two conditions', 'app/layout', [CONDITION, '(prefers-color-scheme: dark)']],
  ])(
    'AC-layer-order-strict-03: nextInversion, %s, is the frozen text',
    (_name, layout, conditions) => {
      expect(
        nextInversion({ route: ROUTE, stylesheet: SHEET, layer: LAYER, layout, conditions }),
      ).toBe(FROZEN.inversion(layout, conditions))
    },
  )

  it.each([
    ['one route', ONE],
    ['three routes', THREE],
  ])(
    'AC-layer-order-strict-03: the four per-reason warnings with %s are the frozen texts',
    (_name, list) => {
      expect(nextSomeLayers(list)).toBe(FROZEN.someLayers(list))
      expect(nextOtherEntry(list)).toBe(FROZEN.otherEntry(list))
      expect(nextExternalImport(list)).toBe(FROZEN.externalImport(list))
      expect(nextMissingFile(list, DIST)).toBe(FROZEN.missingFile(list, DIST))
    },
  )

  it.each([
    ['one file', FILES_ONE],
    ['two files', FILES_TWO],
  ])(
    'AC-layer-order-strict-03: nextUnreadableManifest with %s is the frozen text',
    (_name, files) => {
      expect(nextUnreadableManifest(files, DIST, VERSION)).toBe(
        FROZEN.unreadableManifest(files, DIST, VERSION),
      )
    },
  )

  it('AC-layer-order-strict-03: nextUnreadableVersion is the frozen text', () => {
    expect(nextUnreadableVersion(VERSION)).toBe(FROZEN.unreadableVersion(VERSION))
  })

  it.each([1, 3])(
    'AC-layer-order-strict-03: the stop line with a count of %i is the frozen text',
    (count) => {
      expect(stopLine(count)).toBe(FROZEN.stopLine(count))
    },
  )

  it('AC-layer-order-strict-03: control, a text with one sentence appended that names the option is not the frozen one', () => {
    const changed = `${nextSomeLayers(ONE)} Set uncheckedLayerOrder to 'error' to stop the build.`

    expect(changed).not.toBe(FROZEN.someLayers(ONE))
    for (const text of [nextSomeLayers(ONE), nextOtherEntry(ONE), nextUnreadableVersion(VERSION)]) {
      expect(text).not.toContain('uncheckedLayerOrder')
    }
  })
})

/**
 * The text of the warning of one reason, with the opt-in's opening put in after `withNave(): ` and
 * the sentence the opt-in makes false replaced.
 */
function constructed(warning: string): string {
  return warning
    .replace(/^withNave\(\): /u, () => `withNave(): ${STOPS} `)
    .replace(NOT_DOCUMENTED, () => CHECKS_WHOLE)
}

describe('AC-layer-order-strict-27: each stop text is its warning by the construction rule, or one of the four written new', () => {
  it.each([
    ['one route', ONE],
    ['three routes', THREE],
  ])(
    'AC-layer-order-strict-27: nextSomeLayersStop and nextExternalImportStop with %s are their warnings with the opening inserted and nothing else',
    (_name, list) => {
      expect(nextSomeLayersStop(list)).toBe(constructed(nextSomeLayers(list)))
      expect(nextExternalImportStop(list)).toBe(constructed(nextExternalImport(list)))
    },
  )

  it.each([
    ['one route', ONE],
    ['three routes', THREE],
  ])(
    'AC-layer-order-strict-27: nextOtherEntryStop with %s is the construction and nothing else, with no sentence on CSS Modules',
    (_name, list) => {
      expect(nextOtherEntryStop(list)).toBe(constructed(nextOtherEntry(list)))
      expect(nextOtherEntryStop(list)).not.toContain('CSS Module')
    },
  )

  it('AC-layer-order-strict-27: nextMissingFileStop adds the meanwhile sentence before See and nothing else', () => {
    const meanwhile =
      "Meanwhile, uncheckedLayerOrder: 'warn' lets the build pass with this as a warning. "
    const base = constructed(nextMissingFile(THREE, DIST))
    const expected = base.replace('See "Layer order"', () => `${meanwhile}See "Layer order"`)

    expect(nextMissingFileStop(THREE, DIST)).toBe(expected)
    expect(expected).not.toBe(base)
  })

  it.each([
    ['one file', FILES_ONE],
    ['two files', FILES_TWO],
  ])(
    'AC-layer-order-strict-27: nextUnreadableManifestStop with %s replaces the count clause and the tail and nothing else',
    (_name, files) => {
      const until = `Until a release of @navecss/prune reads files like these, builds on Next.js ${VERSION} stop here; uncheckedLayerOrder: 'warn' lets them pass with this as a warning, and nothing then checks the order on those routes: keep @navecss/core/layers the first import of each App Router root layout.`
      const base = constructed(nextUnreadableManifest(files, DIST, VERSION))
      const expected = base
        .replace('that the build could not read', () => 'from which the build could read no route')
        .replace(
          'Nothing checks the order on those routes: keep @navecss/core/layers the first import of each root layout.',
          () => until,
        )

      expect(nextUnreadableManifestStop(files, DIST, VERSION)).toBe(expected)
      expect(expected).toContain('from which the build could read no route')
      expect(expected).not.toContain('that the build could not read')
    },
  )

  it('AC-layer-order-strict-27: the three texts written new are the frozen bytes with the slots filled', () => {
    expect(nextUnreadableVersionStop(VERSION)).toBe(NEW.unreadableVersion(VERSION))
    expect(NEXT_INLINE_CSS_STOP).toBe(NEW.inlineCss)
    expect(nextNoManifestStop(VERSION)).toBe(NEW.noManifest(VERSION))
  })

  const ALL: readonly (readonly [string, string, readonly string[]])[] = [
    ['nextSomeLayersStop', nextSomeLayersStop(THREE), THREE],
    ['nextOtherEntryStop', nextOtherEntryStop(THREE), THREE],
    ['nextExternalImportStop', nextExternalImportStop(THREE), THREE],
    ['nextMissingFileStop', nextMissingFileStop(THREE, DIST), [...THREE, DIST]],
    [
      'nextUnreadableManifestStop',
      nextUnreadableManifestStop(FILES_TWO, DIST, VERSION),
      [...FILES_TWO, DIST, VERSION],
    ],
    ['nextUnreadableVersionStop', nextUnreadableVersionStop(VERSION), [VERSION]],
    ['NEXT_INLINE_CSS_STOP', NEXT_INLINE_CSS_STOP, []],
    ['nextNoManifestStop', nextNoManifestStop(VERSION), [VERSION]],
  ]

  it.each(ALL)(
    'AC-layer-order-strict-27: %s opens with the prefix and the option’s clause, holds every slot and no unfilled one',
    (_name, text, slots) => {
      expect(
        text.startsWith(`withNave(): ${STOPS} the layer order was not checked on `) ||
          text.startsWith(`withNave(): ${STOPS} the order was checked on no`),
      ).toBe(true)
      for (const slot of slots) expect(text).toContain(slot)
      expect(text).not.toMatch(/undefined|\$\{/u)
      expect(text).not.toMatch(/out of Nave's order|is inverted|inverted/u)
    },
  )

  it('AC-layer-order-strict-27: the five stops with no fix in the app name uncheckedLayerOrder warn as the way out, and the three whose fix is in the app do not', () => {
    const WAY_OUT = "uncheckedLayerOrder: 'warn'"
    const named = ALL.filter(([, text]) => text.includes(WAY_OUT)).map(([name]) => name)

    expect(named).toEqual([
      'nextMissingFileStop',
      'nextUnreadableManifestStop',
      'nextUnreadableVersionStop',
      'NEXT_INLINE_CSS_STOP',
      'nextNoManifestStop',
    ])
    for (const text of [
      nextSomeLayersStop(ONE),
      nextOtherEntryStop(ONE),
      nextExternalImportStop(ONE),
    ]) {
      expect(text).not.toContain("'warn'")
    }
  })

  it('AC-layer-order-strict-27: the build-level stop carries the fix for a Pages Router only app and the version, and the two report stops carry the version', () => {
    const version = nextUnreadableVersionStop(VERSION)

    expect(version).toContain(
      'import @navecss/core/layers first in each App Router root layout: every App Router page then registers all seven',
    )
    expect(version).toContain(`Next.js ${VERSION}`)
    for (const text of [
      nextNoManifestStop(VERSION),
      nextUnreadableManifestStop(FILES_ONE, DIST, VERSION),
    ]) {
      expect(text).toContain(
        `Report it to @navecss/prune with this output: this build ran Next.js ${VERSION}`,
      )
    }
  })

  it('AC-layer-order-strict-27: each per-reason stop carries the fix phrase its warning does and no other reason’s', () => {
    const FIXES = {
      some: "the first import of each one's root layout",
      other: "the first import of each route's root layout",
      external: '<link rel="stylesheet"',
      missing: 'Run next build again',
    } as const
    const stops = {
      some: nextSomeLayersStop(ONE),
      other: nextOtherEntryStop(ONE),
      external: nextExternalImportStop(ONE),
      missing: nextMissingFileStop(ONE, DIST),
    }
    for (const [own, text] of Object.entries(stops)) {
      for (const [name, fix] of Object.entries(FIXES)) {
        expect(text.includes(fix), `the ${own} stop, fix of ${name}`).toBe(name === own)
      }
    }
  })

  it('AC-layer-order-strict-27: control, a stop with one sentence more, without the opening, or without its fix is not the construction', () => {
    const real = nextSomeLayersStop(ONE)

    expect(`${real} One more sentence.`).not.toBe(constructed(nextSomeLayers(ONE)))
    expect(nextSomeLayers(ONE)).not.toBe(real)
    expect(real.replace("the first import of each one's root layout", () => '')).not.toBe(real)
    expect(real.replace(STOPS, () => 'the build was not stopped by anything because')).not.toBe(
      real,
    )
  })
})
