/**
 * What the layer-order recipe rows read of the browser for the `/nested` route. Not a test file and
 * registers no tests. It imports Chromium, so no row under `test/build` may reach it.
 */
import type { Verdict } from './layer-order-probes.ts'

import { computed, withPage } from './chromium.ts'
import { verdictOf } from './layer-order-probes.ts'

/**
 * The verdict for the probes of the `/nested` route, read from the server at `origin`. Fails,
 * naming both values, when they are neither both `block` nor both `none`.
 */
export async function measureNested(origin: string): Promise<Verdict> {
  const display = await withPage(async (page) => {
    await page.goto(`${origin}/nested`)
    return {
      overrides: await computed(page, '#nested-probe-o', 'display'),
      consumer: await computed(page, '#nested-probe-c', 'display'),
    }
  })
  const verdict = verdictOf(display)
  if (verdict === undefined) {
    throw new Error(
      `/nested: the probes are neither held nor inverted: #nested-probe-o computes "${display.overrides}", #nested-probe-c computes "${display.consumer}"`,
    )
  }
  return verdict
}
