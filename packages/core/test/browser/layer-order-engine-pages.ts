/**
 * Pages for the layer order rows that run in Chromium, Firefox and WebKit: each text of a row is
 * one `<style>`, then Nave's atomic layer and the probe stylesheet, so the page computes what a
 * visitor sees. Not a test file.
 */
import { commands } from 'vitest/browser'

import ATOMIC_CSS from '../../dist/atomic.css?raw'

/**
 * The order the contract gives, as the pairs a probe tests: each pair's later layer wins a
 * property the earlier one sets only where the page holds that pair in order.
 */
const PAIRS: readonly (readonly [string, string])[] = [
  ['tokens.defaults', 'tokens.presets'],
  ['tokens.presets', 'reset'],
  ['reset', 'atomic'],
  ['atomic', 'components.nave'],
  ['components.nave', 'components.consumer'],
  ['components.consumer', 'overrides'],
]

/**
 * A probe for the layer the contract names: the element is hidden by Nave's atomic layer unless
 * the layer is above it.
 */
const SHOW_RULES = `@layer overrides { #probe-o { display: block; } }
@layer components.consumer { #probe-c { display: block; } }`

/**
 * The probe stylesheet of every adjacent pair of the contract's seven names: one element styled
 * in both layers of a pair, the later layer's value winning where the pair holds.
 */
const PAIR_RULES = PAIRS.map(
  ([earlier, later], index) =>
    `@layer ${earlier} { #pair-${index} { color: rgb(255, 0, 0); } } @layer ${later} { #pair-${index} { color: rgb(0, 0, 255); } }`,
).join('\n')

/**
 * Mounts `texts` as `<style>` elements, in order, then the atomic layer and the probes, and the
 * probe elements.
 */
export function mount(texts: readonly string[]): void {
  for (const text of [...texts, ATOMIC_CSS, SHOW_RULES, PAIR_RULES]) {
    const style = document.createElement('style')
    style.dataset.fixture = 'true'
    style.textContent = text
    document.head.append(style)
  }
  document.body.innerHTML = `<div id="probe-o" class="nave-hidden"></div>
    <div id="probe-c" class="nave-hidden"></div>${PAIRS.map((_pair, index) => `<div id="pair-${index}"></div>`).join('')}`
}

/**
 * Removes what `mount` added.
 */
export function unmount(): void {
  for (const node of document.head.querySelectorAll('style[data-fixture]')) node.remove()
  document.body.replaceChildren()
}

/**
 * What a probe computes for the offending layer: `INVERTED` when the layer lost to Nave's atomic
 * layer, which the contract puts before it.
 */
export function layerVerdict(id: 'probe-c' | 'probe-o'): 'HOLDS' | 'INVERTED' {
  return getComputedStyle(document.querySelector(`#${id}`)!).display === 'none'
    ? 'INVERTED'
    : 'HOLDS'
}

/**
 * What the page computes of the seven names: it `HOLDS` when each adjacent pair is in the
 * contract's order, and is `INVERTED` otherwise.
 */
export function pairVerdict(): 'HOLDS' | 'INVERTED' {
  const isHolds = PAIRS.every(
    (_pair, index) =>
      getComputedStyle(document.querySelector(`#pair-${index}`)!).color === 'rgb(0, 0, 255)',
  )
  return isHolds ? 'HOLDS' : 'INVERTED'
}

/**
 * Runs `read` with the page rendered for print.
 */
export async function underPrint<T>(read: () => T): Promise<T> {
  await commands.emulateMedia('print')
  try {
    return read()
  } finally {
    await commands.emulateMedia('screen')
  }
}

type Engine = 'chromium' | 'firefox' | 'webkit'

/**
 * The engine the page runs in.
 */
export const ENGINE: Engine = (() => {
  if (navigator.userAgent.includes('Firefox')) return 'firefox'
  return navigator.userAgent.includes('Chrome') ? 'chromium' : 'webkit'
})()

/**
 * The cell of `cells`, in the order Chromium, Firefox, WebKit, for the engine the page runs in.
 */
export function inThisEngine<T>(cells: readonly [T, T, T]): T {
  return cells[['chromium', 'firefox', 'webkit'].indexOf(ENGINE)]!
}

export { default as LAYERS_CSS } from '../../dist/layers.css?raw'
