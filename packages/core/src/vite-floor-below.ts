/**
 * Whether a CSS target Vite resolved is below Nave's browser floor. A target can name engine
 * releases (`chrome124`, `safari17.6`), an ECMAScript year (`es2020`), `esnext`, or `false`; under
 * Lightning CSS it is an object of packed versions. Only the engines the floor names are compared,
 * plus Internet Explorer, which is below any floor; an engine the floor does not name is left alone.
 */
import { FLOOR_ENGINES, FLOOR_LIGHTNINGCSS } from './browser-floor.ts'

const ENGINE_TARGET = /^([a-z_]+)(\d+(?:\.\d+)*)$/i
const ES_TARGET = /^es(\d+)$/i

/**
 * The first ECMAScript year Vite 8.2.1 and 8.3.5 map at or above the floor.
 */
const FIRST_ES_AT_FLOOR = 2025

/**
 * `[major, minor]` of a version written `18`, `16.4` or `17.6.1`.
 */
function versionOf(text: string): [number, number] {
  const [major = 0, minor = 0] = text.split('.').map(Number)
  return [major, minor]
}

/**
 * Whether `[major, minor]` comes before `floor`.
 */
function isOlder(version: readonly [number, number], floor: readonly [number, number]): boolean {
  return version[0] < floor[0] || (version[0] === floor[0] && version[1] < floor[1])
}

/**
 * Whether one target entry, such as `chrome124` or `es2020`, is below the floor.
 */
function isEntryBelow(entry: string): boolean {
  const es = ES_TARGET.exec(entry)
  if (es) {
    // `es5` and `es6` read as numbers below any year, so they are below the floor too.
    return Number(es[1]) < FIRST_ES_AT_FLOOR
  }
  const engine = ENGINE_TARGET.exec(entry)
  if (!engine) return false
  const name = engine[1]!.toLowerCase()
  if (name === 'ie') return true
  const floor = FLOOR_ENGINES.find((candidate) => candidate.vite === name)
  return floor !== undefined && isOlder(versionOf(engine[2]!), floor.version)
}

/**
 * Whether a resolved `build.cssTarget` (a string, a list of strings, or `false`) is below the
 * floor in any engine the floor names.
 */
export function isCssTargetBelow(target: unknown): boolean {
  if (typeof target === 'string') return isEntryBelow(target)
  if (!Array.isArray(target)) return false
  return target.some((entry) => typeof entry === 'string' && isEntryBelow(entry))
}

/**
 * Whether Lightning CSS's `targets` object is below the floor in any engine the floor names.
 */
export function isLightningTargetsBelow(targets: unknown): boolean {
  if (typeof targets !== 'object' || targets === null) return false
  const packed = targets as Readonly<Record<string, unknown>>
  if (typeof packed.ie === 'number') return true
  return FLOOR_ENGINES.some((engine) => {
    const value = packed[engine.lightningcss]
    const floor = FLOOR_LIGHTNINGCSS[engine.lightningcss]
    return typeof value === 'number' && floor !== undefined && value < floor
  })
}
