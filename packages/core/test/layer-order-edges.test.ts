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
import { checkLayerOrder, readPage } from '../src/vite-layer-order.ts'
import { layersStatement } from './helpers/astro-readme.ts'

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
    const ctx = { warn: vi.fn(), error: vi.fn() as never }
    const html = '<link rel="stylesheet" href="/themes">'
    const bundle = { 'index.html': { type: 'asset', fileName: 'index.html', source: html } }

    expect(() => {
      checkLayerOrder(ctx, bundle, { base: '/', publicDir, root: publicDir })
    }).not.toThrow()
    expect(ctx.warn).toHaveBeenCalledTimes(1)
    expect(ctx.warn.mock.calls[0]![0]).toContain('/themes')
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
