/**
 * AC-layer-order-strict-03 (the Vite texts keep their bytes, compared with a frozen copy of the
 * templates) and AC-layer-order-strict-27 (the Vite failure texts: each is its warning with one
 * clause put after `nave: `, and the one written new is a frozen copy too). Every frozen template
 * below is written out literally and committed with the test: none is read from the source.
 */
import { describe, expect, it } from 'vitest'

import {
  viteInversion,
  viteNoPagesError,
  viteSomeLayers,
  viteSomeLayersError,
  viteUnreadable,
  viteUnreadableError,
  viteUnreadableMarkup,
  viteUnreadableMarkupError,
} from '../src/vite-layer-order-messages.ts'

const README = 'https://github.com/navecss/navecss/tree/main/packages/core#layer-order'

/**
 * Frozen copies of the Vite templates, one function each, with the slots the sentinels fill.
 */
const frozen = {
  inversion(input: {
    conditions: readonly string[]
    entry: string | undefined
    layer: string
    page: string
    stylesheet: string
  }): string {
    const { page, stylesheet, layer, entry, conditions } = input
    const where = entry ?? `the entry ${page} loads`
    const holds = conditions.length === 1 ? 'that holds' : 'those hold'
    const clause =
      conditions.length === 0
        ? ''
        : ` It is registered under ${conditions.join(' and ')}, and the build counts it whether or not ${holds} where the page is viewed; the same fix clears it.`
    return `nave: the layers on ${page} are out of Nave's order: @layer ${layer} is registered in ${stylesheet} before Nave's layers are.${clause} Import @navecss/core/layers first in ${where}, before anything that brings a stylesheet. If ${page} links a stylesheet in its own HTML ahead of that entry, put Nave's order statement in a <style> first in its <head> instead. See "Layer order" in the @navecss/core README: ${README}`
  },
  unreadable(input: { page: string; url: string }): string {
    const { page, url } = input
    const isScheme = /^(?:[a-z][\d+.a-z-]*:|\/\/)/i.test(url)
    const check = isScheme
      ? ''
      : ` If ${url} is meant to be one of those files, check how it is written.`
    return `nave: the layer order on ${page} was not checked: the page loads ${url} before Nave's layers are registered, and the build cannot tell which layers that stylesheet declares. The build reads only the CSS files it writes and the files in public/.${check} Put Nave's order statement in a <style> as the first element of the page's <head>: the order then holds whatever ${url} declares, and the build checks the page. If ${url} comes from an @import in a stylesheet Vite bundles, writing @navecss/core/layers or the order statement above that @import does not help: Vite moves the @import above both. See "Layer order" in the @navecss/core README: ${README}`
  },
  unreadableMarkup(input: { page: string; stylesheet: string }): string {
    const { page, stylesheet } = input
    return `nave: the layer order on ${page} was not checked: ${stylesheet} comes before Nave's layers are registered, and the build cannot read the page's HTML well enough to tell which layers it declares. It cannot read a <link>'s rel, as, href, type or media, a <style>'s type or the page's <base href> that holds a character reference it does not decode, such as &sol; or &period;. Inside <svg> or <math>, it cannot tell whether a <link> or <base> is HTML once an end tag closes none of the elements open there, or once an <annotation-xml> whose encoding holds such a reference opens. Put Nave's order statement in a <style> as the first element of the page's <head>: the order then holds whatever ${stylesheet} declares, and the build checks the page. Where a character reference is the cause, writing the character itself in its place also lets the build read that HTML. See "Layer order" in the @navecss/core README: ${README}`
  },
  someLayers(input: { entry: string | undefined; page: string }): string {
    const { page, entry } = input
    const where = entry ?? `the entry ${page} loads`
    return `nave: the layer order on ${page} was not checked: the page registers some of Nave's seven layers and not all. If Nave's CSS reaches the page later, from a script, the layers already registered stay below the ones it adds, and the order inverts. Import @navecss/core/layers first in ${where}, or put Nave's order statement in a <style> first in the page's <head>: the order then holds, and the build checks the page. See "Layer order" in the @navecss/core README: ${README}`
  },
}

const FAILS = "with uncheckedLayerOrder: 'error', the build fails because"

/**
 * The failure text of the one reason written new, as a frozen copy.
 */
const frozenNoPages = (environment: string): string =>
  `nave: ${FAILS} the layer order was not checked on any page: this build's ${environment} environment wrote no HTML page, and the check reads only the HTML pages Vite writes. A framework that writes its own HTML, such as Astro, SvelteKit or Nuxt, and a library build write none, so nothing checks their order. Set uncheckedLayerOrder: 'warn', under which such a build is not checked and prints nothing about it, and keep Nave's order statement the first @layer declaration each page sees: nothing checks that for you. See "Layer order" in the @navecss/core README: ${README}`

const PAGE = 'PAGE-SENTINEL.html'
const STYLESHEET = 'STYLESHEET-SENTINEL.css'
const ENTRY = 'src/ENTRY-SENTINEL.ts'
const LAYER = 'LAYER-SENTINEL'
const WITH_SCHEME = 'https://URL-SENTINEL.test/with-scheme.css'
const WITHOUT_SCHEME = '/URL-SENTINEL/without-scheme.css'
const ENTRIES = [ENTRY, undefined] as const
const CONDITIONS: readonly (readonly string[])[] = [
  [],
  ['@media CONDITION-ONE'],
  ['@media CONDITION-ONE', '@supports CONDITION-TWO'],
]

describe('AC-layer-order-strict-03: every Vite text the check prints today keeps its bytes', () => {
  it.each(ENTRIES.flatMap((entry) => CONDITIONS.map((conditions) => ({ entry, conditions }))))(
    'AC-layer-order-strict-03: viteInversion equals the frozen template (entry $entry, conditions $conditions)',
    ({ entry, conditions }) => {
      const slots = { conditions, entry, layer: LAYER, page: PAGE, stylesheet: STYLESHEET }

      expect(viteInversion(slots)).toBe(frozen.inversion(slots))
    },
  )

  it.each([WITH_SCHEME, WITHOUT_SCHEME])(
    'AC-layer-order-strict-03: viteUnreadable equals the frozen template for %s',
    (url) => {
      expect(viteUnreadable({ page: PAGE, url })).toBe(frozen.unreadable({ page: PAGE, url }))
    },
  )

  it('AC-layer-order-strict-03: viteUnreadableMarkup equals the frozen template', () => {
    const slots = { page: PAGE, stylesheet: STYLESHEET }

    expect(viteUnreadableMarkup(slots)).toBe(frozen.unreadableMarkup(slots))
  })

  it.each(ENTRIES)(
    'AC-layer-order-strict-03: viteSomeLayers equals the frozen template (entry %s)',
    (entry) => {
      expect(viteSomeLayers({ entry, page: PAGE })).toBe(frozen.someLayers({ entry, page: PAGE }))
    },
  )

  it('AC-layer-order-strict-03: the warnings name no option, so a default warning never mentions uncheckedLayerOrder', () => {
    for (const text of [
      viteInversion({
        conditions: [],
        entry: ENTRY,
        layer: LAYER,
        page: PAGE,
        stylesheet: STYLESHEET,
      }),
      viteUnreadable({ page: PAGE, url: WITH_SCHEME }),
      viteUnreadableMarkup({ page: PAGE, stylesheet: STYLESHEET }),
      viteSomeLayers({ entry: ENTRY, page: PAGE }),
    ]) {
      expect(text).not.toContain('uncheckedLayerOrder')
    }
  })

  it('AC-layer-order-strict-03: control, a text with one sentence naming the option appended reds the comparison', () => {
    const scratch = `${viteSomeLayers({ entry: ENTRY, page: PAGE })} Set uncheckedLayerOrder to silence it.`

    expect(scratch).not.toBe(frozen.someLayers({ entry: ENTRY, page: PAGE }))
  })
})

/**
 * Where `warning` opens `nave: `, the failure text puts the clause after it, and nothing else of
 * the warning changes.
 */
const withClause = (warning: string): string => warning.replace(/^nave: /, () => `nave: ${FAILS} `)

describe('AC-layer-order-strict-27: each Vite failure text is its warning with the clause after `nave: `', () => {
  it.each([WITH_SCHEME, WITHOUT_SCHEME])(
    'AC-layer-order-strict-27: viteUnreadableError is viteUnreadable with the clause inserted, nothing else (%s)',
    (url) => {
      const slots = { page: PAGE, url }

      expect(viteUnreadableError(slots)).toBe(withClause(viteUnreadable(slots)))
      expect(viteUnreadableError(slots)).toBe(withClause(frozen.unreadable(slots)))
    },
  )

  it('AC-layer-order-strict-27: viteUnreadableMarkupError is viteUnreadableMarkup with the clause inserted, nothing else', () => {
    const slots = { page: PAGE, stylesheet: STYLESHEET }

    expect(viteUnreadableMarkupError(slots)).toBe(withClause(frozen.unreadableMarkup(slots)))
  })

  it.each(ENTRIES)(
    'AC-layer-order-strict-27: viteSomeLayersError is viteSomeLayers with the clause inserted, nothing else (entry %s)',
    (entry) => {
      const slots = { entry, page: PAGE }

      expect(viteSomeLayersError(slots)).toBe(withClause(frozen.someLayers(slots)))
    },
  )

  it('AC-layer-order-strict-27: viteNoPagesError equals the frozen bytes with the environment filled', () => {
    expect(viteNoPagesError('ENVIRONMENT-SENTINEL')).toBe(frozenNoPages('ENVIRONMENT-SENTINEL'))
  })

  it('AC-layer-order-strict-27: every failure text opens `nave: ` and the clause, holds every slot and no undefined or ${', () => {
    const texts: readonly [string, readonly string[]][] = [
      [viteUnreadableError({ page: PAGE, url: WITHOUT_SCHEME }), [PAGE, WITHOUT_SCHEME]],
      [viteUnreadableMarkupError({ page: PAGE, stylesheet: STYLESHEET }), [PAGE, STYLESHEET]],
      [viteSomeLayersError({ entry: ENTRY, page: PAGE }), [PAGE, ENTRY]],
      [viteNoPagesError('ENVIRONMENT-SENTINEL'), ['ENVIRONMENT-SENTINEL']],
    ]
    for (const [text, slots] of texts) {
      expect(text.startsWith(`nave: ${FAILS} the layer order `)).toBe(true)
      for (const slot of slots) expect(text).toContain(slot)
      expect(text).not.toContain('undefined')
      expect(text).not.toContain('${')
    }
  })

  it("AC-layer-order-strict-27: only the no-page failure names 'warn' as the way out; the three page failures name their fix in the app", () => {
    expect(viteNoPagesError('client')).toContain("Set uncheckedLayerOrder: 'warn'")
    for (const text of [
      viteUnreadableError({ page: PAGE, url: WITH_SCHEME }),
      viteUnreadableMarkupError({ page: PAGE, stylesheet: STYLESHEET }),
      viteSomeLayersError({ entry: ENTRY, page: PAGE }),
    ]) {
      expect(text).not.toContain("'warn'")
    }
  })

  it('AC-layer-order-strict-27: the page failures carry the fix of their warnings, and no failure says a page is inverted', () => {
    expect(viteSomeLayersError({ entry: ENTRY, page: PAGE })).toContain(
      `Import @navecss/core/layers first in ${ENTRY}`,
    )
    expect(viteUnreadableError({ page: PAGE, url: WITH_SCHEME })).toContain(
      "Put Nave's order statement in a <style> as the first element of the page's <head>",
    )
    expect(viteUnreadableMarkupError({ page: PAGE, stylesheet: STYLESHEET })).toContain(
      "Put Nave's order statement in a <style> as the first element of the page's <head>",
    )
    for (const text of [
      viteUnreadableError({ page: PAGE, url: WITH_SCHEME }),
      viteUnreadableMarkupError({ page: PAGE, stylesheet: STYLESHEET }),
      viteSomeLayersError({ entry: ENTRY, page: PAGE }),
      viteNoPagesError('client'),
    ]) {
      expect(text).not.toMatch(/out of Nave's order|inverted/)
    }
  })

  it('AC-layer-order-strict-27: controls, a scratch failure with its clause left out, or with a sentence added, reds the comparison', () => {
    const slots = { entry: ENTRY, page: PAGE }
    const warning = frozen.someLayers(slots)

    expect(warning).not.toBe(withClause(warning))
    expect(`${withClause(warning)} One more sentence.`).not.toBe(viteSomeLayersError(slots))
    expect(withClause(warning).replace('Import @navecss/core/layers first in', 'Import')).not.toBe(
      viteSomeLayersError(slots),
    )
  })
})
