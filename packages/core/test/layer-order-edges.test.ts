/**
 * Edges of the layer order reader and the Vite feeder where a page's text is lawful but unusual: a
 * name or at-keyword written with escapes, `@import` URLs that repeat across folders, a stylesheet
 * of the public directory imported from another, a link to a directory, the short HTML comments,
 * and a `<template>` nested in another. Each reads as the browser reads it.
 */
import { mkdirSync, mkdtempSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'

import type { ImportedText } from '../src/collect.ts'
import type { PageSite } from '../src/vite-layer-order.ts'

import { replayLayerOrder } from '../src/collect.ts'
import { htmlElements, pageStyles } from '../src/vite-html-styles.ts'
import { checkLayerOrder, readPage, reportOf } from '../src/vite-layer-order.ts'
import { layersStatement } from './helpers/astro-readme.ts'
import { mClosingList } from './helpers/layer-order-import-mutants.ts'

const STATEMENT = layersStatement()

/**
 * The reader's result for `first`, then Nave's statement.
 */
const firstThenNave = (first: string): ReturnType<typeof replayLayerOrder> =>
  replayLayerOrder([
    { stylesheet: 'first.css', css: first },
    { stylesheet: 'app.css', css: STATEMENT },
  ])

describe('AC-layer-order-guard-06 (escapes): a name or at-keyword written with escapes counts as the browser decodes it', () => {
  it.each([
    ['an escaped layer name', String.raw`@layer \72 eset {}`, 'reset'],
    [
      'an escaped segment of a dotted name',
      String.raw`@layer components.\6e ave;`,
      'components.nave',
    ],
    ['an escaped @layer keyword', String.raw`@\6c ayer overrides {}`, 'overrides'],
    [
      'an escaped name in @import layer()',
      String.raw`@import url(x.css) layer(\6f verrides);`,
      'overrides',
    ],
  ])('%s is inverted', (_name, first, layer) => {
    expect(firstThenNave(first)).toMatchObject({ outcome: 'inverted', layer })
  })

  it('control: a name the escapes spell as another holds', () => {
    expect(firstThenNave(String.raw`@layer \76 endor {}`).outcome).toBe('holds')
  })
})

/**
 * An `@import` reader over `files`, resolving each URL from the importing file's folder.
 */
const filesReader =
  (files: Readonly<Record<string, string>>) =>
  (url: string, from: string): ImportedText | undefined => {
    const stylesheet = path.posix.normalize(path.posix.join(path.posix.dirname(from), url))
    const css = files[stylesheet]
    return css === undefined ? undefined : { stylesheet, css }
  }

describe('AC-layer-order-guard-06 (imports): an @import cycle is found by the stylesheet it reaches, not by the URL as written', () => {
  it('two files called index.css in different folders are both read', () => {
    const readImport = filesReader({
      'index.css': '@import "sub/a.css";',
      'sub/a.css': '@import "./index.css";',
      'sub/index.css': '@layer overrides {}',
    })
    const entries = [{ stylesheet: 'page.css', css: '@import "./index.css";' }]

    expect(
      replayLayerOrder([...entries, { stylesheet: 'app.css', css: STATEMENT }], { readImport }),
    ).toMatchObject({ outcome: 'inverted', layer: 'overrides', stylesheet: 'sub/index.css' })
  })

  it('control: a real cycle still ends', () => {
    const readImport = filesReader({ 'a.css': '@import "b.css";', 'b.css': '@import "a.css";' })

    expect(
      replayLayerOrder([{ stylesheet: 'a.css', css: '@import "b.css";' }], { readImport }),
    ).toMatchObject({ outcome: 'cannot-tell' })
  })
})

/**
 * A site with the base `/` whose public directory holds `files`.
 */
const publicSite = (files: Readonly<Record<string, string>>): PageSite => ({
  base: '/',
  readPublic: (name) => files[name],
})

describe('AC-layer-order-guard-10 (public imports): a file of the public directory imports from its own folder', () => {
  it('a page in a folder reads the third file of a chain of relative imports', () => {
    const texts = {
      'blog/index.html': `<link rel="stylesheet" href="/themes/a.css"><style>${STATEMENT}</style>`,
    }
    const site = publicSite({
      'themes/a.css': '@import "b.css";',
      'themes/b.css': '@import "c.css";',
      'themes/c.css': '@layer overrides {}',
    })

    expect(readPage('blog/index.html', texts, site)).toMatchObject({
      outcome: 'inverted',
      layer: 'overrides',
      stylesheet: '/themes/c.css',
    })
  })
})

describe('AC-layer-order-guard-10 (public directory): a link to a directory of it is unreadable, not a crash', () => {
  it('warns that the page was not checked, and the build goes on', () => {
    const publicDir = mkdtempSync(path.join(os.tmpdir(), 'nave-public-'))
    mkdirSync(path.join(publicDir, 'themes'))
    const error = vi.fn()
    const ctx = { warn: vi.fn(), error: error as never }
    const html = '<link rel="stylesheet" href="/themes">'
    const bundle = { 'index.html': { type: 'asset', fileName: 'index.html', source: html } }

    expect(() => {
      checkLayerOrder(ctx, bundle, { base: '/', publicDir, root: publicDir })
    }).not.toThrow()
    expect(ctx.warn).toHaveBeenCalledTimes(1)
    expect(ctx.warn.mock.calls[0]![0]).toContain('/themes')
    expect(error).not.toHaveBeenCalled()
  })
})

describe('the feeder reads a page’s comments and templates as the browser does', () => {
  it.each([
    ['<!-->', '<!--><link rel="stylesheet" href="/x.css"><!-- -->'],
    ['<!--->', '<!---><link rel="stylesheet" href="/x.css"><!-- -->'],
  ])('%s ends at its own >, so the link after it is read', (_name, html) => {
    expect(pageStyles(htmlElements(html))).toEqual([{ kind: 'link', href: '/x.css' }])
  })

  it('a style after a template nested in a template is still inside the outer one', () => {
    const html =
      '<template><template></template><style>@layer overrides {}</style></template><link rel="stylesheet" href="/x.css">'

    expect(pageStyles(htmlElements(html))).toEqual([{ kind: 'link', href: '/x.css' }])
  })

  it('control: a comment that ends at --> still hides the link inside it', () => {
    expect(pageStyles(htmlElements('<!-- <link rel="stylesheet" href="/x.css"> -->'))).toEqual([])
  })
})

describe('the feeder reads a page’s markup as the browser’s tokenizer does', () => {
  it('a comment ended by --!> ends there, so the link after it is read', () => {
    expect(
      pageStyles(htmlElements('<!-- x --!><link rel="stylesheet" href="/x.css"><!-- -->')),
    ).toEqual([{ kind: 'link', href: '/x.css' }])
  })

  it('an SVG <style> holding a CDATA section is read as the CSS inside it', () => {
    const html = '<svg><style><![CDATA[@layer overrides{.p{}}]]></style></svg>'

    expect(pageStyles(htmlElements(html))).toEqual([
      { kind: 'style', css: '@layer overrides{.p{}}', line: 1 },
    ])
    expect(
      readPage(
        'index.html',
        { 'index.html': `${html}<link rel="stylesheet" href="/all.css">` },
        publicSite({ 'all.css': STATEMENT }),
      ),
    ).toMatchObject({ outcome: 'inverted', layer: 'overrides' })
  })

  it.each([
    ['a bogus comment <?...>', '<?x <link rel="stylesheet" href="/x.css"> ?>'],
    ['a bogus comment <!x>', '<!x <link rel="stylesheet" href="/x.css">>'],
    ['the text after <plaintext>', '<plaintext><link rel="stylesheet" href="/x.css">'],
    [
      'double-escaped script data',
      '<script><!--<script></script><link rel="stylesheet" href="/x.css">--></script>',
    ],
  ])('no stylesheet is read inside %s', (_name, html) => {
    expect(pageStyles(htmlElements(html))).toEqual([])
  })

  it.each([
    [
      'an escaped script ended by its end tag',
      '<script><!--</script><link rel="stylesheet" href="/x.css">',
    ],
    [
      'a double-escaped script that ends',
      '<script><!--<script></script>--></script><link rel="stylesheet" href="/x.css">',
    ],
    ['a bogus comment that ends before it', '<?x?><link rel="stylesheet" href="/x.css">'],
  ])('control: the link after %s is read', (_name, html) => {
    expect(pageStyles(htmlElements(html))).toEqual([{ kind: 'link', href: '/x.css' }])
  })
})

/**
 * An `@import` reader for which `x.css` registers `overrides`, and nothing else can be read.
 */
const readOverrides = (url: string): ImportedText | undefined =>
  url === 'x.css' ? { stylesheet: 'x.css', css: '@layer overrides {}' } : undefined

describe('the reader drops an invalid @layer or @import layer() prelude as the browser does', () => {
  it.each([
    '@layer overrides, {}',
    '@layer over rides {}',
    '@layer overrides, ;',
    '@layer overrides !;',
    '@layer overrides x;',
    '@layer overrides .x;',
    '@layer overrides. x;',
    '@layer overrides.;',
    '@layer .overrides;',
    '@layer a,,overrides;',
  ])('%s registers nothing, so Nave’s statement after it holds', (first) => {
    expect(firstThenNave(first).outcome).toBe('holds')
  })

  it('the order statement made invalid registers nothing, so an inversion after it is found', () => {
    const invalid = STATEMENT.replace(/;\s*$/, ' !;')

    expect(firstThenNave(`${invalid}\n@layer overrides {}`)).toMatchObject({
      outcome: 'inverted',
      layer: 'overrides',
    })
  })

  it.each([
    ['@layer components/**/.consumer;', 'components.consumer'],
    ['@layer vendor, overrides;', 'overrides'],
    ['@layer overrides {}', 'overrides'],
  ])('control: %s is valid and registers %s', (first, layer) => {
    expect(firstThenNave(first)).toMatchObject({ outcome: 'inverted', layer })
  })

  it.each([
    ['layer(overrides,)', '@import url(x.css) layer(overrides,);'],
    [
      'an unreadable target under layer(tokens,)',
      '@import url(https://x.test/e.css) layer(tokens,);',
    ],
    ['layer() with no name', '@import url(https://x.test/e.css) layer();'],
  ])('an @import with %s is ignored: nothing registers, nothing is read', (_name, first) => {
    expect(
      replayLayerOrder(
        [
          { stylesheet: 'first.css', css: first },
          { stylesheet: 'app.css', css: STATEMENT },
        ],
        { readImport: readOverrides },
      ).outcome,
    ).toBe('holds')
  })

  it('control: @import url(x.css) layer(overrides); registers overrides', () => {
    expect(
      replayLayerOrder(
        [
          { stylesheet: 'first.css', css: '@import url(x.css) layer(overrides);' },
          { stylesheet: 'app.css', css: STATEMENT },
        ],
        { readImport: readOverrides },
      ),
    ).toMatchObject({ outcome: 'inverted', layer: 'overrides' })
  })
})

describe('the reader reads an @import after a rule the browser drops, as the browser does', () => {
  const EXTERNAL_IMPORT = '@import url(https://x.test/e.css);'

  it.each([
    ['an unknown at-rule statement', '@foo;'],
    ['an unknown at-rule block', '@foo {}'],
    ['an invalid @layer statement', '@layer a, ;'],
    ['an invalid @layer block', '@layer a, b {}'],
    ['a block at-rule written as a statement', '@media print;'],
    ['an @import with an invalid layer()', '@import url(y.css) layer(a,);'],
    // Firefox 159 did not know @view-transition and loaded the @import after it; Firefox 162,
    // like Chromium and WebKit, keeps the rule and ignores the @import. Which rules an engine
    // keeps differs by engine and by version, so the reader reads the @import as possibly present.
    [
      '@view-transition, which some Firefox versions do not know',
      '@view-transition { navigation: auto; }',
    ],
  ])('after %s, an @import of another site is still read: cannot tell', (_name, rule) => {
    expect(firstThenNave(`${rule}\n${EXTERNAL_IMPORT}`)).toMatchObject({
      outcome: 'cannot-tell',
      stylesheet: 'https://x.test/e.css',
    })
  })

  it.each([
    ['@media print {}'],
    ['@namespace x url(y);'],
    ['@layer a {}'],
    ['.x {}'],
    ['@font-face { font-family: x; src: url(x.woff); }'],
  ])(
    'after %s, the @import is read as possibly present, so the page warns: cannot tell; M-closing-list ignores it and holds',
    (rule) => {
      expect(firstThenNave(`${rule}\n${EXTERNAL_IMPORT}`)).toMatchObject({
        outcome: 'cannot-tell',
        stylesheet: 'https://x.test/e.css',
      })
      expect(
        mClosingList([
          { stylesheet: 'first.css', css: `${rule}\n${EXTERNAL_IMPORT}` },
          { stylesheet: 'app.css', css: STATEMENT },
        ]).outcome,
      ).toBe('holds')
    },
  )
})

/**
 * A bundle of one page whose markup is `head`, then a link to `/all.css`.
 */
const page = (head: string): Record<string, string> => ({
  'index.html': `${head}<link rel="stylesheet" href="/all.css">`,
})

describe('the feeder resolves a page’s own URLs from its first <base href>', () => {
  const site = publicSite({
    'sub/reg.css': '@layer overrides;',
    'reg.css': '',
    'all.css': STATEMENT,
  })
  it('a link to reg.css under <base href="/sub/"> reads /sub/reg.css, which registers overrides first: the build fails', () => {
    const texts = page('<base href="/sub/"><link rel="stylesheet" href="reg.css">')
    const result = readPage('index.html', texts, site)

    expect(result).toMatchObject({
      outcome: 'inverted',
      layer: 'overrides',
      stylesheet: '/sub/reg.css',
    })
    expect(reportOf([{ page: 'index.html', result }], () => {}).errors).toHaveLength(1)
  })

  it('control: the same link with no <base> reads the empty /reg.css, and the page holds', () => {
    expect(
      readPage('index.html', page('<link rel="stylesheet" href="reg.css">'), site).outcome,
    ).toBe('holds')
  })

  it.each([
    ['an inline style’s @import', '<base href="/sub/"><style>@import "reg.css";</style>'],
    [
      'only the first <base href>',
      '<base href="/sub/"><base href="/"><link rel="stylesheet" href="reg.css">',
    ],
    [
      'a <base> with no href skipped',
      '<base target="_top"><base href="/sub/"><link rel="stylesheet" href="reg.css">',
    ],
    ['a relative <base href>', '<base href="sub/"><link rel="stylesheet" href="reg.css">'],
  ])('%s resolves from the base', (_name, head) => {
    expect(readPage('index.html', page(head), site)).toMatchObject({
      outcome: 'inverted',
      stylesheet: '/sub/reg.css',
    })
  })

  it('a URL that names its own path is not moved by the base', () => {
    expect(
      readPage(
        'index.html',
        page('<base href="/sub/"><link rel="stylesheet" href="/reg.css">'),
        site,
      ).outcome,
    ).toBe('holds')
  })
})
