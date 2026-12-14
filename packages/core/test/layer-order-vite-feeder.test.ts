/**
 * The Vite check's printed texts, and its feeder on hand-written bundles: which of a page's
 * elements it reads and in what order, how it resolves a link to the bundle, the public directory
 * or another site, and what it prints for each outcome the reader returns.
 */
import { describe, expect, it } from 'vitest'

import type { LayerOrder } from '../src/collect.ts'
import type { PageSite } from '../src/vite-layer-order.ts'

import { htmlElements, pageStyles } from '../src/vite-html-styles.ts'
import {
  CORE_LAYER_ORDER,
  viteInversion,
  viteSomeLayers,
  viteUnreadable,
} from '../src/vite-layer-order-messages.ts'
import { entriesOf, htmlPages, importsOf, readPage, reportOf } from '../src/vite-layer-order.ts'
import { layersStatement } from './helpers/astro-readme.ts'
import {
  fAllHeldSome,
  fAlwaysPresent,
  fHtml,
  fSubsetTokens,
  realFeeder,
} from './helpers/layer-order-feeders.ts'
import { readTracked } from './helpers/layer-order-fences.ts'
import { headingsWithSlug } from './helpers/layer-order-markdown.ts'

const SENTINEL = {
  page: 'PAGE-SENTINEL.html',
  stylesheet: 'SHEET-SENTINEL.css',
  layer: 'LAYER-SENTINEL',
  entry: 'ENTRY-SENTINEL.ts',
  url: 'https://URL-SENTINEL.test/x.css',
  condition: '@media COND-SENTINEL',
}

/**
 * Whether a message holds a slot left unfilled.
 */
const hasUnfilledSlot = (message: string): boolean => /\bundefined\b|\$\{/.test(message)

const inversion = (conditions: readonly string[]): string =>
  viteInversion({ ...SENTINEL, conditions })

describe('AC-layer-order-guard-32 (Vite texts): each names its slots and only the fixes that work on Vite', () => {
  it('viteInversion holds every slot, the layer before the stylesheet', () => {
    const message = inversion([SENTINEL.condition])

    for (const slot of [
      SENTINEL.page,
      SENTINEL.stylesheet,
      SENTINEL.layer,
      SENTINEL.entry,
      SENTINEL.condition,
    ])
      expect(message).toContain(slot)
    expect(message.indexOf(SENTINEL.layer)).toBeLessThan(message.indexOf(SENTINEL.stylesheet))
  })

  it('viteInversion names both fixes, and never _document or the App Router', () => {
    const message = inversion([])

    expect(message).toContain(`Import @navecss/core/layers first in ${SENTINEL.entry}`)
    expect(message).toContain("put Nave's order statement in a <style> first in its <head>")
    expect(message).not.toMatch(/_document|App Router/)
  })

  it('viteInversion with the entry unnamed names the entry the page loads', () => {
    expect(viteInversion({ ...SENTINEL, entry: undefined, conditions: [] })).toContain(
      `Import @navecss/core/layers first in the entry ${SENTINEL.page} loads`,
    )
  })

  it('viteUnreadable names the page and the URL, one fix, and that writing above the @import does not help', () => {
    const message = viteUnreadable({ page: SENTINEL.page, url: SENTINEL.url })

    expect(message).toContain(SENTINEL.page)
    expect(message).toContain(SENTINEL.url)
    expect(message).toContain(
      "Put Nave's order statement in a <style> as the first element of the page's <head>",
    )
    expect(message).toContain(
      'writing @navecss/core/layers or the order statement above that @import does not help',
    )
    expect(message).not.toMatch(/move (?:the|that|your) (?:<link>|link)/i)
    expect(message).not.toContain('Import @navecss/core/layers first')
  })

  it('AC-layer-order-guard-12 row k: viteUnreadable asks to check how a path is written, and not of a URL with a scheme or //; neither says another site', () => {
    const path = viteUnreadable({ page: SENTINEL.page, url: '/missing.css' })
    const urls = [SENTINEL.url, '//cdn.example.test/x.css', 'data:text/css,x'].map((url) =>
      viteUnreadable({ page: SENTINEL.page, url }),
    )

    expect(path).toContain(
      'If /missing.css is meant to be one of those files, check how it is written.',
    )
    for (const message of urls) expect(message).not.toContain('check how it is written')
    for (const message of [path, ...urls]) expect(message).not.toContain('another site')
    expect(path).toContain('The build reads only the CSS files it writes and the files in public/.')
    expect(path).toContain('If /missing.css comes from an @import in a stylesheet Vite bundles')
  })

  it('viteSomeLayers names the entry slot as viteInversion does, and both fixes', () => {
    const named = viteSomeLayers({ page: SENTINEL.page, entry: SENTINEL.entry })
    const unnamed = viteSomeLayers({ page: SENTINEL.page, entry: undefined })

    expect(named).toContain(SENTINEL.page)
    expect(named).toContain(`Import @navecss/core/layers first in ${SENTINEL.entry}`)
    expect(named).toContain("put Nave's order statement in a <style> first in the page's <head>")
    expect(unnamed).toContain(`first in the entry ${SENTINEL.page} loads`)
  })

  it('each links core’s Vite "Layer order" heading, which the README holds exactly once', () => {
    const messages = [
      inversion([]),
      viteUnreadable({ page: SENTINEL.page, url: SENTINEL.url }),
      viteSomeLayers({ page: SENTINEL.page, entry: SENTINEL.entry }),
    ]

    expect(CORE_LAYER_ORDER).toBe(
      'https://github.com/navecss/navecss/tree/main/packages/core#layer-order',
    )
    for (const message of messages) expect(message).toContain(CORE_LAYER_ORDER)
    expect(headingsWithSlug(readTracked('packages/core/README.md'), 'layer-order')).toBe(1)
  })

  it('no text holds a slot left unfilled; control: one that does is found', () => {
    const messages = [
      inversion([SENTINEL.condition]),
      viteInversion({ ...SENTINEL, entry: undefined, conditions: [] }),
      viteUnreadable({ page: SENTINEL.page, url: SENTINEL.url }),
      viteSomeLayers({ page: SENTINEL.page, entry: undefined }),
    ]

    expect(messages.filter((message) => hasUnfilledSlot(message))).toEqual([])
    expect(
      hasUnfilledSlot(`nave: the layers on ${String(undefined)} are out of Nave's order`),
    ).toBe(true)
    expect(hasUnfilledSlot('nave: the layers on ${page} are out of order')).toBe(true)
  })
})

/**
 * Whether a message prints the condition clause.
 */
const hasClause = (message: string): boolean => message.includes('It is registered under')

/**
 * M-always: a clause printed for every inversion, conditions or none.
 */
const mAlways = (conditions: readonly string[]): string =>
  `${inversion([])} It is registered under ${conditions.join(' and ')}, and the build counts it whether or not that holds where the page is viewed; the same fix clears it.`

/**
 * M-never: no clause, whatever the conditions.
 */
const mNever = (): string => inversion([])

const CLAUSE_ROWS: readonly (readonly [string, readonly string[]])[] = [
  ['a', ['@media (min-width: 600px)']],
  ['b', ['@supports (display: grid)']],
  ['c', ['@container (min-width: 0px)']],
  ['d', ['print']],
  ['e', ['@media screen', '@supports (display: grid)']],
  ['f', []],
  ['g', []],
  ['h', ['print']],
]

/**
 * The rows of the clause table a message maker gets wrong: a clause where the row has no
 * condition, or none where it has one.
 */
const red = (make: (conditions: readonly string[]) => string): string[] =>
  CLAUSE_ROWS.filter(([, conditions]) => hasClause(make(conditions)) !== conditions.length > 0).map(
    ([row]) => row,
  )

describe('AC-layer-order-guard-40 (Vite text): the clause is printed only when the offender has a condition', () => {
  it.each(CLAUSE_ROWS)(
    'row %s: the clause is there exactly when there are conditions, each as written',
    (_row, conditions) => {
      const message = inversion(conditions)

      expect(hasClause(message)).toBe(conditions.length > 0)
      for (const condition of conditions) expect(message).toContain(condition)
    },
  )

  it('one condition says "that holds", two say "those hold", outermost first', () => {
    expect(inversion(['print'])).toContain(
      'It is registered under print, and the build counts it whether or not that holds',
    )
    expect(inversion(['@media screen', '@supports (display: grid)'])).toContain(
      'It is registered under @media screen and @supports (display: grid), and the build counts it whether or not those hold',
    )
  })

  it('with no condition, the message equals the one built with the conditions left out', () => {
    expect(inversion([])).toBe(viteInversion({ ...SENTINEL, conditions: [] }))
  })

  it('M-always reds rows f and g; M-never reds rows a to e and h', () => {
    expect(red(mAlways)).toEqual(['f', 'g'])
    expect(red(mNever)).toEqual(['a', 'b', 'c', 'd', 'e', 'h'])
  })
})

describe('the feeder reads a page’s <style> and <link> elements in document order', () => {
  it('reads head and body, skipping comments, scripts, templates and noscript', () => {
    const html = [
      '<!doctype html><HTML><head>',
      '<!-- <link rel="stylesheet" href="/commented.css"> -->',
      '<style media="screen">.a{}</style>',
      '<script>const s = "<link rel=stylesheet href=/script.css>"</script>',
      '<LINK REL="stylesheet" HREF="/one.css">',
      '<template><link rel="stylesheet" href="/template.css"></template>',
      '<noscript><link rel="stylesheet" href="/noscript.css"></noscript>',
      '</head><body><link rel=stylesheet href=/two.css /><style>.b{}</style></body></HTML>',
    ].join('\n')

    expect(pageStyles(htmlElements(html))).toEqual([
      { kind: 'style', css: '.a{}', line: 3, media: 'screen' },
      { kind: 'link', href: '/one.css' },
      { kind: 'link', href: '/two.css' },
      { kind: 'style', css: '.b{}', line: 8 },
    ])
  })

  it('a ">" inside a quoted attribute value does not end the tag', () => {
    expect(pageStyles(htmlElements('<link title="a > b" rel="stylesheet" href="/x.css">'))).toEqual(
      [{ kind: 'link', href: '/x.css' }],
    )
  })

  it.each([
    ['stylesheet', '', true],
    ['alternate stylesheet', '', false],
    ['preload', ' as="style"', true],
    ['preload', ' as="script"', false],
    ['icon', '', false],
    ['modulepreload', '', false],
  ])('rel="%s"%s is read: %s', (rel, extra, isRead) => {
    const styles = pageStyles(htmlElements(`<link rel="${rel}"${extra} href="/x.css">`))

    expect(styles.length).toBe(isRead ? 1 : 0)
  })

  it('keeps a link’s media value as written, and drops an empty one', () => {
    expect(
      pageStyles(
        htmlElements(
          '<link rel="stylesheet" media="print and (color)" href="/x.css"><link rel="stylesheet" media="" href="/y.css">',
        ),
      ),
    ).toEqual([
      { kind: 'link', href: '/x.css', media: 'print and (color)' },
      { kind: 'link', href: '/y.css' },
    ])
  })

  it('skips a <style> whose type is not CSS', () => {
    expect(pageStyles(htmlElements('<style type="text/plain">@layer overrides;</style>'))).toEqual(
      [],
    )
  })
})

const SITE: PageSite = {
  base: '/',
  readPublic: (name) => ({ 'reg.css': '@layer overrides;', 'all.css': layersStatement() })[name],
}

describe('the feeder resolves each link to the bundle, the public directory or another site', () => {
  const texts = { 'index.html': '', 'sub/page.html': '', 'assets/x.css': '.x{}' }

  it.each([
    ['/assets/x.css', '/', 'index.html', 'assets/x.css'],
    ['/assets/x.css?v=1#h', '/', 'index.html', 'assets/x.css'],
    ['/assets/x.css?v=1#x', '/', 'index.html', 'assets/x.css'],
    ['/assets/x.css#x?v=1', '/', 'index.html', 'assets/x.css'],
    ['/app/assets/x.css', '/app/', 'index.html', 'assets/x.css'],
    ['../assets/x.css', './', 'sub/page.html', 'assets/x.css'],
    ['https://cdn.test/app/assets/x.css', 'https://cdn.test/app/', 'index.html', 'assets/x.css'],
  ])('%s (base %s, on %s) is the bundle’s %s', (href, base, page, name) => {
    const [entry] = entriesOf([{ kind: 'link', href }], page, texts, { ...SITE, base })

    expect(entry).toEqual({ stylesheet: name, css: '.x{}' })
  })

  it('a public file is read from the public directory, under its link', () => {
    expect(entriesOf([{ kind: 'link', href: '/reg.css' }], 'index.html', texts, SITE)).toEqual([
      { stylesheet: '/reg.css', css: '@layer overrides;' },
    ])
  })

  it.each(['https://cdn.example.test/ext.css', '//cdn.example.test/ext.css', '/missing.css'])(
    '%s is unreadable',
    (href) => {
      expect(entriesOf([{ kind: 'link', href }], 'index.html', texts, SITE)).toEqual([
        { stylesheet: href, unreadable: true },
      ])
    },
  )

  it('a link’s media value is the condition its whole text sits under', () => {
    expect(
      entriesOf([{ kind: 'link', href: '/reg.css', media: 'print' }], 'index.html', texts, SITE),
    ).toEqual([{ stylesheet: '/reg.css', css: '@layer overrides;', conditions: ['print'] }])
  })

  it('an inline style is named by its line on the page', () => {
    expect(
      entriesOf([{ kind: 'style', css: '@layer a;', line: 4 }], 'index.html', texts, SITE),
    ).toEqual([{ stylesheet: '<style> on line 4 of index.html', css: '@layer a;' }])
  })

  it('an @import inside a text resolves as a link does: public, relative to its stylesheet, or another site', () => {
    const read = importsOf('index.html', { ...texts, 'assets/y.css': '.y{}' }, SITE).readImport!

    expect(read('/reg.css', '<style> on line 1 of index.html')).toEqual({
      stylesheet: '/reg.css',
      css: '@layer overrides;',
    })
    expect(read('./y.css', 'assets/x.css')).toEqual({ stylesheet: 'assets/y.css', css: '.y{}' })
    expect(read('https://cdn.example.test/ext.css', 'assets/x.css')).toBe(undefined)
  })
})

/**
 * A bundle of one page whose `<head>` holds `styles`.
 */
const page = (styles: string): Record<string, string> => ({
  'index.html': `<html><head>${styles}</head></html>`,
})

/**
 * What the check prints for the pages of `texts`, each loading `src/main.ts`.
 */
const report = (texts: Record<string, string>): ReturnType<typeof reportOf> =>
  reportOf(
    htmlPages(texts).map(({ page: name }) => ({ page: name, result: readPage(name, texts, SITE) })),
    () => 'src/main.ts',
  )

describe('the feeder reports each page by the reader’s outcome', () => {
  it('an inversion is an error, with the reader’s offender', () => {
    const texts = page(`<style>@layer overrides;</style><link rel="stylesheet" href="/all.css">`)

    expect(report(texts)).toEqual({
      errors: [
        viteInversion({
          page: 'index.html',
          stylesheet: '<style> on line 1 of index.html',
          layer: 'overrides',
          entry: 'src/main.ts',
          conditions: [],
        }),
      ],
      warnings: [],
    })
  })

  it('a stylesheet that cannot be read before all seven is one warning, naming its URL', () => {
    const texts = page(
      '<link rel="stylesheet" href="https://a.test/a.css"><link rel="stylesheet" href="https://b.test/b.css">',
    )

    expect(report(texts)).toEqual({
      errors: [],
      warnings: [viteUnreadable({ page: 'index.html', url: 'https://a.test/a.css' })],
    })
  })

  it('some of the seven is one warning; none, all, or only the two token layers is nothing', () => {
    expect(report(page('<style>@layer components.consumer;</style>')).warnings).toEqual([
      viteSomeLayers({ page: 'index.html', entry: 'src/main.ts' }),
    ])
    expect(report(page('<style>@layer vendor;</style>'))).toEqual({ errors: [], warnings: [] })
    expect(report(page('<link rel="stylesheet" href="/all.css">'))).toEqual({
      errors: [],
      warnings: [],
    })
    expect(report(page('<style>@layer tokens.defaults, tokens.presets;</style>'))).toEqual({
      errors: [],
      warnings: [],
    })
  })

  it('every HTML page of the bundle is read, and nothing else', () => {
    const texts = {
      ...page('<style>@layer overrides;</style><link rel="stylesheet" href="/all.css">'),
      'sub/b.html': '<style>@layer reset;</style><link rel="stylesheet" href="/all.css">',
      'assets/x.css': '@layer overrides;',
    }

    expect(htmlPages(texts).map(({ page: name }) => name)).toEqual(['index.html', 'sub/b.html'])
    expect(report(texts).errors).toHaveLength(2)
  })

  it('AC-layer-order-guard-11: a bundle with no HTML page reports nothing; control: F-html warns on it', () => {
    const texts = { 'assets/x.css': '@layer overrides;', 'index.js': 'export {}' }

    expect(realFeeder(texts, SITE)).toEqual({ errors: [], warnings: [] })
    expect(fHtml(texts, SITE).warnings).not.toEqual([])
  })
})

const ABSENT_LINKS: readonly (readonly [string, string])[] = [
  ['disabled', '<link rel="stylesheet" href="/all.css" disabled>'],
  ['a preload as style', '<link rel="preload" as="style" href="/all.css">'],
  ['a type that is not CSS', '<link rel="stylesheet" type="text/plain" href="/all.css">'],
]

describe('AC-layer-order-guard-48 (feeder): a link the browser may not apply is a condition of its own, never printed', () => {
  it.each(ABSENT_LINKS)('a link %s is read as possibly absent', (_name, html) => {
    expect(pageStyles(htmlElements(html))).toEqual([
      { kind: 'link', href: '/all.css', absent: true },
    ])
  })

  it.each([
    ['no type', '<link rel="stylesheet" href="/all.css">'],
    ['type text/css', '<link rel="stylesheet" type="text/css" href="/all.css">'],
    [
      'type TEXT/CSS with a parameter',
      '<link rel="stylesheet" type=" TEXT/CSS; charset=utf-8" href="/all.css">',
    ],
    ['an empty type', '<link rel="stylesheet" type="" href="/all.css">'],
  ])('control: a stylesheet link with %s always applies', (_name, html) => {
    expect(pageStyles(htmlElements(html))).toEqual([{ kind: 'link', href: '/all.css' }])
  })

  it('a possibly absent link is an entry that may not apply, under no printed condition', () => {
    expect(
      entriesOf([{ kind: 'link', href: '/all.css', absent: true }], 'index.html', {}, SITE),
    ).toEqual([{ stylesheet: '/all.css', css: layersStatement(), possiblyAbsent: true }])
  })

  it.each(ABSENT_LINKS)(
    'the order statement in a link %s, then an inversion: the build fails, with no condition clause',
    (_name, html) => {
      const texts = page(
        `${html}<style>@layer components.consumer {}</style><link rel="stylesheet" href="/all.css">`,
      )

      expect(report(texts)).toEqual({
        errors: [
          viteInversion({
            page: 'index.html',
            stylesheet: '<style> on line 1 of index.html',
            layer: 'components.consumer',
            entry: 'src/main.ts',
            conditions: [],
          }),
        ],
        warnings: [],
      })
      expect(fAlwaysPresent(texts, SITE)).toEqual({ errors: [], warnings: [] })
    },
  )

  it('control: the same page with a link that always applies passes with nothing printed', () => {
    expect(
      report(
        page(
          '<link rel="stylesheet" href="/all.css"><style>@layer components.consumer {}</style><link rel="stylesheet" href="/all.css">',
        ),
      ),
    ).toEqual({ errors: [], warnings: [] })
  })

  it('an offender in a link the browser may not apply is still found, and its message names no condition', () => {
    expect(
      report(
        page(
          '<link rel="stylesheet" href="/reg.css" disabled><link rel="stylesheet" href="/all.css">',
        ),
      ).errors,
    ).toEqual([
      viteInversion({
        page: 'index.html',
        stylesheet: '/reg.css',
        layer: 'overrides',
        entry: 'src/main.ts',
        conditions: [],
      }),
    ])
  })

  it('the pages of the reader’s rows f and g: one viteUnreadable warning for f, one viteSomeLayers warning for g, and neither fails', () => {
    const print = '<link rel="stylesheet" href="/all.css" media="print">'
    const f = page(
      `${print}<link rel="stylesheet" href="https://cdn.example.test/f.css"><link rel="stylesheet" href="/all.css">`,
    )
    const g = page(`${print}<style>@layer components.consumer { .c {} }</style>`)

    expect(report(f)).toEqual({
      errors: [],
      warnings: [viteUnreadable({ page: 'index.html', url: 'https://cdn.example.test/f.css' })],
    })
    expect(report(g)).toEqual({
      errors: [],
      warnings: [viteSomeLayers({ page: 'index.html', entry: 'src/main.ts' })],
    })
    expect(fAllHeldSome(g, SITE).warnings).toEqual([])
  })
})

describe('AC-layer-order-guard-46 rows e and f (feeder): "some" is exactly the two token layers exempt, read in every world', () => {
  const some = [viteSomeLayers({ page: 'index.html', entry: 'src/main.ts' })]

  it.each([['tokens.presets'], ['tokens.defaults']])(
    'a page that registers only %s gets the warning; F-subset-tokens prints nothing',
    (name) => {
      const texts = page(`<style>@layer ${name} { :root { --x: 1 } }</style>`)

      expect(report(texts).warnings).toEqual(some)
      expect(fSubsetTokens(texts, SITE).warnings).toEqual([])
    },
  )

  it('control: both token layers, and no other, print nothing', () => {
    expect(report(page('<style>@layer tokens.defaults, tokens.presets;</style>'))).toEqual({
      errors: [],
      warnings: [],
    })
  })
})

describe('the reading is data, the same each time', () => {
  it('reads the same page twice to deep-equal results', () => {
    const texts = {
      'index.html': '<style>@layer overrides;</style><link rel="stylesheet" href="/all.css">',
    }
    const first: LayerOrder = readPage('index.html', texts, SITE)

    expect(readPage('index.html', texts, SITE)).toEqual(first)
  })
})
