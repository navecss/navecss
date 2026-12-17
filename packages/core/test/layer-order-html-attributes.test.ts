/**
 * The Vite feeder's reading of a `<style>`'s `type`, an `annotation-xml`'s `encoding` and an
 * attribute name that opens with a quote or `=`, where each is lawful but unusual. Each reads as
 * the browser reads it, or, where the reader cannot tell what the browser reads, as a stylesheet it
 * could not read.
 */
import { describe, expect, it } from 'vitest'

import type { PageSite } from '../src/vite-layer-order.ts'

import { htmlElements, pageStyles } from '../src/vite-html-styles.ts'
import { readPage } from '../src/vite-layer-order.ts'
import { layersStatement } from './helpers/astro-readme.ts'

const STATEMENT = layersStatement()

const stylesOf = (html: string): ReturnType<typeof pageStyles> => pageStyles(htmlElements(html))

/**
 * A `<style>` of `type` that registers `overrides`.
 */
const styled = (type: string): string => `<style type="${type}">@layer overrides;</style>`

/**
 * A MathML `<annotation-xml>` of `encoding` holding a link to `/o.css`.
 */
const annotated = (encoding: string): string =>
  `<math><annotation-xml encoding="${encoding}"><link rel="stylesheet" href="/o.css"></annotation-xml></math>`

describe('the feeder reads a <style> type, an annotation-xml encoding and an attribute name as the browser does', () => {
  const site: PageSite = {
    base: '/',
    readPublic: (name) => (name === 'o.css' ? '@layer overrides;' : undefined),
  }
  const pageOf = (head: string): ReturnType<typeof readPage> =>
    readPage('index.html', { 'index.html': `${head}<style>${STATEMENT}</style>` }, site)
  const INVERTED_INLINE = { outcome: 'inverted', layer: 'overrides' }
  const INVERTED_LINK = { outcome: 'inverted', stylesheet: '/o.css' }

  it('a <style> whose type holds a reference the reader does not decode cannot be told', () => {
    expect(pageOf(styled('text&sol;css'))).toMatchObject({
      outcome: 'cannot-tell',
      stylesheet: '<style> on line 1 of index.html',
    })
  })

  it('an annotation-xml whose encoding holds one may hold HTML: its <link> cannot be told', () => {
    expect(pageOf(annotated('text&sol;html'))).toMatchObject({
      outcome: 'cannot-tell',
      stylesheet: '/o.css',
    })
  })

  it.each([' text/css', 'text/css '])('a <style type="%s"> is not CSS: the page holds', (type) => {
    expect(pageOf(styled(type)).outcome).toBe('holds')
  })

  it.each([
    ['"rel', '<link "rel=stylesheet href="/o.css">'],
    ['=rel', '<link =rel=stylesheet href="/o.css">'],
  ])(
    'an attribute named %s is not rel: no stylesheet is read, and the page holds',
    (_name, html) => {
      expect(stylesOf(html)).toEqual([])
      expect(pageOf(html).outcome).toBe('holds')
    },
  )

  it('control: a <style> of text/css or TEXT/CSS applies, and one of text/plain does not', () => {
    expect(pageOf(styled('text/css'))).toMatchObject(INVERTED_INLINE)
    expect(pageOf(styled('TEXT/CSS'))).toMatchObject(INVERTED_INLINE)
    expect(pageOf(styled('text/plain')).outcome).toBe('holds')
  })

  it('control: an encoding of text/html, written or decoded, holds HTML; text/plain does not', () => {
    expect(pageOf(annotated('text/html'))).toMatchObject(INVERTED_LINK)
    expect(pageOf(annotated('text&#47;html'))).toMatchObject(INVERTED_LINK)
    expect(pageOf(annotated('text/plain')).outcome).toBe('holds')
  })

  it('control: a quote inside a name keeps it whole, so h"ref is no href', () => {
    const html = '<link rel=stylesheet h"ref="/x.css">'
    const [link] = htmlElements(html)

    expect(link!.attributes.keys().toArray()).toEqual(['rel', 'h"ref'])
    expect(stylesOf(html)).toEqual([])
  })
})
