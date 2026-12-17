/**
 * AC-layer-order-guard-52: a stylesheet ahead of Nave's layers that the build cannot read because
 * of the page's own HTML prints `viteUnreadableMarkup`, whose causes are the page's markup, and one
 * the build cannot reach (another site's, a path with no file) still prints `viteUnreadable`. Each
 * row is read by the Vite check's own reading of the page (`readPage`) and printed by its report
 * (`reportOf`); the text is taken from the message functions, never restated. The scratch
 * readers each row names come from `helpers/layer-order-markup-mutants.ts`.
 */
import { describe, expect, it } from 'vitest'

import type { PageSite } from '../src/vite-layer-order.ts'

import { viteUnreadable, viteUnreadableMarkup } from '../src/vite-layer-order-messages.ts'
import { htmlPages, readPage, reportOf } from '../src/vite-layer-order.ts'
import { layersStatement } from './helpers/astro-readme.ts'
import {
  mImportPlain,
  mMarkupAll,
  mMissingIsMarkup,
  mOneText,
} from './helpers/layer-order-markup-mutants.ts'

const S = layersStatement()

const SITE: PageSite = {
  base: '/',
  readPublic: (name) => ({ 'o.css': '@layer overrides;' })[name],
}

/**
 * A page whose `<head>` holds `head`, then a `<style>` holding Nave's statement.
 */
const pageOf = (head: string): Record<string, string> => ({
  'index.html': `<html><head>${head}<style>${S}</style></head></html>`,
})

/**
 * What the check prints for the page, and what it reads.
 */
function checked(texts: Record<string, string>): {
  readonly reading: ReturnType<typeof readPage>
  readonly report: ReturnType<typeof reportOf>
} {
  const readings = htmlPages(texts).map(({ page }) => ({
    page,
    result: readPage(page, texts, SITE),
  }))
  return { reading: readings[0]!.result, report: reportOf(readings, () => 'src/main.ts') }
}

interface Row {
  readonly control: string
  readonly controlName: string
  readonly head: string
  readonly row: string
  readonly stylesheet: string
}

/**
 * Each row: the `head` that cannot be read, the stylesheet the check names, the `head` written so
 * it can be read, and the stylesheet the check then names.
 */
const ROWS: readonly Row[] = [
  {
    row: 'a',
    head: '<style type="text&sol;css">@layer overrides;</style>',
    stylesheet: '<style> on line 1 of index.html',
    control: '<style type="text/css">@layer overrides;</style>',
    controlName: '<style> on line 1 of index.html',
  },
  {
    row: 'b',
    head: '<link rel="stylesheet" href="/o&period;css">',
    stylesheet: '/o&period;css',
    control: '<link rel="stylesheet" href="/o.css">',
    controlName: '/o.css',
  },
  {
    row: 'c',
    head: '<base href="&sol;x/"><link rel="stylesheet" href="o.css">',
    stylesheet: 'o.css',
    control: '<base href="/"><link rel="stylesheet" href="o.css">',
    controlName: '/o.css',
  },
  {
    row: 'd',
    head: '<div><svg></div><link rel="stylesheet" href="/o.css"></svg></div>',
    stylesheet: '/o.css',
    control: '<div><svg></svg></div><link rel="stylesheet" href="/o.css">',
    controlName: '/o.css',
  },
  {
    row: 'e',
    head: '<base href="&sol;x/"><style>@import "o.css";</style>',
    stylesheet: 'o.css',
    control: '<base href="/"><style>@import "o.css";</style>',
    controlName: '/o.css',
  },
]

describe('AC-layer-order-guard-52: a stylesheet the build cannot read from the page’s HTML prints viteUnreadableMarkup', () => {
  it.each(ROWS)(
    'row $row: the page cannot be told, naming the stylesheet, and its one warning is viteUnreadableMarkup’s text',
    ({ head, stylesheet }) => {
      const { reading, report } = checked(pageOf(head))
      const expected = viteUnreadableMarkup({ page: 'index.html', stylesheet })

      expect(reading).toMatchObject({ outcome: 'cannot-tell', stylesheet })
      expect(report).toEqual({ errors: [], warnings: [expected] })
    },
  )

  it.each(ROWS)(
    'row $row: the warning says neither to check how a path is written nor that the build reads only the CSS files it writes',
    ({ head }) => {
      const [warning] = checked(pageOf(head)).report.warnings

      expect(warning).not.toContain('check how it is written')
      expect(warning).not.toContain('The build reads only the CSS files it writes')
    },
  )

  it.each(ROWS)(
    'row $row control: the same markup written so the build can read it is inverted at overrides, with one error and no warning',
    ({ control, controlName }) => {
      const { reading, report } = checked(pageOf(control))

      expect(reading).toMatchObject({
        outcome: 'inverted',
        layer: 'overrides',
        stylesheet: controlName,
      })
      expect(report.errors).toHaveLength(1)
      expect(report.warnings).toEqual([])
    },
  )

  it.each(ROWS)(
    'row $row control: with the statement first in <head>, ahead of the row, the page holds and prints nothing',
    ({ head }) => {
      const texts = { 'index.html': `<html><head><style>${S}</style>${head}</head></html>` }
      const { reading, report } = checked(texts)

      expect(reading.outcome).toBe('holds')
      expect(report).toEqual({ errors: [], warnings: [] })
    },
  )
})

describe('AC-layer-order-guard-52: a stylesheet the build cannot reach still prints viteUnreadable', () => {
  it.each([
    ['a path that reaches no file', '/missing.css'],
    ['another site’s URL', 'https://cdn.example.test/ext.css'],
  ])(
    '%s: one warning, viteUnreadable’s text for the URL, and not viteUnreadableMarkup’s',
    (_name, url) => {
      const { report } = checked(pageOf(`<link rel="stylesheet" href="${url}">`))
      const markup = viteUnreadableMarkup({ page: 'index.html', stylesheet: url })

      expect(report).toEqual({
        errors: [],
        warnings: [viteUnreadable({ page: 'index.html', url })],
      })
      expect(report.warnings[0]).not.toBe(markup)
    },
  )

  it('a path that reaches no file says to check how it is written', () => {
    const { report } = checked(pageOf('<link rel="stylesheet" href="/missing.css">'))

    expect(report.warnings[0]).toContain('check how it is written')
  })
})

/**
 * The page of row `row`, its `head` unreadable.
 */
const rowTexts = (row: string): Record<string, string> =>
  pageOf(ROWS.find((each) => each.row === row)!.head)

/**
 * What the Vite check reads of each page of `texts`.
 */
const readings = (
  texts: Record<string, string>,
): { page: string; result: ReturnType<typeof readPage> }[] =>
  htmlPages(texts).map(({ page }) => ({ page, result: readPage(page, texts, SITE) }))

describe('AC-layer-order-guard-52: the scratch readers turn the criterion red', () => {
  it('M-one-text (every "cannot tell" prints viteUnreadable) reds rows a to e', () => {
    for (const { row, stylesheet } of ROWS) {
      const { warnings } = mOneText(readings(rowTexts(row)))
      const expected = viteUnreadableMarkup({ page: 'index.html', stylesheet })

      expect(warnings, row).not.toEqual([expected])
    }
  })

  it('M-markup-all (every "cannot tell" prints viteUnreadableMarkup) reds both viteUnreadable controls', () => {
    for (const url of ['/missing.css', 'https://cdn.example.test/ext.css']) {
      const { warnings } = mMarkupAll(readings(pageOf(`<link rel="stylesheet" href="${url}">`)))

      expect(warnings).not.toEqual([viteUnreadable({ page: 'index.html', url })])
    }
  })

  it('M-missing-is-markup (a URL that reaches no file keyed as markup) reds the /missing.css control', () => {
    const { warnings } = mMissingIsMarkup(
      readings(pageOf('<link rel="stylesheet" href="/missing.css">')),
    )

    expect(warnings).not.toEqual([viteUnreadable({ page: 'index.html', url: '/missing.css' })])
  })

  it('M-import-plain (an inline style’s @import under an unreadable <base href> carries no cause) reds row e', () => {
    const { warnings } = mImportPlain(rowTexts('e'), SITE)

    expect(warnings).not.toEqual([
      viteUnreadableMarkup({ page: 'index.html', stylesheet: 'o.css' }),
    ])
  })
})
