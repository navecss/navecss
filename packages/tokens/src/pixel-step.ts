/**
 * The pixel step: the vendor key that marks a dimension to be emitted in whole pixels, never below
 * its size at a 16px root, and the CSS value the build writes for it. The format has no notion of a
 * smallest size, so `$value` keeps the plain rem.
 */
const PIXEL_STEP_KEY = 'dev.navecss.pixelStep'

const REM = /^(\d*\.?\d+)rem$/

/**
The root font size a floor in px is written for: the one browsers start from.
 */
const ROOT_PX = 16

/**
 * What a token node's `$extensions` holds under the pixel step's key, unchecked, or `undefined`
 * when it holds none.
 */
export function readPixelStep(extensions: unknown): unknown {
  return Object.entries(extensions ?? {}).find(([key]) => key === PIXEL_STEP_KEY)?.[1]
}

/**
 * The value of a token that carries a pixel step: the rem it resolved to, rounded down to a whole
 * number of steps and never below its size at a 16px root. Refuses a value that is not a rem
 * above 0, a step that is not a whole number above 0, and a floor the step does not divide, which
 * the rounding would take below itself.
 */
export function inWholePixels(key: string, value: string | number, step: unknown): string {
  const rem = Number(REM.exec(String(value))?.[1] ?? 0)
  if (rem <= 0) {
    throw new TypeError(
      `DTCG 2025.10 reader: "${key}" has a pixel step, so it needs a rem value above 0, ` +
        `not "${String(value)}"`,
    )
  }
  if (typeof step !== 'number' || !Number.isSafeInteger(step) || step < 1) {
    throw new TypeError(
      `DTCG 2025.10 reader: "${key}" needs a pixel step that is a whole number above 0, ` +
        `not ${JSON.stringify(step)}`,
    )
  }
  const floor = rem * ROOT_PX
  if (floor % step !== 0) {
    throw new TypeError(
      `DTCG 2025.10 reader: "${key}" is ${String(floor)}px at a ${String(ROOT_PX)}px root, which ` +
        `is not a multiple of its pixel step, ${String(step)}`,
    )
  }
  return `round(down, max(${String(floor)}px, ${String(value)}), ${String(step)}px)`
}
