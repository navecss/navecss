/**
 * The browser half of AC-layer-order-guard-04, -05, -06 and -49: a `@layer` under a condition that
 * holds registers, one under a condition that is false does not, and a layer named by
 * `@import ... layer()` or registered bare counts, in Chromium, Firefox and WebKit; an `@layer` or
 * `@import ... layer()` the browser drops registers nothing, and an `@import` after a rule the
 * browser drops is still loaded, while one after a rule it keeps is not. The reader runs on the
 * same texts in the same page, so its answer and the engine's are read side by side. Runs from
 * `vitest.browser.engines.config.ts` only.
 */
import { afterEach, describe, expect, it } from 'vitest'

import ATOMIC_CSS from '../../../dist/atomic.css?raw'
import LAYERS_CSS from '../../../dist/layers.css?raw'
import { replayLayerOrder } from '../../../src/layer-order.ts'

/**
 * The page's own rules, after Nave's: each probe set in the layer the contract names for it.
 */
const PROBE_RULES = `@layer overrides { #probe-o { display: block; } }
@layer components.consumer { #probe-c { display: block; } }
@layer tokens.defaults { #probe-r { color: rgb(255, 0, 0); } #probe-t { color: rgb(255, 0, 0); } }
@layer tokens.presets { #probe-t { color: rgb(0, 0, 255); } }
@layer reset { #probe-r { color: rgb(0, 0, 255); } }`

/**
 * Mounts `texts` as `<style>` elements, in order, and the probes inside a container and `.a`.
 */
function mount(texts: readonly string[]): void {
  for (const text of texts) {
    const style = document.createElement('style')
    style.dataset.fixture = 'true'
    style.textContent = text
    document.head.append(style)
  }
  document.body.innerHTML = `<div style="container-type: inline-size"><div class="a">
    <div id="probe-o" class="nave-hidden"></div>
    <div id="probe-c" class="nave-hidden"></div>
    <div id="probe-r"></div>
    <div id="probe-t"></div>
    <div id="probe-i"></div>
  </div></div>`
}

afterEach(() => {
  for (const node of document.head.querySelectorAll('style[data-fixture]')) node.remove()
  document.body.replaceChildren()
})

/**
 * The display a probe computes.
 */
const display = (id: string): string => getComputedStyle(document.querySelector(`#${id}`)!).display

/**
 * What the page computes: `INVERTED` when a probe's layer lost to one the contract puts before it.
 */
function verdict(): 'HOLDS' | 'INVERTED' {
  const isResetBelowTokens =
    getComputedStyle(document.querySelector('#probe-r')!).color === 'rgb(255, 0, 0)'
  const isInverted =
    display('probe-o') === 'none' || display('probe-c') === 'none' || isResetBelowTokens
  return isInverted ? 'INVERTED' : 'HOLDS'
}

/**
 * Whether every `@import` of the mounted texts has its stylesheet.
 */
const hasLoadedImports = (): boolean =>
  [...document.styleSheets].every((sheet) =>
    [...sheet.cssRules].every(
      (rule) => !(rule instanceof CSSImportRule) || rule.styleSheet !== null,
    ),
  )

/**
 * Waits, frame by frame, up to two seconds, for every `@import` to have its stylesheet.
 */
async function importsLoaded(): Promise<void> {
  const deadline = performance.now() + 2000
  while (!hasLoadedImports() && performance.now() < deadline)
    await new Promise((resolve) => requestAnimationFrame(resolve))
  await new Promise((resolve) => requestAnimationFrame(resolve))
}

/**
 * The page's texts: `first`, then Nave's statement and atomic layer, then the page's own rules.
 */
const pageOf = (first: string): string[] => [first, `${LAYERS_CSS}\n${ATOMIC_CSS}`, PROBE_RULES]

/**
 * What the reader says of the same texts.
 */
const readerOf = (texts: readonly string[]): ReturnType<typeof replayLayerOrder> =>
  replayLayerOrder(texts.map((css, index) => ({ stylesheet: `text-${index}`, css })))

const TRUE_WRAPPERS: readonly (readonly [string, string])[] = [
  ['a', '@media screen { @layer overrides {} }'],
  ['b', '@supports (display: block) { @layer overrides {} }'],
  ['c', '@container (min-width: 0px) { @layer overrides {} }'],
  ['d', '@scope (body) { @layer overrides {} }'],
  ['e', '.a { @layer overrides {} }'],
  ['f', '@media screen { @layer overrides; }'],
]

describe('AC-layer-order-guard-04: a conditional @layer that holds registers, and the reader agrees', () => {
  it.each(TRUE_WRAPPERS)(
    'row %s: the page computes INVERTED and the reader returns the offender',
    (_row, first) => {
      const texts = pageOf(first)
      mount(texts)

      expect(verdict()).toBe('INVERTED')
      expect(readerOf(texts)).toMatchObject({ outcome: 'inverted', layer: 'overrides' })
    },
  )

  it('control: the wrapper removed is INVERTED too, and no @layer at all HOLDS', () => {
    mount(pageOf('@layer overrides {}'))

    expect(verdict()).toBe('INVERTED')

    for (const node of document.head.querySelectorAll('style[data-fixture]')) node.remove()
    mount(pageOf('#probe-x { color: red; }'))

    expect(verdict()).toBe('HOLDS')
  })
})

describe('AC-layer-order-guard-05: a residual: a false condition never registers, and the reader counts it anyway', () => {
  // This row pins a documented limit: the reader does not evaluate conditions, so the build can
  // fail a page whose order holds in the browser. Changing it changes the documented behaviour.
  it.each([
    ['@media print', '@media print { @layer overrides {} }'],
    ['@media (min-width: 99999px)', '@media (min-width: 99999px) { @layer overrides {} }'],
    ['@supports not (display: block)', '@supports not (display: block) { @layer overrides {} }'],
  ])(
    'residual: under %s the page computes HOLDS while the reader returns the offender',
    (_name, first) => {
      const texts = pageOf(first)
      mount(texts)

      expect(verdict()).toBe('HOLDS')
      expect(readerOf(texts)).toMatchObject({ outcome: 'inverted', layer: 'overrides' })
    },
  )
})

/**
 * Whether the page runs in Chromium.
 */
const isChromium = navigator.userAgent.includes('Chrome')

/**
 * Whether the page runs in Firefox.
 */
const isFirefox = navigator.userAgent.includes('Firefox')

describe('AC-layer-order-guard-06: @import ... layer() and a parent registered bare count, as the browser counts them', () => {
  it.each([
    ['@layer components { }', 'INVERTED'],
    ['@layer reset;', 'INVERTED'],
    ['@layer tokens;', 'HOLDS'],
    ['@layer vendor;', 'HOLDS'],
  ])('%s first: the page computes %s, and the reader agrees', (first, expected) => {
    const texts = pageOf(first)
    mount(texts)

    expect(verdict()).toBe(expected)
    expect(readerOf(texts).outcome).toBe(expected === 'INVERTED' ? 'inverted' : 'holds')
  })

  // Measured in five fresh processes of 25 mounts each: Chromium and WebKit computed INVERTED on
  // every mount. Firefox computed HOLDS for the first @import of a process, with the imported
  // stylesheet loaded, and mostly INVERTED after it, so the row is not run there. The reader
  // counts the layer, so a build fails a page Firefox may show in order, which is the safe side.
  it.runIf(!isFirefox)(
    'an @import ... layer(overrides) first: the page computes INVERTED, and the reader agrees',
    async () => {
      const texts = pageOf('@import url("data:text/css,.vendor%7Bcolor:red%7D") layer(overrides);')
      mount(texts)
      await importsLoaded()

      expect(verdict()).toBe('INVERTED')
      expect(readerOf(texts)).toMatchObject({ outcome: 'inverted', layer: 'overrides' })
    },
  )
})

/**
 * The colour a probe computes.
 */
const color = (id: string): string => getComputedStyle(document.querySelector(`#${id}`)!).color

/**
 * Waits for the `@import`s, then a tenth of a second more, as a dropped one never loads.
 */
async function settled(): Promise<void> {
  await importsLoaded()
  await new Promise((resolve) => setTimeout(resolve, 100))
}

describe('the browser drops an invalid @layer or @import ... layer() prelude, and the reader agrees', () => {
  it.each([
    '@layer overrides, {}',
    '@layer overrides, components {}',
    '@layer over rides {}',
    '@layer overrides, ;',
    '@layer overrides !;',
    '@layer overrides x;',
    '@layer overrides .x;',
    '@layer overrides. x;',
    '@layer overrides.;',
    '@layer .overrides;',
    '@layer "overrides";',
    '@layer a,,overrides;',
  ])('%s first: the page computes HOLDS, and the reader agrees', (first) => {
    const texts = pageOf(first)
    mount(texts)

    expect(verdict()).toBe('HOLDS')
    expect(readerOf(texts).outcome).toBe('holds')
  })

  it.each([
    ['@layer components/**/.consumer;', 'components.consumer'],
    ['@layer initial, overrides;', 'overrides'],
    ['@layer overrides {}', 'overrides'],
  ])(
    'control: %s is valid: the page computes INVERTED, and the reader names %s',
    (first, layer) => {
      const texts = pageOf(first)
      mount(texts)

      expect(verdict()).toBe('INVERTED')
      expect(readerOf(texts)).toMatchObject({ outcome: 'inverted', layer })
    },
  )

  const IMPORTED =
    '@import url("data:text/css,%40layer%20overrides%7B%23probe-x%7Bcolor:red%7D%7D")'

  it.each(['layer(overrides,)', 'layer()', 'layer(over rides)'])(
    'an @import with %s first: nothing it holds registers, the page computes HOLDS, and the reader ignores it',
    async (layer) => {
      const texts = pageOf(`${IMPORTED} ${layer};`)
      mount(texts)
      await settled()

      expect(verdict()).toBe('HOLDS')
      expect(readerOf(texts).outcome).toBe('holds')
    },
  )

  it('control: the same @import with no layer() registers the overrides it holds, INVERTED; under layer(vendor) they are vendor’s, HOLDS', async () => {
    mount(pageOf(`${IMPORTED} layer(vendor);`))
    await settled()

    expect(verdict()).toBe('HOLDS')
    for (const node of document.head.querySelectorAll('style[data-fixture]')) node.remove()
    mount(pageOf(`${IMPORTED};`))
    await settled()

    expect(verdict()).toBe('INVERTED')
  })
})

const GREEN = 'rgb(0, 128, 0)'
const IMPORT_I = '@import url("data:text/css,%23probe-i%7Bcolor:rgb(0,128,0)%7D");'

type Loads = 'all' | 'firefox' | 'none' | 'not-chromium'

/**
 * Whether this engine loads an `@import` measured as loading in `loads`.
 */
const isLoadedHere = (loads: Loads): boolean =>
  loads === 'all' || (loads === 'firefox' && isFirefox) || (loads === 'not-chromium' && !isChromium)

/**
 * Which engines load an `@import` written after the rule, as measured: every engine, none,
 * Firefox only, or Firefox and WebKit.
 */
const IMPORTS_AFTER: readonly (readonly [string, string, Loads])[] = [
  ['an unknown at-rule statement', '@foo;', 'all'],
  ['an unknown at-rule block', '@foo {}', 'all'],
  ['a block at-rule written as a statement', '@media print;', 'all'],
  ['@font-face written as a statement', '@font-face;', 'all'],
  ['an invalid @layer block', '@layer a, b {}', 'all'],
  ['an invalid @layer statement', '@layer a, ;', 'all'],
  ['@-moz-document', '@-moz-document url(x) {}', 'all'],
  ['an @import with an invalid layer()', '@import url("data:text/css,") layer(a,);', 'all'],
  ['a valid @layer statement', '@layer vendor;', 'all'],
  // Firefox does not know @view-transition, drops it and loads the @import after it; Chromium and
  // WebKit keep the rule and ignore the @import. Which rules an engine keeps differs by engine, so
  // the reader reads an @import after any such rule as possibly present.
  ['@view-transition', '@view-transition { navigation: auto; }', 'firefox'],
  ['a valid @layer block', '@layer vendor {}', 'none'],
  ['a style rule', '.x {}', 'none'],
  ['@media print {}', '@media print {}', 'none'],
  ['@namespace', '@namespace x url(y);', 'none'],
  ['@container', '@container (min-width: 0px) {}', 'none'],
  ['@font-face', '@font-face { font-family: x; src: url(x.woff); }', 'none'],
  ['@keyframes', '@keyframes x {}', 'none'],
  ['@page', '@page {}', 'none'],
  ['@property', "@property --x { syntax: '*'; inherits: false; }", 'none'],
  ['@scope', '@scope (body) {}', 'none'],
  ['@starting-style', '@starting-style {}', 'none'],
  ['@supports', '@supports (display: block) {}', 'none'],
  // A block at-rule whose prelude or body an engine cannot read is dropped by that engine, and the
  // @imports stay open after it there, though the same rule written validly ends them. Two rows are
  // not that: an invalid media query is a kept rule that matches nothing, and Chromium keeps
  // `@counter-style x {}` while Firefox and WebKit drop it.
  ['@position-try with an invalid name', '@position-try foo {}', 'all'],
  ['@position-try with no name', '@position-try {}', 'all'],
  ['@counter-style with no name', '@counter-style {}', 'all'],
  ['@font-feature-values with no family', '@font-feature-values {}', 'all'],
  ['@font-palette-values with an invalid name', '@font-palette-values foo {}', 'all'],
  ['@font-palette-values with no name', '@font-palette-values {}', 'all'],
  ['@-webkit-keyframes with no name', '@-webkit-keyframes {}', 'all'],
  ['@property with an invalid name', '@property x {}', 'all'],
  ['@page with an invalid selector', '@page :bad {}', 'all'],
  ['@container with no query', '@container {}', 'all'],
  ['@keyframes with no name', '@keyframes {}', 'all'],
  ['@supports with an invalid condition', '@supports !!! {}', 'all'],
  ['@scope with an invalid selector', '@scope (!!!) {}', 'all'],
  ['@media with an invalid query', '@media !!! {}', 'none'],
  ['@counter-style with no system', '@counter-style x {}', 'not-chromium'],
]

describe('an @import after a rule the browser drops is still loaded, and the reader reads it as possibly present', () => {
  it.each(IMPORTS_AFTER)(
    'after %s (%s), the engines that load the later @import: %s; the reader cannot tell',
    async (_name, rule, loads) => {
      mount([`${rule}\n${IMPORT_I}`, PROBE_RULES])
      await settled()
      const reading = readerOf([`${rule}\n@import url(https://x.test/e.css);`, LAYERS_CSS])

      expect(color('probe-i') === GREEN).toBe(isLoadedHere(loads))
      expect(reading.outcome).toBe('cannot-tell')
    },
  )
})

describe('AC-layer-order-guard-06: a token sublayer named by @import ... layer() counts at its place in Firefox, as in Chromium and WebKit', () => {
  // The mirror of the row above: the @import names the contract's first layer and the statement
  // after it names the rest, so the order holds only if the engine counts the @import's layer
  // where it is written. If Firefox counted it late, tokens.presets would sit below tokens.defaults.
  it('the @import of tokens.defaults, then the rest of the statement: the page computes HOLDS with the token sublayers in order, and the reader agrees', async () => {
    const first =
      '@import url("data:text/css,.vendor%7Bcolor:red%7D") layer(tokens.defaults);\n@layer tokens.presets, reset, atomic, components.nave, components.consumer, overrides;'
    const texts = pageOf(first)
    mount(texts)
    await settled()

    expect(verdict()).toBe('HOLDS')
    expect(color('probe-t')).toBe('rgb(0, 0, 255)')
    expect(
      replayLayerOrder(
        texts.map((css, index) => ({ stylesheet: `text-${index}`, css })),
        { readImport: (url) => ({ stylesheet: url, css: '.vendor{color:red}' }) },
      ).outcome,
    ).toBe('holds')
  })

  it('control: tokens.presets registered first puts the token sublayers out of order', () => {
    mount(pageOf('@layer tokens.presets;'))

    expect(color('probe-t')).toBe('rgb(255, 0, 0)')
  })
})

/**
 * A `data:` URL serving `css`.
 */
const dataUrl = (css: string): string => `data:text/css,${encodeURIComponent(css)}`

/**
 * `o.css`: a rule that shows it loaded, and the probe of the layer it is imported into.
 */
const O_CSS = `#probe-i { color: ${GREEN}; } #probe-o { display: block; }`

/**
 * `s.css`: Nave's statement, and a rule that shows it loaded.
 */
const S_CSS = `${LAYERS_CSS}\n#probe-i { color: ${GREEN}; }`

/**
 * Rows a, b and d of AC-layer-order-guard-49 as pages: the engines that load the `@import`, the
 * texts, and the probe of the offending layer with what it computes where the `@import` loads and
 * where it does not.
 */
const LATE: readonly (readonly [
  string,
  Loads,
  readonly string[],
  { readonly id: string; readonly loaded: string; readonly unloaded: string },
])[] = [
  [
    'a',
    'all',
    [`!!! {} @import url("${dataUrl(O_CSS)}") layer(overrides);`, `${LAYERS_CSS}\n${ATOMIC_CSS}`],
    { id: 'probe-o', loaded: 'none', unloaded: 'none' },
  ],
  [
    'b',
    'none',
    [
      `.a { color: red } @import url("${dataUrl(O_CSS)}") layer(overrides);`,
      `${LAYERS_CSS}\n${ATOMIC_CSS}`,
    ],
    { id: 'probe-o', loaded: 'none', unloaded: 'none' },
  ],
  [
    'd',
    'firefox',
    [
      `@view-transition { navigation: auto } @import url("${dataUrl(S_CSS)}");`,
      `@layer components.consumer { #probe-c { display: block; } }\n${LAYERS_CSS}\n${ATOMIC_CSS}`,
    ],
    { id: 'probe-c', loaded: 'block', unloaded: 'none' },
  ],
]

describe('AC-layer-order-guard-49: where an engine drops the rule before an @import it loads it, and where it keeps the rule it does not', () => {
  it.each(LATE)(
    'row %s: the engines that load the @import: %s',
    async (_row, loads, texts, probe) => {
      mount(texts)
      await settled()
      const isLoaded = isLoadedHere(loads)

      expect(color('probe-i') === GREEN).toBe(isLoaded)
      expect(display(probe.id)).toBe(isLoaded ? probe.loaded : probe.unloaded)
    },
  )
})
