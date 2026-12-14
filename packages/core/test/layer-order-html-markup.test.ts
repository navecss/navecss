/**
 * The Vite feeder's reading of a page's markup and URLs where it is lawful but unusual: the
 * script-data escapes, character references in attribute values, `<link>` and `<base>` inside SVG
 * and MathML, a tag name holding punctuation, long runs that must stay linear, and URLs that climb
 * above the site or point outside its base. Each reads as the browser reads it, or, where the
 * reader cannot tell what the browser reads, as a stylesheet it could not read.
 */
import { describe, expect, it } from 'vitest'

import type { PageSite } from '../src/vite-layer-order.ts'

import { documentBaseOf, htmlElements, isBaseUnknown, pageStyles } from '../src/vite-html-styles.ts'
import { readPage } from '../src/vite-layer-order.ts'
import { resolve } from '../src/vite-page-urls.ts'
import { layersStatement } from './helpers/astro-readme.ts'

const STATEMENT = layersStatement()
const LINK = '<link rel="stylesheet" href="/x.css">'
const READ = [{ kind: 'link', href: '/x.css' }]

const stylesOf = (html: string): ReturnType<typeof pageStyles> => pageStyles(htmlElements(html))

/**
 * Milliseconds `run` takes.
 */
function timed(run: () => void): number {
  const started = performance.now()
  run()
  return performance.now() - started
}

describe('the feeder reads script data as the browser’s tokenizer does', () => {
  it.each([
    ['<!-->', `<script><!--><script></script>${LINK}`],
    ['<!--->', `<script><!---><script></script>${LINK}`],
  ])(
    '%s in a script returns to script data at its >, so a later <script> escapes nothing and the link after the end tag is read',
    (_name, html) => {
      expect(stylesOf(html)).toEqual(READ)
    },
  )

  it.each([
    ['--!> does not end a double escape', `<script><!--<script>--!></script>${LINK}`],
    ['an escape that never ends', `<script><!-- ${LINK}`],
  ])('no stylesheet is read where %s', (_name, html) => {
    expect(stylesOf(html)).toEqual([])
  })

  it.each([
    ['--!> leaves the escape, which its end tag ends', `<script><!-- --!></script>${LINK}`],
    ['<!-x is no escape', `<script><!-x<script></script>${LINK}`],
    [
      'an end tag in capitals, with a form feed',
      `<script><!--<SCRIPT/></SCRIPT\f>--></SCRIPT\f>${LINK}`,
    ],
    ['<scripts> does not escape twice', `<script><!--<scripts></script>${LINK}`],
  ])('control: the link after the script is read where %s', (_name, html) => {
    expect(stylesOf(html)).toEqual(READ)
  })
})

describe('the feeder decodes character references in an attribute value as the browser does', () => {
  it.each([
    ['a decimal reference in href', '<link rel="stylesheet" href="/x&#46;css">'],
    ['a hexadecimal reference in href', '<link rel="stylesheet" href="&#x2F;x.css">'],
    ['a reference with no semicolon', '<link rel="stylesheet" href="/x&#46css">'],
    ['a reference in rel', '<link rel="style&#115;heet" href="/x.css">'],
    ['a space written as a reference in rel', '<link rel="preload&#32;stylesheet" href="/x.css">'],
  ])('%s is decoded', (_name, html) => {
    const [style] = stylesOf(html)

    expect(style).toMatchObject({ kind: 'link', href: '/x.css' })
  })

  it.each([
    ['&amp;', '/x.css?a=1&amp;b=2', '/x.css?a=1&b=2'],
    ['&lt; &gt; &quot; &apos;', '/x.css?&lt;&gt;&quot;&apos;', `/x.css?<>"'`],
    ['&amp with no semicolon, at the end', '/x.css?a&amp', '/x.css?a&'],
    ['a query whose name follows &', '/x.css?a=1&b=2', '/x.css?a=1&b=2'],
    ['a code point the windows-1252 table remaps', '/&#x80;.css', '/€.css'],
    ['zero', '/&#0;.css', '/�.css'],
  ])('%s decodes as the browser decodes it', (_name, href, decoded) => {
    expect(stylesOf(`<link rel="stylesheet" href="${href}">`)).toEqual([
      { kind: 'link', href: decoded },
    ])
  })

  it('a named reference the reader does not decode makes the link’s stylesheet unreadable, and the page cannot be told', () => {
    const html = '<link rel="stylesheet" href="/x&period;css">'
    const site: PageSite = { base: '/', readPublic: () => STATEMENT }

    expect(stylesOf(html)).toEqual([{ kind: 'link', href: '/x&period;css', unreadable: true }])
    expect(readPage('index.html', { 'index.html': html }, site)).toMatchObject({
      outcome: 'cannot-tell',
      stylesheet: '/x&period;css',
    })
  })

  it('one in rel makes the link’s stylesheet unreadable, as the reader cannot tell whether it is one', () => {
    expect(stylesOf('<link rel="&Sopf;tylesheet" href="/x.css">')).toEqual([
      { kind: 'link', href: '/x.css', unreadable: true },
    ])
  })

  it('one in the first <base href> makes a page-relative link unreadable; a link from the root is still read', () => {
    const site: PageSite = { base: '/', readPublic: () => STATEMENT }
    const head = '<base href="&sol;sub/"><link rel="stylesheet" href="reg.css">'

    expect(readPage('index.html', { 'index.html': head }, site)).toMatchObject({
      outcome: 'cannot-tell',
      stylesheet: 'reg.css',
    })
    expect(
      readPage('index.html', { 'index.html': `<base href="&sol;sub/">${LINK}` }, site).outcome,
    ).toBe('holds')
  })

  it('control: a value with no reference, and a <base href> that decodes, read as before', () => {
    expect(stylesOf(LINK)).toEqual(READ)
    expect(documentBaseOf(htmlElements('<base href="/s&#117;b/">'))).toBe('/sub/')
  })
})

describe('the feeder reads <link> and <base> inside SVG and MathML as the browser does', () => {
  it.each([
    ['an SVG <link>', `<svg>${LINK}</svg>`],
    ['a MathML <link>', `<math>${LINK}</math>`],
    [
      'an SVG <link> after a foreignObject closes',
      `<svg><foreignObject></foreignObject>${LINK}</svg>`,
    ],
    [
      'an SVG inside a foreignObject',
      `<svg><foreignObject><svg>${LINK}</svg></foreignObject></svg>`,
    ],
  ])('%s is not an HTML link: no stylesheet is read', (_name, html) => {
    expect(stylesOf(html)).toEqual([])
  })

  it('an SVG <base> is not the page’s base', () => {
    expect(documentBaseOf(htmlElements('<svg><base href="/sub/"></svg>'))).toBe(undefined)
  })

  it('an end tag inside SVG that closes none of its elements may close an HTML element around it, and the SVG with it: a <link> or <base> after it cannot be told', () => {
    expect(stylesOf(`<div><svg><g></div>${LINK}`)).toEqual([
      { kind: 'link', href: '/x.css', unreadable: true },
    ])
    expect(isBaseUnknown(htmlElements('<div><svg></div><base href="/sub/">'))).toBe(true)
  })

  it('control: an end tag that closes an SVG element leaves the reader sure', () => {
    expect(stylesOf(`<svg><g></svg>${LINK}`)).toEqual(READ)
    expect(stylesOf(`<svg><g></g>${LINK}</svg>`)).toEqual([])
    expect(isBaseUnknown(htmlElements('<svg><base href="/sub/"></svg>'))).toBe(false)
  })

  it.each([
    ['inside an SVG foreignObject', `<svg><foreignObject>${LINK}</foreignObject></svg>`],
    ['inside an SVG desc', `<svg><desc>${LINK}</desc></svg>`],
    ['inside a MathML mi', `<math><mi>${LINK}</mi></math>`],
    ['after a <p> that leaves the SVG', `<svg><p>${LINK}`],
    ['after the SVG ends', `<svg></svg>${LINK}`],
  ])('control: a <link> %s is HTML and is read', (_name, html) => {
    expect(stylesOf(html)).toEqual(READ)
  })

  it('control: an SVG <style> is still read', () => {
    expect(stylesOf('<svg><style>@layer overrides{}</style></svg>')).toEqual([
      { kind: 'style', css: '@layer overrides{}', line: 1 },
    ])
  })
})

describe('the feeder reads a whole tag name, as the browser does', () => {
  it('<link.foo> is not a <link>, and <base.x> is not a <base>', () => {
    expect(stylesOf('<link.foo rel="stylesheet" href="/x.css">')).toEqual([])
    expect(documentBaseOf(htmlElements('<base.x href="/sub/">'))).toBe(undefined)
  })

  it('control: <link/ rel=…> is a <link>', () => {
    expect(stylesOf('<link/ rel="stylesheet" href="/x.css">')).toEqual(READ)
  })
})

describe('the feeder reads long runs in a page in linear time', () => {
  it.each([
    ['whitespace', ' '],
    ['slashes', '/'],
  ])('a start tag with 65,536 %s and a stray quote reads in under a second', (_name, run) => {
    expect(timed(() => htmlElements(`<a${run.repeat(65_536)}"`))).toBeLessThan(1000)
  })

  it('a start tag with 65,536 spaces and a trailing = reads in under a second', () => {
    expect(timed(() => htmlElements(`<a${' '.repeat(65_536)}=`))).toBeLessThan(1000)
  })

  it.each([
    ['<!-- a -->', '<!-- a -->'],
    ['<!-- a --!>', '<!-- a --!>'],
  ])('30,000 comments written %s read in under a second', (_name, comment) => {
    expect(timed(() => htmlElements(comment.repeat(30_000)))).toBeLessThan(1000)
  })

  it.each([
    ['open SVG elements', '<svg>', '<g>'],
    ['HTML elements in a foreignObject', '<svg><foreignObject>', '<span>'],
  ])('40,000 end tags that close none of 40,000 %s read in under a second', (_name, head, open) => {
    const html = `${head}${open.repeat(40_000)}${'</x>'.repeat(40_000)}`

    expect(timed(() => htmlElements(html))).toBeLessThan(1000)
  })

  it('control: a tag with a long run of whitespace before its attributes is still read', () => {
    expect(stylesOf(`<link${' '.repeat(1000)}/ rel="stylesheet"   href="/x.css"  >`)).toEqual(READ)
  })
})

describe('the feeder resolves a URL as the browser resolves it from the page', () => {
  const files: Readonly<Record<string, string>> = {
    'style.css': STATEMENT,
    'other/x.css': STATEMENT,
    'host/x.css': STATEMENT,
  }
  const at = (base: string): PageSite => ({ base, readPublic: (name) => files[name] })

  it('an absolute path outside a path base reaches no file of the build', () => {
    expect(resolve('/other/x.css', 'index.html', {}, at('/app/'))).toBe(undefined)
  })

  it('a relative URL that climbs above the root stops at it, as the browser’s does', () => {
    expect(resolve('../style.css', 'index.html', {}, at('/'))).toEqual({
      stylesheet: '/style.css',
      css: STATEMENT,
    })
  })

  it('a relative URL that climbs above a path base leaves it, and reaches no file of the build', () => {
    expect(resolve('../style.css', 'index.html', {}, at('/app/'))).toBe(undefined)
  })

  it('a URL that opens with // names a host, not a path: the public file host/x.css is not read', () => {
    expect(resolve('//host/x.css', 'index.html', {}, at('/'))).toBe(undefined)
    expect(resolve('//host/x.css', 'index.html', {}, at('/app/'))).toBe(undefined)
    expect(resolve('/host/x.css', 'index.html', {}, at('/'))).toMatchObject({
      stylesheet: '/host/x.css',
    })
  })

  it('control: a path under the base, and a relative URL inside it, are read', () => {
    expect(resolve('/app/style.css', 'index.html', {}, at('/app/'))).toMatchObject({
      stylesheet: '/style.css',
    })
    expect(resolve('../style.css', 'blog/index.html', {}, at('/app/'))).toMatchObject({
      stylesheet: '/style.css',
    })
  })
})
