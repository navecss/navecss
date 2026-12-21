/**
 * The Vite plugin's printed record under `uncheckedLayerOrder`, driven hook by hook through a
 * recording context (`helpers/layer-order-strict-vite.ts`): AC-layer-order-strict-04 (the default
 * shapes print one record, and the silent paths stay silent), -14 (an inversion fails under both
 * values; one failure holds every page's stop), -15 (every warning becomes a stop by construction,
 * a sentinel warning included), -19 and -20 (each page the check cannot read fails, with its own
 * text), -21 (a client environment with no HTML page fails once, a server one stays silent), -23
 * and -24 (the option is read whatever `onUnknown` and `atomic` say). The texts are the message
 * functions' and the frozen clause of the criteria; scratch copies of the plugin
 * (`helpers/layer-order-strict-variant.ts`) show each row red.
 */
/* eslint-disable unicorn/consistent-function-scoping, unicorn/no-array-callback-reference, unicorn/max-nested-calls, unicorn/no-array-from-fill, unicorn/prefer-minimal-ternary, @typescript-eslint/explicit-function-return-type -- test fixtures read clearest as plain data and inline helpers */
import { afterAll, describe, expect, it } from 'vitest'

import type { navePlugin, NaveViteOptions } from '../src/vite.ts'
import type { Bundle, Printout } from './helpers/layer-order-strict-vite.ts'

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
import { htmlPages, readPage } from '../src/vite-layer-order.ts'
import { mMarkupAll, mOneText } from './helpers/layer-order-markup-mutants.ts'
import { loadVariant, removeVariants } from './helpers/layer-order-strict-variant.ts'
import { bundleOf, drive, page, PAGES, S } from './helpers/layer-order-strict-vite.ts'

afterAll(removeVariants)

const FAILS = "with uncheckedLayerOrder: 'error', the build fails because"
const OPT_IN: NaveViteOptions = { uncheckedLayerOrder: 'error' }
const EXTERNAL = 'https://cdn.example.test/ext.css'

/**
 * The files of the build's `public/`: a stylesheet that registers `overrides`.
 */
const PUBLIC = { 'o.css': '@layer overrides;' }

/**
 * The shapes of the option that mean the default.
 */
const DEFAULTS: readonly (readonly [string, NaveViteOptions | undefined])[] = [
  ['absent', undefined],
  ['absent key', { keep: ['flex'] }],
  // A JavaScript config can write the key with no value; the type does not allow it.
  ['the key undefined', { uncheckedLayerOrder: undefined } as unknown as NaveViteOptions],
  ['the written default', { uncheckedLayerOrder: 'warn' }],
]

/**
 * The failure text of a warning, as the criteria state the clause.
 */
const failureOf = (warning: string): string => warning.replace(/^nave: /, () => `nave: ${FAILS} `)

/**
 * The whole of one environment's build of `bundle` under `options`: the generate step, then the
 * closing of its bundle.
 */
function buildOf(
  options: NaveViteOptions | undefined,
  bundle: Bundle,
  make?: typeof navePlugin,
  consumer: 'client' | 'server' = 'client',
): readonly [Printout, Printout] {
  const driver = drive(options, make, PUBLIC)
  const environment = driver.environment(consumer === 'client' ? 'client' : 'ssr', consumer)
  return [driver.generate(environment, bundle), driver.close(environment)]
}

/**
 * What a build that warns on each of `warnings` and then fails with `error` prints, if it does.
 */
function expectedRecord(parts: { error?: string; warnings?: readonly string[] }): Printout {
  const { error, warnings = [] } = parts
  return {
    calls: [
      ...warnings.map((text) => ({ channel: 'ctx.warn' as const, text })),
      ...(error === undefined ? [] : [{ channel: 'ctx.error' as const, text: error }]),
    ],
    outcome: error === undefined ? 'resolved' : 'threw',
    message: error ?? '',
  }
}

const SILENT: Printout = { calls: [], outcome: 'resolved', message: '' }

const index = (html: string, files: Readonly<Record<string, string>> = {}): Bundle =>
  bundleOf({ 'index.html': html }, files)

/**
 * The rows of the unreadable-markup criterion: the head the build cannot read, the stylesheet the
 * check names, the head written so it can be read, and the stylesheet the check then names.
 */
const MARKUP_ROWS = [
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
] as const

/**
 * A page whose `<head>` holds `head`, then a `<style>` holding Nave's statement.
 */
const markupPage = (head: string): Bundle =>
  index(`<html><head>${head}<style>${S}</style></head></html>`)

const PAGE = 'index.html'

/**
 * The inversion text of an `overrides` registration `stylesheet` makes ahead of Nave's layers.
 */
const inversionAt = (stylesheet: string, conditions: readonly string[] = []): string =>
  viteInversion({ conditions, entry: undefined, layer: 'overrides', page: PAGE, stylesheet })

/**
 * The fixtures of the layer order criteria for the Vite check, each with what the default prints.
 */
const WARNING_FIXTURES: readonly (readonly [
  string,
  Bundle,
  Parameters<typeof expectedRecord>[0],
])[] = [
  ...MARKUP_ROWS.map(
    ({ row, head, stylesheet }) =>
      [
        `unreadable markup, row ${row}`,
        markupPage(head),
        { warnings: [viteUnreadableMarkup({ page: PAGE, stylesheet })] },
      ] as const,
  ),
  [
    'a path that reaches no file',
    markupPage('<link rel="stylesheet" href="/missing.css">'),
    { warnings: [viteUnreadable({ page: PAGE, url: '/missing.css' })] },
  ],
  [
    'another site’s URL',
    markupPage(`<link rel="stylesheet" href="${EXTERNAL}">`),
    { warnings: [viteUnreadable({ page: PAGE, url: EXTERNAL })] },
  ],
  [
    'a print stylesheet holding the statement, an unreadable one, then the entry (a condition row)',
    index(
      `<style media="print">${S}</style><link rel="stylesheet" href="https://cdn.example.test/f.css"><link rel="stylesheet" href="/assets/index.css">`,
      { 'assets/index.css': S },
    ),
    { warnings: [viteUnreadable({ page: PAGE, url: 'https://cdn.example.test/f.css' })] },
  ],
  [
    'a print stylesheet holding the statement, then an entry registering one layer (a condition row)',
    index(`<style media="print">${S}</style><link rel="stylesheet" href="/assets/index.css">`, {
      'assets/index.css': '@layer components.consumer { .c {} }',
    }),
    { warnings: [viteSomeLayers({ entry: undefined, page: PAGE })] },
  ],
  [
    'a page that registers some of the layers',
    index(PAGES.some),
    { warnings: [viteSomeLayers({ entry: undefined, page: PAGE })] },
  ],
]

const INVERTED_FIXTURES: readonly (readonly [string, Bundle, string])[] = [
  ['unconditional, inline', index(PAGES.inverted), inversionAt('<style> on line 1 of index.html')],
  [
    'a conditional registration ahead of the statement',
    index(page(`<style media="print">@layer overrides;</style><style>${S}</style>`)),
    inversionAt('<style> on line 1 of index.html', ['print']),
  ],
  [
    'a stylesheet of the bundle',
    index(page('<link rel="stylesheet" href="/assets/index.css">'), {
      'assets/index.css': `@layer overrides { .p {} }\n${S}`,
    }),
    inversionAt('assets/index.css'),
  ],
]

const SILENT_FIXTURES: readonly (readonly [string, Bundle])[] = [
  ['a client bundle with no HTML page (library mode)', bundleOf({}, { 'core.js': 'export {}' })],
  ['a page that holds', index(PAGES.holds)],
  ['a page with none of the layers', index(PAGES.silent)],
]

describe('AC-layer-order-strict-04: with the option absent or the default written, the record is the warnings the rows name', () => {
  it.each(WARNING_FIXTURES)(
    'AC-layer-order-strict-04: %s gives the same record under every default shape, equal to the composed one',
    (_name, bundle, expected) => {
      const records = DEFAULTS.map(([, options]) => buildOf(options, bundle))

      for (const record of records) {
        expect(record[0]).toEqual(expectedRecord(expected))
        expect(record[1]).toEqual(SILENT)
      }
    },
  )

  it.each(INVERTED_FIXTURES)(
    'AC-layer-order-strict-04: %s fails with the inversion text alone under every default shape',
    (_name, bundle, text) => {
      for (const [, options] of DEFAULTS) {
        const [generated] = buildOf(options, bundle)

        expect(generated).toEqual(expectedRecord({ error: text }))
      }
    },
  )

  it.each(SILENT_FIXTURES)(
    'AC-layer-order-strict-04: %s prints nothing under every default shape',
    (_name, bundle) => {
      for (const [, options] of DEFAULTS) {
        expect(buildOf(options, bundle)).toEqual([SILENT, SILENT])
      }
    },
  )

  it('AC-layer-order-strict-04: S-default-strict (the default read as the opt-in) and S-written (a written default read as the opt-in) each red a row', async () => {
    const strict = await loadVariant({
      vite: [["options.uncheckedLayerOrder ?? 'warn'", "options.uncheckedLayerOrder ?? 'error'"]],
    })
    const written = await loadVariant({
      vite: [
        [
          "options.uncheckedLayerOrder ?? 'warn'",
          "options.uncheckedLayerOrder === undefined ? 'warn' : 'error'",
        ],
      ],
    })
    const bundle = index(PAGES.some)
    const expected = expectedRecord({
      warnings: [viteSomeLayers({ entry: undefined, page: PAGE })],
    })

    expect(buildOf(undefined, bundle, strict)[0]).not.toEqual(expected)
    expect(buildOf({ uncheckedLayerOrder: 'warn' }, bundle, written)[0]).not.toEqual(expected)
    expect(buildOf(undefined, bundle, written)[0]).toEqual(expected)
  })
})

describe('AC-layer-order-strict-14: an inversion fails under both values, with the same record', () => {
  it.each(INVERTED_FIXTURES)('AC-layer-order-strict-14: %s', (_name, bundle, text) => {
    const written = buildOf({ uncheckedLayerOrder: 'warn' }, bundle)
    const optedIn = buildOf(OPT_IN, bundle)

    expect(optedIn).toEqual(written)
    expect(optedIn[0]).toEqual(expectedRecord({ error: text }))
    expect(optedIn[0].calls.map((call) => call.text).join('\n')).not.toContain(
      'uncheckedLayerOrder',
    )
  })

  it('AC-layer-order-strict-14: the green fixtures pass with nothing printed under both values', () => {
    for (const html of [PAGES.holds, PAGES.silent]) {
      for (const options of [{ uncheckedLayerOrder: 'warn' as const }, OPT_IN]) {
        expect(buildOf(options, index(html))).toEqual([SILENT, SILENT])
      }
    }
  })

  const TWO = bundleOf({ 'a-inverted.html': PAGES.inverted, 'b-some.html': PAGES.some })
  const INVERTED_TEXT = viteInversion({
    conditions: [],
    entry: undefined,
    layer: 'overrides',
    page: 'a-inverted.html',
    stylesheet: '<style> on line 1 of a-inverted.html',
  })

  it('AC-layer-order-strict-14: two pages, one inverted and one registering some: the default makes one error and one warning', () => {
    const [generated] = buildOf({ uncheckedLayerOrder: 'warn' }, TWO)

    expect(generated).toEqual(
      expectedRecord({
        error: INVERTED_TEXT,
        warnings: [viteSomeLayers({ entry: undefined, page: 'b-some.html' })],
      }),
    )
  })

  it('AC-layer-order-strict-14: the same two pages under the opt-in make one error holding both texts, each page once, and no warning', () => {
    const [generated] = buildOf(OPT_IN, TWO)
    const stop = viteSomeLayersError({ entry: undefined, page: 'b-some.html' })

    expect(generated.calls.map((call) => call.channel)).toEqual(['ctx.error'])
    expect(generated.message).toBe(`${INVERTED_TEXT}\n${stop}`)
    expect(generated.message.split('a-inverted.html').length - 1).toBeGreaterThan(0)
    expect(generated.message.split("registers some of Nave's seven layers").length - 1).toBe(1)
    expect(generated.message.split("are out of Nave's order").length - 1).toBe(1)
  })

  it('AC-layer-order-strict-14: S-inversion-twice (a stop added to an inverted page) reds the one-error row', async () => {
    const twice = await loadVariant({
      'vite-layer-order': [
        [
          REPORT,
          "const report = place.uncheckedLayerOrder === 'error' ? { ...failingReportOf(read), errors: [...read.errors, ...failingReportOf(read).errors] } : read",
        ],
      ],
    })
    const [generated] = buildOf(OPT_IN, TWO, twice)

    expect(generated.message).not.toBe(
      `${INVERTED_TEXT}\n${viteSomeLayersError({ entry: undefined, page: 'b-some.html' })}`,
    )
  })
})

/**
 * The sentinel warning of the scratch checks, which no message function returns and which has no
 * failure twin of its own.
 */
const SENTINEL = 'nave: the layer order on SENTINEL-PAGE was not checked.'
const SENTINEL_STOP = `nave: ${FAILS} the layer order on SENTINEL-PAGE was not checked.`
const READ = 'const read = reportOf(readings, (page) => pageEntry(ctx, bundle, place.root, page))'
const REPORT = "const report = place.uncheckedLayerOrder === 'error' ? failingReportOf(read) : read"

/**
 * `text` as a JavaScript string literal for the scratch source, with the characters that could end
 * the literal or the surrounding code written as escapes.
 */
const literalOf = (text: string): string =>
  JSON.stringify(text).replaceAll(
    /[<>/\u{2028}\u{2029}]/gu,
    (char) => String.raw`\u${char.codePointAt(0)!.toString(16).padStart(4, '0')}`,
  )

/**
 * A mutation that makes the warnings holding `marker` stay warnings under the opt-in, every other
 * warning a failure as before.
 */
const leaving = (marker: string): readonly [string, string] => [
  REPORT,
  `const report = place.uncheckedLayerOrder === 'error' ? ((all) => ({ errors: [...all.errors, ...all.warnings.filter((text) => !text.includes(${literalOf(marker)})).map((text) => failureOf(text))], warnings: all.warnings.filter((text) => text.includes(${literalOf(marker)})) }))(read) : read`,
]

/**
 * Mutations that add the sentinel to the warnings the check returns.
 */
const ADD_SENTINEL: readonly (readonly [string, string])[] = [
  [
    READ,
    `const read = ((report) => ({ errors: report.errors, warnings: [...report.warnings, ${literalOf(SENTINEL)}] }))(reportOf(readings, (page) => pageEntry(ctx, bundle, place.root, page)))`,
  ],
]

const ALL_REASONS = bundleOf({
  'a-unreadable.html': PAGES.external,
  'b-markup.html': page(`<link rel="stylesheet" href="/o&period;css"><style>${S}</style>`),
  'c-some.html': PAGES.some,
})

/**
 * The text each page of `ALL_REASONS` gets, as a warning and as a failure.
 */
const REASONS = [
  viteUnreadable({ page: 'a-unreadable.html', url: EXTERNAL }),
  viteUnreadableMarkup({ page: 'b-markup.html', stylesheet: '/o&period;css' }),
  viteSomeLayers({ entry: undefined, page: 'c-some.html' }),
] as const

describe('AC-layer-order-strict-15: every warning the check prints becomes a stop by construction, once', () => {
  it('AC-layer-order-strict-15: a sentinel warning added to the check is a warning by default and a stop under the opt-in', async () => {
    const sentinel = await loadVariant({ 'vite-layer-order': ADD_SENTINEL })
    const byDefault = buildOf(undefined, index(PAGES.holds), sentinel)[0]
    const optedIn = buildOf(OPT_IN, index(PAGES.holds), sentinel)[0]

    expect(byDefault).toEqual(expectedRecord({ warnings: [SENTINEL] }))
    expect(optedIn).toEqual(expectedRecord({ error: SENTINEL_STOP }))
  })

  it('AC-layer-order-strict-15: under the opt-in each reason is one failure text and its warning text appears nowhere, with the sentinel counted too', async () => {
    const sentinel = await loadVariant({ 'vite-layer-order': ADD_SENTINEL })
    const [generated] = buildOf(OPT_IN, ALL_REASONS, sentinel)

    expect(generated.calls.map((call) => call.channel)).toEqual(['ctx.error'])
    for (const warning of [...REASONS, SENTINEL]) {
      expect(generated.message.split(failureOf(warning)).length - 1).toBe(1)
      expect(generated.message.replaceAll(failureOf(warning), '')).not.toContain(warning)
    }
  })

  it('AC-layer-order-strict-15: under the default each reason is one warning and no failure text of the criteria is printed anywhere', async () => {
    const sentinel = await loadVariant({ 'vite-layer-order': ADD_SENTINEL })
    const [generated] = buildOf({ uncheckedLayerOrder: 'warn' }, ALL_REASONS, sentinel)

    expect(generated.outcome).toBe('resolved')
    expect(generated.calls.map((call) => call.channel)).toEqual(
      Array.from({ length: 4 }).fill('ctx.warn'),
    )
    for (const call of generated.calls) expect(call.text).not.toContain(FAILS)
    expect(new Set(generated.calls.map((call) => call.text))).toEqual(
      new Set([...REASONS, SENTINEL]),
    )
  })

  it('AC-layer-order-strict-15: S-both, S-warn-kept and S-list each red a clause', async () => {
    const both = await loadVariant({
      'vite-layer-order': [
        ...ADD_SENTINEL,
        [
          'for (const warning of report.warnings) ctx.warn(warning)',
          'for (const warning of read.warnings) ctx.warn(warning)',
        ],
      ],
    })
    const kept = await loadVariant({
      'vite-layer-order': [
        ...ADD_SENTINEL,
        [
          REPORT,
          "const report = place.uncheckedLayerOrder === 'error' ? { ...failingReportOf(read), warnings: read.warnings } : read",
        ],
      ],
    })
    const list = await loadVariant({
      'vite-layer-order': [...ADD_SENTINEL, leaving('SENTINEL')],
    })

    for (const make of [both, kept]) {
      const [generated] = buildOf(OPT_IN, ALL_REASONS, make)

      expect(generated.calls.some((call) => call.channel === 'ctx.warn')).toBe(true)
    }
    const [listed] = buildOf(OPT_IN, ALL_REASONS, list)
    const stopOnly = expectedRecord({ error: listed.message })

    expect(listed.message).not.toContain(SENTINEL_STOP)
    expect(listed.calls).toEqual([{ channel: 'ctx.warn', text: SENTINEL }, ...stopOnly.calls])
  })
})

/**
 * The page of a row of the unreadable criteria, with its failure under the opt-in.
 */
describe('AC-layer-order-strict-20: under the opt-in, a stylesheet whose HTML the build cannot read fails with the markup text', () => {
  it.each(MARKUP_ROWS)(
    'AC-layer-order-strict-20: row $row holds one error, the markup text, and no warning',
    ({ head, stylesheet }) => {
      const [generated] = buildOf(OPT_IN, markupPage(head))

      expect(generated).toEqual(
        expectedRecord({ error: viteUnreadableMarkupError({ page: PAGE, stylesheet }) }),
      )
      expect(generated.calls.some((call) => call.channel === 'ctx.warn')).toBe(false)
    },
  )

  it.each(['/missing.css', EXTERNAL])(
    'AC-layer-order-strict-20: the %s control holds one error, viteUnreadableError’s text, and not the markup text',
    (url) => {
      const [generated] = buildOf(OPT_IN, markupPage(`<link rel="stylesheet" href="${url}">`))

      expect(generated).toEqual(expectedRecord({ error: viteUnreadableError({ page: PAGE, url }) }))
      expect(generated.message).not.toContain(
        viteUnreadableMarkupError({ page: PAGE, stylesheet: url }),
      )
    },
  )

  it.each(MARKUP_ROWS)(
    'AC-layer-order-strict-20: row $row’s readable control is inverted as under the default, and with the statement first nothing is printed',
    ({ control, controlName, head }) => {
      const written = buildOf({ uncheckedLayerOrder: 'warn' }, markupPage(control))
      const optedIn = buildOf(OPT_IN, markupPage(control))

      expect(optedIn).toEqual(written)
      expect(optedIn[0]).toEqual(expectedRecord({ error: inversionAt(controlName) }))
      expect(
        buildOf(OPT_IN, index(`<html><head><style>${S}</style>${head}</head></html>`)),
      ).toEqual([SILENT, SILENT])
    },
  )

  it.each(MARKUP_ROWS)(
    'AC-layer-order-strict-20: row $row under the default is AC-52’s warning',
    ({ head, stylesheet }) => {
      const [generated] = buildOf(undefined, markupPage(head))

      expect(generated).toEqual(
        expectedRecord({ warnings: [viteUnreadableMarkup({ page: PAGE, stylesheet })] }),
      )
    },
  )

  /**
   * What the scratch readers print for the page, as failures.
   */
  const readings = (bundle: Bundle) => {
    const texts = Object.fromEntries(
      Object.entries(bundle).map(([name, entry]) => [
        name,
        entry.type === 'asset' ? entry.source : entry.code,
      ]),
    )
    return htmlPages(texts).map(({ page: name }) => ({
      page: name,
      result: readPage(name, texts, { base: '/', readPublic: () => {} }),
    }))
  }

  it('AC-layer-order-strict-20: M-one-text and M-markup-all, under the opt-in, key the wrong texts and red the rows', () => {
    for (const { head, stylesheet } of MARKUP_ROWS) {
      const wrong = mOneText(readings(markupPage(head))).warnings.map(failureOf)

      expect(wrong).not.toEqual([viteUnreadableMarkupError({ page: PAGE, stylesheet })])
    }
    for (const url of ['/missing.css', EXTERNAL]) {
      const wrong = mMarkupAll(
        readings(markupPage(`<link rel="stylesheet" href="${url}">`)),
      ).warnings.map(failureOf)

      expect(wrong).not.toEqual([viteUnreadableError({ page: PAGE, url })])
    }
  })

  it('AC-layer-order-strict-20: S-skip-markup (the markup stop left a warning) reds rows a to e', async () => {
    const skipping = await loadVariant({
      'vite-layer-order': [leaving('well enough to tell')],
    })

    for (const { head } of MARKUP_ROWS) {
      expect(buildOf(OPT_IN, markupPage(head), skipping)[0].outcome).toBe('resolved')
    }
  })
})

describe('AC-layer-order-strict-19: under the opt-in a page the check cannot read, or that registers some layers, fails with its own text', () => {
  it.each([
    [
      'another site’s stylesheet',
      page(`<link rel="stylesheet" href="${EXTERNAL}"><style>${S}</style>`),
    ],
    [
      'a path that reaches no file',
      page(`<link rel="stylesheet" href="/missing.css"><style>${S}</style>`),
    ],
  ])(
    'AC-layer-order-strict-19: %s: one error naming the page and the URL, no warning',
    (_name, html) => {
      const url = html.includes(EXTERNAL) ? EXTERNAL : '/missing.css'
      const [generated] = buildOf(OPT_IN, index(html))

      expect(generated).toEqual(expectedRecord({ error: viteUnreadableError({ page: PAGE, url }) }))
    },
  )

  it('AC-layer-order-strict-19: a page registering some layers: one error, viteSomeLayersError’s text', () => {
    const [generated] = buildOf(OPT_IN, index(PAGES.some))

    expect(generated).toEqual(
      expectedRecord({ error: viteSomeLayersError({ entry: undefined, page: PAGE }) }),
    )
  })

  it('AC-layer-order-strict-19: the first URL only is named when a page loads two', () => {
    const second = 'https://cdn.example.test/b.css'
    const [generated] = buildOf(
      OPT_IN,
      index(
        page(
          `<link rel="stylesheet" href="${EXTERNAL}"><link rel="stylesheet" href="${second}"><style>${S}</style>`,
        ),
      ),
    )

    expect(generated.message).toBe(viteUnreadableError({ page: PAGE, url: EXTERNAL }))
  })

  it('AC-layer-order-strict-19: the remedy (the statement first in the head) passes under the opt-in with nothing printed', () => {
    for (const head of [
      `<link rel="stylesheet" href="${EXTERNAL}">`,
      '<link rel="stylesheet" href="/missing.css">',
    ]) {
      expect(buildOf(OPT_IN, index(page(`<style>${S}</style>${head}`)))).toEqual([SILENT, SILENT])
    }
  })

  it('AC-layer-order-strict-19: one bundle holding an unreadable page and a some-layers page fails once, its one error holding both texts, each page once', () => {
    const bundle = bundleOf({
      'a-unreadable.html': PAGES.external,
      'b-some.html': PAGES.some,
    })
    const [generated] = buildOf(OPT_IN, bundle)

    expect(generated.calls.map((call) => call.channel)).toEqual(['ctx.error'])
    expect(generated.message).toBe(
      [
        viteUnreadableError({ page: 'a-unreadable.html', url: EXTERNAL }),
        viteSomeLayersError({ entry: undefined, page: 'b-some.html' }),
      ].join('\n'),
    )
  })

  it('AC-layer-order-strict-19: S-skip-unreadable and S-skip-vite-some each leave their page a warning', async () => {
    const skipping = async (marker: string) =>
      loadVariant({
        'vite-layer-order': [leaving(marker)],
      })
    const unreadable = await skipping('The build reads only the CSS files it writes')
    const some = await skipping("registers some of Nave's seven layers")

    expect(buildOf(OPT_IN, index(PAGES.external), unreadable)[0].outcome).toBe('resolved')
    expect(buildOf(OPT_IN, index(PAGES.some), some)[0].outcome).toBe('resolved')
    expect(buildOf(OPT_IN, index(PAGES.some), unreadable)[0].outcome).toBe('threw')
  })
})

describe('AC-layer-order-strict-21: a client environment that wrote no HTML page fails once, a server one stays silent', () => {
  const NONE = bundleOf({}, { 'core.js': 'export {}' })

  /**
   * One environment's outputs, each generated in turn, and then its bundle closing.
   */
  function outputs(
    options: NaveViteOptions | undefined,
    bundles: readonly Bundle[],
    make?: typeof navePlugin,
  ): readonly Printout[] {
    const driver = drive(options, make)
    const environment = driver.environment()
    const generated = bundles.map((bundle) => driver.generate(environment, bundle))
    return [...generated, driver.close(environment)]
  }

  it('AC-layer-order-strict-21: one client environment with no HTML page fails once, when its bundle closes, under the opt-in', () => {
    const records = outputs(OPT_IN, [NONE])

    expect(records[0]).toEqual(SILENT)
    expect(records[1]).toEqual(expectedRecord({ error: viteNoPagesError('client') }))
  })

  it('AC-layer-order-strict-21: the environment’s own name is the one the text names', () => {
    const driver = drive(OPT_IN)
    const environment = driver.environment('browser')

    expect(driver.generate(environment, NONE)).toEqual(SILENT)
    expect(driver.close(environment).message).toBe(viteNoPagesError('browser'))
  })

  it('AC-layer-order-strict-21: under the default (written or absent) nothing is printed', () => {
    for (const [, options] of DEFAULTS) {
      expect(outputs(options, [NONE, NONE])).toEqual([SILENT, SILENT, SILENT])
    }
  })

  it('AC-layer-order-strict-21: a server environment stays silent under the opt-in', () => {
    const [generated, closed] = buildOf(OPT_IN, NONE, undefined, 'server')

    expect(generated).toEqual(SILENT)
    expect(closed).toEqual(SILENT)
  })

  it('AC-layer-order-strict-21: two outputs, the first holding an HTML page that holds and the second none, do not fail', () => {
    const driver = drive(OPT_IN)
    const environment = driver.environment()
    for (const bundle of [index(PAGES.holds), NONE]) {
      // Vite 8 calls `buildStart` before each output, not once for the build.
      driver.start(environment)
      expect(driver.generate(environment, bundle)).toEqual(SILENT)
    }
    expect(driver.close(environment)).toEqual(SILENT)
  })

  it('AC-layer-order-strict-21: two outputs holding none fail once, with one text, never once per output', () => {
    const records = outputs(OPT_IN, [NONE, NONE])
    const errors = records.flatMap((record) =>
      record.calls.filter((call) => call.channel === 'ctx.error'),
    )

    expect(errors).toEqual([{ channel: 'ctx.error', text: viteNoPagesError('client') }])
    expect(records[2]!.outcome).toBe('threw')
  })

  it('AC-layer-order-strict-21: an environment whose same pass already raises an error ends with that error alone, under both values', () => {
    const directive = bundleOf({}, { 'assets/x.css': '.a { @nave flex; }' })
    for (const options of [undefined, OPT_IN]) {
      const records = outputs(options, [directive])
      const texts = records.flatMap((record) => record.calls.map((call) => call.text))

      expect(records[0]!.outcome).toBe('threw')
      expect(texts).toHaveLength(1)
      expect(texts[0]).toContain('@nave')
      expect(texts[0]).not.toContain('the layer order')
      expect(texts.join('\n')).not.toContain(viteNoPagesError('client'))
      expect(records[1]).toEqual(SILENT)
    }
  })

  it('AC-layer-order-strict-21: an environment another plugin already failed adds no failure of its own at closing', () => {
    const driver = drive(OPT_IN)
    const environment = driver.environment()

    expect(driver.generate(environment, NONE)).toEqual(SILENT)
    expect(driver.failed(environment)).toEqual(SILENT)
    expect(driver.close(environment)).toEqual(SILENT)
  })

  const DIRECTIVE = bundleOf({}, { 'assets/x.css': '.a { @nave flex; }' })

  it('AC-layer-order-strict-21: a second output that fails its own check leaves nothing for the close to add', () => {
    const driver = drive(OPT_IN)
    const environment = driver.environment()

    expect(driver.generate(environment, NONE)).toEqual(SILENT)
    expect(driver.generate(environment, DIRECTIVE).outcome).toBe('threw')
    expect(driver.close(environment)).toEqual(SILENT)
  })

  it('AC-layer-order-strict-21: a closed environment starts again, so a failed build does not silence the next', () => {
    const driver = drive(OPT_IN)
    const environment = driver.environment()
    driver.generate(environment, index(PAGES.inverted))
    driver.close(environment)

    expect(driver.generate(environment, NONE)).toEqual(SILENT)
    expect(driver.close(environment)).toEqual(expectedRecord({ error: viteNoPagesError('client') }))
  })

  it('AC-layer-order-strict-21: a rebuild that starts after a failed one with no close judges its own outputs alone', () => {
    const driver = drive(OPT_IN)
    const environment = driver.environment()
    driver.generate(environment, index(PAGES.inverted))
    driver.start(environment)
    driver.generate(environment, NONE)

    expect(driver.close(environment).message).toBe(viteNoPagesError('client'))
  })

  it('AC-layer-order-strict-21: under build.watch the text goes to the logger once per rebuild, and nothing is thrown', () => {
    const driver = drive(OPT_IN)
    const environment = driver.environment('client', 'client', {})

    for (let rebuild = 0; rebuild < 2; rebuild += 1) {
      driver.start(environment)
      expect(driver.generate(environment, NONE)).toEqual(SILENT)
      expect(driver.close(environment)).toEqual({
        calls: [{ channel: 'logger.error', text: viteNoPagesError('client') }],
        outcome: 'resolved',
        message: '',
      })
    }
  })

  it('AC-layer-order-strict-21: under build.watch, the default and a server environment print nothing', () => {
    for (const [options, consumer] of [
      [{ uncheckedLayerOrder: 'warn' }, 'client'],
      [OPT_IN, 'server'],
    ] as const) {
      const driver = drive(options)
      const environment = driver.environment(consumer, consumer, {})

      expect(driver.generate(environment, NONE)).toEqual(SILENT)
      expect(driver.close(environment)).toEqual(SILENT)
    }
  })

  it.each([
    ['the default first', [undefined, OPT_IN]],
    ['the opt-in first', [OPT_IN, undefined]],
  ] as const)(
    'AC-layer-order-strict-21: two navePlugin() entries, %s, fail the build once between them',
    (_order, [first, second]) => {
      const drivers = [drive(first), drive(second)] as const
      const environment = drivers[0].environment()
      for (const driver of drivers) driver.generate(environment, NONE)
      const errors = drivers
        .flatMap((driver) => driver.close(environment).calls)
        .filter((call) => call.channel === 'ctx.error')

      expect(errors).toEqual([{ channel: 'ctx.error', text: viteNoPagesError('client') }])
    },
  )

  it('AC-layer-order-strict-21: an inversion in the same output ends the build with that inversion alone, no no-page text', () => {
    const driver = drive(OPT_IN)
    const environment = driver.environment()
    const generated = driver.generate(environment, index(PAGES.inverted))

    expect(generated.calls.map((call) => call.text)).toEqual([
      inversionAt('<style> on line 1 of index.html'),
    ])
    expect(driver.close(environment)).toEqual(SILENT)
  })

  it('AC-layer-order-strict-21: S-skip-no-html (nothing fails) reds the library-shaped record', async () => {
    const skipping = await loadVariant({
      'vite-bundle': [['else ctx.error({ message })', 'else return']],
    })

    expect(outputs(OPT_IN, [NONE], skipping)[1]).toEqual(SILENT)
  })

  it('AC-layer-order-strict-21: S-server-html (a server environment failed for writing no HTML) reds the server record', async () => {
    const server = await loadVariant({
      'vite-bundle': [
        [
          "if (pages.finished < pages.started || environment.config.consumer !== 'client') return",
          'if (pages.finished < pages.started) return',
        ],
      ],
    })

    expect(buildOf(OPT_IN, NONE, server, 'server')[1].outcome).toBe('threw')
  })

  it('AC-layer-order-strict-21: S-per-output (decided for each output) fails the output after one that held a page', async () => {
    const perOutput = await loadVariant({
      'vite-bundle': [
        [
          'pages.held ||= hasHtmlPage(seen.bundle)',
          "pages.held ||= hasHtmlPage(seen.bundle)\n      if (!hasHtmlPage(seen.bundle) && context.uncheckedLayerOrder === 'error' && ctx.environment?.config.consumer === 'client') ctx.error({ message: viteNoPagesError(ctx.environment.name) })",
        ],
      ],
    })

    expect(outputs(OPT_IN, [index(PAGES.holds), NONE], perOutput)[1]!.outcome).toBe('threw')
  })
})

describe('AC-layer-order-strict-23: the layer order case follows the option whatever onUnknown says', () => {
  const ON_UNKNOWN = ['error', 'warn', 'ignore'] as const
  const OPTIONS = [undefined, 'warn', 'error'] as const

  it.each(ON_UNKNOWN.flatMap((onUnknown) => OPTIONS.map((value) => ({ onUnknown, value }))))(
    'AC-layer-order-strict-23: onUnknown $onUnknown with the option $value',
    ({ onUnknown, value }) => {
      const [generated] = buildOf(
        { onUnknown, ...(value !== undefined && { uncheckedLayerOrder: value }) },
        index(PAGES.some),
      )

      expect(generated).toEqual(
        value === 'error'
          ? expectedRecord({ error: viteSomeLayersError({ entry: undefined, page: PAGE }) })
          : expectedRecord({ warnings: [viteSomeLayers({ entry: undefined, page: PAGE })] }),
      )
    },
  )

  it('AC-layer-order-strict-23: S-coupled (the option read only under onUnknown error) reds the pairs where onUnknown is not error', async () => {
    const coupled = await loadVariant({
      vite: [
        [
          "options.uncheckedLayerOrder ?? 'warn'",
          "(options.onUnknown === 'error' || options.onUnknown === undefined ? options.uncheckedLayerOrder : undefined) ?? 'warn'",
        ],
      ],
    })
    const outcomes = ON_UNKNOWN.map(
      (onUnknown) =>
        buildOf({ onUnknown, uncheckedLayerOrder: 'error' }, index(PAGES.some), coupled)[0].outcome,
    )

    expect(outcomes).toEqual(['threw', 'resolved', 'resolved'])
  })
})

describe('AC-layer-order-strict-24: the option applies as under atomic used when the plugin ships every atom', () => {
  it.each(['all', 'used'] as const)(
    'AC-layer-order-strict-24: atomic %s: a page registering some layers warns by default and fails under the opt-in; an inversion fails under both; a client with no page fails under the opt-in',
    (atomic) => {
      const some = index(PAGES.some)

      expect(buildOf({ atomic }, some)[0]).toEqual(
        expectedRecord({ warnings: [viteSomeLayers({ entry: undefined, page: PAGE })] }),
      )
      expect(buildOf({ atomic, uncheckedLayerOrder: 'error' }, some)[0]).toEqual(
        expectedRecord({ error: viteSomeLayersError({ entry: undefined, page: PAGE }) }),
      )
      for (const options of [{ atomic }, { atomic, uncheckedLayerOrder: 'error' as const }]) {
        expect(buildOf(options, index(PAGES.inverted))[0].outcome).toBe('threw')
      }
      expect(
        buildOf(
          { atomic, uncheckedLayerOrder: 'error' },
          bundleOf({}, { 'core.js': 'export {}' }),
        )[1],
      ).toEqual(expectedRecord({ error: viteNoPagesError('client') }))
    },
  )

  it('AC-layer-order-strict-24: S-used-only (the option read only under atomic used) reds the all builds', async () => {
    const usedOnly = await loadVariant({
      vite: [
        [
          "options.uncheckedLayerOrder ?? 'warn'",
          "(options.atomic === 'all' ? undefined : options.uncheckedLayerOrder) ?? 'warn'",
        ],
      ],
    })

    expect(
      buildOf({ atomic: 'all', uncheckedLayerOrder: 'error' }, index(PAGES.some), usedOnly)[0]
        .outcome,
    ).toBe('resolved')
    expect(
      buildOf({ atomic: 'used', uncheckedLayerOrder: 'error' }, index(PAGES.some), usedOnly)[0]
        .outcome,
    ).toBe('threw')
  })
})
