/**
 * The layer order reader of `@navecss/core/collect` on hand-written texts (AC-layer-order-guard-02
 * to -07, the reader's half of -40, and -42). It replays the layers a page registers, in document
 * order, and returns data: whether Nave's order holds, is inverted (naming the offending layer, the
 * stylesheet and the condition it sits under), or cannot be told (naming the stylesheet it could
 * not read), with how many of Nave's seven names the page registered. Every verdict is the reader's
 * result; no assertion looks for the order statement's bytes. The mutants each row names come from
 * `helpers/layer-order-mutants.ts`.
 */
import { isDeepStrictEqual } from 'node:util'
import { describe, expect, it } from 'vitest'

import {
  type ImportedText,
  type LayerOrder,
  type LayerOrderEntry,
  replayLayerOrder,
  type UnreadableText,
} from '../src/collect.ts'
import { layersStatement } from './helpers/astro-readme.ts'
import { mClosingList } from './helpers/layer-order-import-mutants.ts'
import {
  mInnerOnly,
  mLast,
  mLawful,
  mMentions,
  mOrder,
  mReaderDrops,
  mSkipImport,
  mSubsetExempt,
  mTransparent,
  NAVE_NAMES,
} from './helpers/layer-order-mutants.ts'
import { mNamesSibling } from './helpers/layer-order-sublayer-mutants.ts'

const STATEMENT = layersStatement()

/**
 * A stylesheet the reader can read.
 */
const sheet = (stylesheet: string, css: string, conditions?: readonly string[]): LayerOrderEntry =>
  conditions === undefined ? { stylesheet, css } : { stylesheet, css, conditions }

/**
 * A stylesheet whose text could not be read.
 */
const unread = (stylesheet: string): LayerOrderEntry => ({ stylesheet, unreadable: true })

/**
 * `bad`'s two component stylesheets in one, the probes of convention 2.
 */
const COMPONENTS = sheet(
  'components.css',
  '@layer overrides {\n  #probe-o { display: block; }\n}\n@layer components.consumer {\n  #probe-c { display: block; }\n}\n',
)

/**
 * The Quick start's stylesheet as a build writes it: the statement, then the layers it fills.
 */
const APP = sheet(
  'app.css',
  `${STATEMENT}\n@layer reset { html { color: black } }\n@layer atomic { .nave-hidden { display: none } }\n`,
)

/**
 * The order statement as the last stylesheet of a row.
 */
const NAVE = sheet('nave.css', STATEMENT)

type ReaderFn = (entries: readonly LayerOrderEntry[]) => LayerOrder

/**
 * `css` as the first stylesheet, then the order statement.
 */
function firstThenNave(css: string, reader: ReaderFn = replayLayerOrder): LayerOrder {
  return reader([sheet('first.css', css), NAVE])
}

/**
 * `css` as the page's one stylesheet.
 */
function pageOf(css: string, reader: ReaderFn = replayLayerOrder): LayerOrder {
  return reader([sheet('page.css', css)])
}

/**
 * `css` with the order statement after it, as the page's one stylesheet.
 */
function withStatement(css: string, reader: ReaderFn = replayLayerOrder): LayerOrder {
  return pageOf(`${css}\n${STATEMENT}`, reader)
}

/**
 * Reads `local.css` as a build that inlined it would: its own text at the `@import`'s position.
 */
function readLocal(url: string): ImportedText | undefined {
  return url === 'local.css' ? { stylesheet: 'local.css', css: '@layer overrides {}' } : undefined
}

/**
 * A host's reader that marks every target it is asked for as one it will not inline.
 */
const refuse = (): UnreadableText => ({ mark: 'not inlined' })

describe('AC-layer-order-guard-02: the reader returns data with three outcomes and a count', () => {
  it('(a) bad: inverted, naming components.css and the layer registered earliest out of order', () => {
    expect(replayLayerOrder([COMPONENTS, APP])).toEqual({
      outcome: 'inverted',
      count: 'all',
      registered: [
        'overrides',
        'components.consumer',
        'tokens.defaults',
        'tokens.presets',
        'reset',
        'atomic',
        'components.nave',
      ],
      layer: 'overrides',
      stylesheet: 'components.css',
    })
  })

  it('(b) the same list swapped holds, with the count "all"', () => {
    expect(replayLayerOrder([APP, COMPONENTS])).toEqual({
      outcome: 'holds',
      count: 'all',
      registered: [...NAVE_NAMES],
    })
  })

  it('(c) an unreadable stylesheet before all seven names: cannot tell, naming it', () => {
    expect(replayLayerOrder([unread('ext.css'), APP])).toMatchObject({
      outcome: 'cannot-tell',
      stylesheet: 'ext.css',
    })
  })

  it('(d) an unreadable stylesheet after all seven names: holds, with the count "all"', () => {
    expect(replayLayerOrder([APP, unread('ext.css')])).toEqual({
      outcome: 'holds',
      count: 'all',
      registered: [...NAVE_NAMES],
    })
  })

  it('every result is an object of data, never a string, and holds no printed remedy', () => {
    for (const entries of [[COMPONENTS, APP], [APP], [unread('ext.css'), APP]]) {
      const read = replayLayerOrder(entries)

      expect(typeof read).toBe('object')
      expect(['holds', 'inverted', 'cannot-tell']).toContain(read.outcome)
      expect(['none', 'some', 'all']).toContain(read.count)
      expect(JSON.stringify(read)).not.toMatch(/import|README|first in|nave:/i)
    }
  })

  it('the same list run twice returns deep-equal results', () => {
    expect(replayLayerOrder([COMPONENTS, APP])).toEqual(replayLayerOrder([COMPONENTS, APP]))
    expect(replayLayerOrder([unread('ext.css'), APP])).toEqual(
      replayLayerOrder([unread('ext.css'), APP]),
    )
  })

  it('control: (d), app.css first then an unreadable stylesheet, holds; M-order reds it', () => {
    expect(replayLayerOrder([APP, unread('ext.css')]).outcome).toBe('holds')
    expect(mOrder([APP, unread('ext.css')]).outcome).toBe('cannot-tell')
  })
})

describe('AC-layer-order-guard-03: a consumer’s own layer registered first is lawful', () => {
  const rows = {
    a: '@layer vendor;',
    b: '@layer vendor, overrides;',
    c: '@layer vendor { @layer components.consumer { .x { color: red } } }',
    d: '@layer tokens.defaults; @layer vendor;',
  }

  it('rows a, c and d hold', () => {
    expect(firstThenNave(rows.a).outcome).toBe('holds')
    expect(firstThenNave(rows.c).outcome).toBe('holds')
    expect(firstThenNave(rows.d).outcome).toBe('holds')
  })

  it('row b names overrides, not vendor, as the offender', () => {
    expect(firstThenNave(rows.b)).toMatchObject({
      outcome: 'inverted',
      layer: 'overrides',
      stylesheet: 'first.css',
    })
  })

  it('control: row a with overrides in place of vendor returns the offender', () => {
    expect(firstThenNave('@layer overrides;')).toMatchObject({
      outcome: 'inverted',
      layer: 'overrides',
    })
  })

  it('M-lawful reds rows a, c and d; M-last reds row c', () => {
    expect(firstThenNave(rows.a, mLawful).outcome).toBe('inverted')
    expect(firstThenNave(rows.c, mLawful).outcome).toBe('inverted')
    expect(firstThenNave(rows.d, mLawful).outcome).toBe('inverted')
    expect(firstThenNave(rows.c, mLast).outcome).toBe('inverted')
  })
})

/**
 * `bad`'s shape with the offending `overrides` registration wrapped in `wrapper`.
 */
const wrapped = (wrapper: (inner: string) => string): LayerOrderEntry[] => [
  sheet('components.css', wrapper('@layer overrides { #probe-o { display: block; } }')),
  APP,
]

const TRUE_WRAPPERS = {
  a: (inner: string) => `@media screen { ${inner} }`,
  b: (inner: string) => `@supports (display: block) { ${inner} }`,
  c: (inner: string) => `@container (min-width: 0px) { ${inner} }`,
  d: (inner: string) => `@scope (body) { ${inner} }`,
  e: (inner: string) => `.a { ${inner} }`,
  f: () => '@media screen { @layer overrides; }',
}

describe('AC-layer-order-guard-04: a conditional @layer registers (a true condition), the reader’s half', () => {
  it.each(Object.entries(TRUE_WRAPPERS))('row %s returns the offender', (_row, wrapper) => {
    expect(replayLayerOrder(wrapped(wrapper))).toMatchObject({
      outcome: 'inverted',
      layer: 'overrides',
      stylesheet: 'components.css',
    })
  })

  it.each(Object.entries(TRUE_WRAPPERS))('M-transparent holds on row %s', (_row, wrapper) => {
    expect(mTransparent(wrapped(wrapper)).outcome).toBe('holds')
  })
})

describe('AC-layer-order-guard-05: a false condition is counted too', () => {
  // This row pins a documented limit: the reader does not evaluate conditions, so a layer
  // under a condition that is false where the page is viewed still counts, and the build can fail
  // a page whose order holds in the browser. Changing it changes the documented behaviour.
  it.each([
    ['@media print', (inner: string) => `@media print { ${inner} }`],
    ['@media (min-width: 99999px)', (inner: string) => `@media (min-width: 99999px) { ${inner} }`],
    [
      '@supports not (display: block)',
      (inner: string) => `@supports not (display: block) { ${inner} }`,
    ],
  ])('residual: under %s the reader still returns the offender', (_name, wrapper) => {
    expect(replayLayerOrder(wrapped(wrapper))).toMatchObject({
      outcome: 'inverted',
      layer: 'overrides',
    })
  })
})

describe('AC-layer-order-guard-06: @import ... layer(name) counts, and a bare parent counts', () => {
  it('layer(overrides), a components block and a reset statement first return the offender', () => {
    expect(firstThenNave('@import url(vendor.css) layer(overrides);')).toMatchObject({
      outcome: 'inverted',
      layer: 'overrides',
    })
    expect(firstThenNave('@layer components { }')).toMatchObject({
      outcome: 'inverted',
      layer: 'components',
    })
    expect(firstThenNave('@layer reset;')).toMatchObject({ outcome: 'inverted', layer: 'reset' })
  })

  it('tokens first holds: it is the contract’s own first position', () => {
    expect(firstThenNave('@layer tokens;').outcome).toBe('holds')
  })

  it('control: a bare @layer vendor; first holds', () => {
    expect(firstThenNave('@layer vendor;').outcome).toBe('holds')
  })
})

describe('AC-layer-order-guard-07: the count is none, some or all, and a partial page is data', () => {
  const SOME =
    '/* tokens.defaults tokens.presets reset atomic components.nave */\n@layer components.consumer { .c { color: red } }\n@layer overrides { .o { color: red } }'

  it('(a) none, (b) some, (c) all hold; (d) all with atomic after components.nave is inverted', () => {
    expect(pageOf('@layer vendor { .v { color: red } }')).toEqual({
      outcome: 'holds',
      count: 'none',
      registered: [],
    })
    expect(pageOf(SOME)).toEqual({
      outcome: 'holds',
      count: 'some',
      registered: ['components.consumer', 'overrides'],
      partial: true,
    })
    expect(pageOf(STATEMENT)).toMatchObject({ outcome: 'holds', count: 'all' })
    expect(
      pageOf(
        '@layer tokens.defaults, tokens.presets, reset, components.nave, atomic, components.consumer, overrides;',
      ),
    ).toMatchObject({ outcome: 'inverted', count: 'all', layer: 'components.nave' })
  })

  it('(e) only the two token layers: holds, "some", with those two names, and not reported as registering some', () => {
    expect(pageOf('@layer tokens.defaults { :root { --a: 1 } }\n@layer tokens.presets;')).toEqual({
      outcome: 'holds',
      count: 'some',
      registered: ['tokens.defaults', 'tokens.presets'],
    })
  })

  it.each([
    ['(f) only tokens.presets', '@layer tokens.presets { :root { --b: 1 } }', 'tokens.presets'],
    ['(g) only tokens.defaults', '@layer tokens.defaults { :root { --a: 1 } }', 'tokens.defaults'],
  ])(
    '%s: holds, "some", with its one name, and reported as registering some (the exemption is both token layers, exactly)',
    (_row, css, name) => {
      expect(pageOf(css)).toEqual({
        outcome: 'holds',
        count: 'some',
        registered: [name],
        partial: true,
      })
    },
  )

  it('a reader that exempts any subset of the two token layers reports neither (f) nor (g) as registering some, and reds both', () => {
    for (const css of [
      '@layer tokens.presets { :root { --b: 1 } }',
      '@layer tokens.defaults { :root { --a: 1 } }',
    ]) {
      expect(pageOf(css)).toHaveProperty('partial', true)
      expect(pageOf(css, mSubsetExempt)).not.toHaveProperty('partial')
    }
  })

  it('control: (b) with reset registered after overrides is inverted, with "some"', () => {
    expect(pageOf(`${SOME}\n@layer reset;`)).toMatchObject({
      outcome: 'inverted',
      count: 'some',
      layer: 'components.consumer',
    })
  })

  it('a reader that counts the names a page mentions returns "all" for (b), and reds the row', () => {
    expect(pageOf(SOME, mMentions).count).toBe('all')
  })

  it('M-names-sibling (the result names the sibling, not the layer written) changes the layer named on (d) and the control, and reds neither, because neither row states a layer', () => {
    const pages = {
      a: '@layer vendor { .v { color: red } }',
      b: SOME,
      c: STATEMENT,
      d: '@layer tokens.defaults, tokens.presets, reset, components.nave, atomic, components.consumer, overrides;',
      e: '@layer tokens.defaults { :root { --a: 1 } }\n@layer tokens.presets;',
      f: '@layer tokens.presets { :root { --b: 1 } }',
      g: '@layer tokens.defaults { :root { --a: 1 } }',
      control: `${SOME}\n@layer reset;`,
    }
    const changed = Object.entries(pages).filter(
      ([, css]) => !isDeepStrictEqual(pageOf(css, mNamesSibling), pageOf(css)),
    )

    expect(changed.map(([row]) => row)).toEqual(['d', 'control'])
    for (const [, css] of changed) {
      const { layer: written, ...stated } = pageOf(css) as LayerOrder & { layer: string }
      const { layer: named, ...mutated } = pageOf(css, mNamesSibling) as LayerOrder & {
        layer: string
      }
      expect(mutated).toEqual(stated)
      expect(named).toBe('components')
      expect(written).toMatch(/^components\./)
    }
  })
})

describe('AC-layer-order-guard-40: the reader returns the offending registration’s condition, as written', () => {
  const rows: Record<string, LayerOrderEntry> = {
    a: sheet('a.css', '@media (min-width: 600px) { @layer overrides {} }'),
    b: sheet('b.css', '@supports (display: grid) { @layer overrides {} }'),
    c: sheet('c.css', '@container (min-width: 0px) { @layer overrides {} }'),
    d: sheet('reg.css', '@layer overrides { #probe-o { display: block } }', ['print']),
    e: sheet('e.css', '@media screen { @supports (display: grid) { @layer overrides {} } }'),
    f: sheet('f.css', '@layer overrides {}'),
    g: sheet('g.css', '.a { @layer overrides {} }'),
    h: sheet('h.css', '@import url(x.css) layer(overrides) print;'),
  }
  const expected: Record<string, readonly string[] | undefined> = {
    a: ['@media (min-width: 600px)'],
    b: ['@supports (display: grid)'],
    c: ['@container (min-width: 0px)'],
    d: ['print'],
    e: ['@media screen', '@supports (display: grid)'],
    f: undefined,
    g: undefined,
    h: ['print'],
  }
  const read = (row: string, reader: ReaderFn = replayLayerOrder): LayerOrder =>
    reader([rows[row]!, APP])
  const conditional = Object.keys(expected).filter((row) => expected[row] !== undefined)

  it.each(conditional)('row %s carries its condition as written, outermost first', (row) => {
    expect(read(row)).toMatchObject({ outcome: 'inverted', layer: 'overrides' })
    expect(read(row)).toHaveProperty('conditions', expected[row])
  })

  it.each(['f', 'g'])('row %s carries no condition: absent, not an empty list', (row) => {
    expect(read(row)).toMatchObject({ outcome: 'inverted', layer: 'overrides' })
    expect(read(row)).not.toHaveProperty('conditions')
  })

  it('M-reader-drops reds every conditional row; M-inner-only reds row e', () => {
    for (const row of ['a', 'b', 'c', 'd', 'e', 'h'])
      expect(read(row, mReaderDrops)).not.toHaveProperty('conditions', expected[row])
    expect(read('e', mInnerOnly)).not.toHaveProperty('conditions', expected.e)
  })
})

describe('AC-layer-order-guard-42: an @import the build did not inline is an unreadable entry at its position', () => {
  const EXTERNAL = "@import url('https://x.test/e.css');"
  const rows = {
    a: EXTERNAL,
    b: `@charset "utf-8"; @layer vendor; ${EXTERNAL}`,
    c: `.a { color: red } ${EXTERNAL}`,
    f: `@media print { .a { color: red } } ${EXTERNAL}`,
  }

  it('a: an external @import first is "cannot tell", naming the URL', () => {
    expect(withStatement(rows.a)).toMatchObject({
      outcome: 'cannot-tell',
      stylesheet: 'https://x.test/e.css',
    })
  })

  it('a host can type its reader as returning an UnreadableText, whose mark the result carries', () => {
    expect(replayLayerOrder([sheet('page.css', EXTERNAL)], { readImport: refuse })).toMatchObject({
      outcome: 'cannot-tell',
      stylesheet: 'https://x.test/e.css',
      mark: 'not inlined',
    })
  })

  it('b: only @charset and @layer statements may precede it, so it still counts', () => {
    expect(withStatement(rows.b)).toMatchObject({
      outcome: 'cannot-tell',
      stylesheet: 'https://x.test/e.css',
    })
  })

  // Rows c and f record the stated cost of reading a late @import as possibly present: in a Vite
  // and a webpack build the browser ignores these bytes (AC-layer-order-guard-45), yet the target
  // cannot be read, so it is an unreadable entry, which applies in every world. A change to them
  // is a decision, never a quiet fix.
  it('c and f, the stated cost: an @import after a rule is possibly present and its target unreadable: cannot tell, naming the URL', () => {
    for (const css of [rows.c, rows.f])
      expect(withStatement(css)).toMatchObject({
        outcome: 'cannot-tell',
        stylesheet: 'https://x.test/e.css',
      })
  })

  it('d: the statement, then the @import, holds', () => {
    expect(replayLayerOrder([sheet('page.css', `${STATEMENT}\n${EXTERNAL}`)])).toMatchObject({
      outcome: 'holds',
      count: 'all',
    })
  })

  it('e: an @import the build inlined is not an entry; the text it reads at that position is', () => {
    expect(
      replayLayerOrder([sheet('page.css', `@import url('local.css');\n${STATEMENT}`)], {
        readImport: readLocal,
      }),
    ).toMatchObject({ outcome: 'inverted', layer: 'overrides', stylesheet: 'local.css' })
  })

  it('the count is "none" for rows a, b and c before the statement is appended', () => {
    expect(pageOf(rows.a).count).toBe('none')
    expect(pageOf(rows.b).count).toBe('none')
    expect(pageOf(rows.c).count).toBe('none')
  })

  it('control: row c with Nave’s statement first in the text holds (the unreadable entry then comes after all seven)', () => {
    expect(pageOf(`${STATEMENT}\n${rows.c}`)).toMatchObject({ outcome: 'holds', count: 'all' })
  })

  it('control: M-skip-import holds on row a', () => {
    expect(withStatement(rows.a, mSkipImport).outcome).toBe('holds')
  })

  it('M-closing-list (the rule before: an @import after a style rule or a listed block at-rule is ignored) holds on rows c and f, and reds them', () => {
    expect(withStatement(rows.c, mClosingList).outcome).toBe('holds')
    expect(withStatement(rows.f, mClosingList).outcome).toBe('holds')
  })
})
