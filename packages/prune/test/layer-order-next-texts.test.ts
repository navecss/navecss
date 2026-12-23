/**
 * The printed texts of the Next.js layer order check: each names its slots, offers only the fixes
 * that work on the App Router, and carries the condition clause only when the offending
 * registration sits under a condition.
 */
import { afterAll, describe, expect, it } from 'vitest'

import {
  nextExternalImport,
  nextInversion,
  nextMissingFile,
  nextOtherEntry,
  nextSomeLayers,
  nextUnreadableManifest,
  nextUnreadableVersion,
} from '../src/layer-order-texts.ts'
import { loadVariant, removeVariants } from './layer-order-next-variant.ts'

afterAll(removeVariants)

const ROUTE = '/sentinel-route'
const SHEET = 'static/sentinel/sheet.css'
const LAYER = 'sentinel.layer'
const CONDITION = '(min-width: 600px)'
const LAYOUTS = ['app/layout', 'app/(shop)/layout']
const CLAUSE = /registered under/u
const README_PRUNE = 'https://github.com/navecss/navecss/tree/main/packages/prune#layer-order'
const README_NEXT =
  'https://github.com/navecss/navecss/tree/main/packages/core#layer-order-on-nextjs'
const THREE = ['/a (one)', '/b (two)', '/c (three)']
const ONE = ['/only (single)']
const DIST = '.sentinel-dist'
const VERSION = '99.88.77-sentinel'

const PER_REASON: readonly {
  readonly name: 'nextExternalImport' | 'nextMissingFile' | 'nextOtherEntry' | 'nextSomeLayers'
  readonly text: (routes: readonly string[]) => string
}[] = [
  { name: 'nextSomeLayers', text: (routes) => nextSomeLayers(routes) },
  { name: 'nextOtherEntry', text: (routes) => nextOtherEntry(routes) },
  { name: 'nextExternalImport', text: (routes) => nextExternalImport(routes) },
  { name: 'nextMissingFile', text: (routes) => nextMissingFile(routes, DIST) },
]

/**
 * The fix each warning prints, as a phrase only that warning holds.
 */
const FIXES = {
  nextSomeLayers: "the first import of each one's root layout",
  nextOtherEntry: "the first import of each route's root layout",
  nextExternalImport: '<link rel="stylesheet"',
  nextMissingFile: 'Run next build again',
  nextUnreadableVersion: 'the first import of your root layout',
} as const

function inversion(layout: string, conditions: readonly string[]): string {
  return nextInversion({ route: ROUTE, stylesheet: SHEET, layer: LAYER, layout, conditions })
}

describe('AC-layer-order-guard-32: nextInversion names its slots and the fixes that work on the App Router', () => {
  it.each(LAYOUTS)(
    'AC-layer-order-guard-32: every slot appears, with layout %s and with or without a condition',
    (layout) => {
      for (const text of [inversion(layout, []), inversion(layout, [CONDITION])]) {
        for (const slot of [ROUTE, SHEET, LAYER, layout]) expect(text).toContain(slot)
      }
      expect(inversion(layout, [CONDITION])).toContain(CONDITION)
    },
  )

  it('AC-layer-order-guard-32: the layer comes before the stylesheet', () => {
    const text = inversion('app/layout', [])

    expect(text.indexOf(LAYER)).toBeGreaterThan(-1)
    expect(text.indexOf(LAYER)).toBeLessThan(text.indexOf(SHEET))
  })

  it('AC-layer-order-guard-32: it names the root layout fix, the restating @import, and says an inline <style> does not fix it', () => {
    const text = inversion('app/(shop)/layout', [])

    expect(text).toContain('the first import of app/(shop)/layout')
    expect(text).toContain("@import url('@navecss/core/layers');")
    expect(text).toMatch(/inline <style> does not fix this/u)
    expect(text).toContain(README_NEXT)
  })

  it('AC-layer-order-guard-32: control, a slot left unfilled prints as undefined, so the slot check bites', () => {
    const text = nextInversion({
      route: ROUTE,
      stylesheet: SHEET,
      layer: LAYER,
      layout: undefined as unknown as string,
      conditions: [],
    })

    expect(text).toContain('undefined')
    expect(inversion('app/layout', [CONDITION])).not.toMatch(/undefined|\$\{/u)
  })
})

describe('AC-layer-order-guard-32: the four per-reason Next warnings', () => {
  it.each(PER_REASON)(
    'AC-layer-order-guard-32: $name with three routes is one message listing all three with the plural noun',
    ({ text }) => {
      const printed = text(THREE)

      expect(printed).toContain('3 App Router routes: /a (one), /b (two), /c (three)')
      expect(printed).not.toMatch(/undefined|\$\{/u)
    },
  )

  it.each(PER_REASON)(
    'AC-layer-order-guard-32: $name with one route uses the singular noun',
    ({ text }) => {
      const printed = text(ONE)

      expect(printed).toContain('1 App Router route: /only (single)')
      expect(printed).not.toContain('1 App Router routes')
    },
  )

  it.each(PER_REASON)(
    'AC-layer-order-guard-32: $name carries its own fix and its README link',
    ({ name, text }) => {
      const printed = text(ONE)

      expect(printed).toContain(FIXES[name])
      const link = name === 'nextExternalImport' ? README_NEXT : README_PRUNE
      expect(printed).toContain(link)
    },
  )

  it('AC-layer-order-guard-32: nextMissingFile fills its dist slot and carries the report-it instruction', () => {
    const printed = nextMissingFile(ONE, DIST)

    expect(printed).toContain(DIST)
    expect(printed).toMatch(/report it to @navecss\/prune/u)
    expect(printed).toMatch(/Next\.js version/u)
  })

  it('AC-layer-order-guard-32: nextExternalImport lists each route with its URL, never offers the inline statement and never says to run next build again', () => {
    const printed = nextExternalImport(['/a (https://x.test/a.css)', '/b (https://x.test/b.css)'])

    expect(printed).toContain('/a (https://x.test/a.css), /b (https://x.test/b.css)')
    expect(printed).not.toContain('<style')
    expect(printed).not.toMatch(/next build/iu)
  })

  it('AC-layer-order-guard-32: none of the five Next texts offers the inline statement', () => {
    const all = [...PER_REASON.map(({ text }) => text(THREE)), nextUnreadableVersion(VERSION)]

    for (const printed of all) expect(printed).not.toContain('<style')
  })

  it('AC-layer-order-guard-32: control, each fix appears in its own warning only, so the four fixes are pairwise different', () => {
    const texts: Record<string, string> = {
      ...Object.fromEntries(PER_REASON.map(({ name, text }) => [name, text(THREE)])),
      nextUnreadableVersion: nextUnreadableVersion(VERSION),
    }

    for (const [owner, fix] of Object.entries(FIXES)) {
      for (const [name, printed] of Object.entries(texts)) {
        expect(printed.includes(fix), `${name} holds the fix of ${owner}`).toBe(name === owner)
      }
    }
  })
})

describe('AC-layer-order-guard-32: nextUnreadableVersion', () => {
  it('AC-layer-order-guard-32: it holds the version slot once, lists no route and says nothing checks the order', () => {
    const printed = nextUnreadableVersion(VERSION)

    expect(printed.split(VERSION)).toHaveLength(2)
    expect(printed).not.toMatch(/App Router routes?:/u)
    expect(printed).toMatch(
      /Until a release of @navecss\/prune reads this version, nothing checks the order/u,
    )
  })

  it('AC-layer-order-guard-32: it carries the report-it instruction and its README link', () => {
    const printed = nextUnreadableVersion(VERSION)

    expect(printed).toMatch(/Report it to @navecss\/prune with this output/u)
    expect(printed).toContain(README_PRUNE)
    expect(printed).toContain(FIXES.nextUnreadableVersion)
  })
})

describe('AC-layer-order-guard-28: the Pages-Router-only case, in the build-level text', () => {
  it('AC-layer-order-guard-28: nextUnreadableVersion names the app whose Nave CSS only the Pages Router loads as expected, before the version', () => {
    const printed = nextUnreadableVersion(VERSION)

    expect(printed).toContain(
      "If only your Pages Router loads Nave's CSS, and no App Router route does, this is expected and there is nothing to report.",
    )
    expect(printed.indexOf('Pages Router')).toBeLessThan(printed.indexOf(VERSION))
    expect(printed).not.toMatch(/^withNave\(\): the layer order could not be read/u)
  })
})

describe('AC-layer-order-guard-15: nextExternalImport and nextMissingFile say Nave’s layers only of a route that uses them', () => {
  it('AC-layer-order-guard-15: nextExternalImport says Nave’s layers only of a route that uses them', () => {
    expect(nextExternalImport(ONE)).toContain(
      "ahead of Nave's layers, if the route uses them at all,",
    )
  })

  it('AC-layer-order-guard-15: nextMissingFile says Nave’s layers only of a route that uses them', () => {
    expect(nextMissingFile(ONE, DIST)).toContain(
      "ahead of Nave's layers if the route uses them at all,",
    )
  })
})

describe('AC-layer-order-guard-40: the condition clause, in the Next message', () => {
  it.each([
    ['a', ['(min-width: 600px)']],
    ['b', ['(display: grid)']],
    ['c', ['(min-width: 0px)']],
    ['d', ['print']],
    ['h', ['print']],
  ])(
    'AC-layer-order-guard-40: row %s holds the clause with the condition as written',
    (_row, conditions) => {
      const text = inversion('app/layout', conditions)

      expect(text).toMatch(CLAUSE)
      expect(text).toContain(`registered under ${conditions[0]}, and the build counts it`)
      expect(text).toContain('that holds where the page is viewed')
    },
  )

  it('AC-layer-order-guard-40: row e holds both preludes, outermost first', () => {
    const text = inversion('app/layout', ['screen', '(display: grid)'])

    expect(text).toContain('registered under screen and (display: grid)')
    expect(text).toContain('those hold where the page is viewed')
  })

  it.each(['f', 'g'])('AC-layer-order-guard-40: row %s, with no condition, holds no clause', () => {
    const text = inversion('app/layout', [])

    expect(text).not.toMatch(CLAUSE)
    expect(text).not.toContain('the build counts it')
  })

  it('AC-layer-order-guard-40: the clause is the only difference a condition makes', () => {
    const plain = inversion('app/layout', [])
    const conditional = inversion('app/layout', [CONDITION])

    expect(conditional).not.toBe(plain)
    expect(conditional.replace(/ It is registered under .*?; the same fix clears it\./u, '')).toBe(
      plain,
    )
  })
})

describe('AC-layer-order-guard-40: M-always and M-never on the Next message', () => {
  it('AC-layer-order-guard-40: M-always (a clause on every inversion) reds rows f and g', async () => {
    const mutant = await loadVariant({
      'layer-order-texts': [
        ["if (conditions.length === 0) return ''", "if (conditions.length === -1) return ''"],
      ],
    })
    const real = inversion('app/layout', [])
    const changed = mutant.nextInversion({
      route: ROUTE,
      stylesheet: SHEET,
      layer: LAYER,
      layout: 'app/layout',
      conditions: [],
    })

    expect(changed).not.toBe(real)
    expect(changed).toMatch(CLAUSE)
    // The mutant leaves the conditional rows as they are.
    expect(
      mutant.nextInversion({
        route: ROUTE,
        stylesheet: SHEET,
        layer: LAYER,
        layout: 'app/layout',
        conditions: [CONDITION],
      }),
    ).toBe(inversion('app/layout', [CONDITION]))
  })

  it('AC-layer-order-guard-40: M-never (no clause on any inversion) reds rows a to e and h', async () => {
    const mutant = await loadVariant({
      'layer-order-texts': [
        ["if (conditions.length === 0) return ''", "if (conditions.length >= 0) return ''"],
      ],
    })

    for (const conditions of [[CONDITION], ['print'], ['screen', '(display: grid)']]) {
      const changed = mutant.nextInversion({
        route: ROUTE,
        stylesheet: SHEET,
        layer: LAYER,
        layout: 'app/layout',
        conditions,
      })
      expect(changed).not.toMatch(CLAUSE)
      expect(changed).not.toBe(inversion('app/layout', conditions))
    }
    expect(
      mutant.nextInversion({
        route: ROUTE,
        stylesheet: SHEET,
        layer: LAYER,
        layout: 'app/layout',
        conditions: [],
      }),
    ).toBe(inversion('app/layout', []))
  })
})

describe('AC-layer-order-guard-32: the warning of the manifest files the build could not read', () => {
  const FILE = 'server/app/shop/page_client-reference-manifest.js'
  const OTHER = 'server/app/ok/page_client-reference-manifest.js'

  it('prints exactly the text for one file', () => {
    expect(nextUnreadableManifest([FILE], '.next', '16.5.1')).toBe(
      `withNave(): the layer order was not checked on the App Router routes in 1 file under .next from which the build could read no route: ${FILE}. Next.js does not document the files that list a route's stylesheets, so the build stops only on a list it read whole. Report it to @navecss/prune with this output: this build ran Next.js 16.5.1. Nothing checks the order on those routes: keep @navecss/core/layers the first import of each root layout. See "Layer order" in the @navecss/prune README: ${README_PRUNE}`,
    )
  })

  it('lists every file once, with the plural noun and the directory', () => {
    const text = nextUnreadableManifest([FILE, OTHER], DIST, VERSION)

    expect(text).toContain(
      `in 2 files under ${DIST} from which the build could read no route: ${FILE}, ${OTHER}.`,
    )
    expect(text.split(FILE)).toHaveLength(2)
    expect(text.split(VERSION)).toHaveLength(2)
    expect(text).not.toMatch(/undefined|\$\{/u)
  })

  it('never says to run the build again, to restate the layers or to add an inline <style>', () => {
    const text = nextUnreadableManifest([FILE], DIST, VERSION)

    expect(text).not.toMatch(/again|rebuild|next build|inline|<style>/iu)
    expect(text).not.toContain("@import url('@navecss/core/layers')")
    expect(text).toContain('Report it to @navecss/prune')
  })

  it('opens as the per-reason warnings do, so the build-level text rows still match it', () => {
    expect(nextUnreadableManifest([FILE], DIST, VERSION)).toMatch(
      /^withNave\(\): the layer order was not checked on /u,
    )
  })
})
