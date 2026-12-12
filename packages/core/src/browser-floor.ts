/**
 * Nave's browser floor, held once: the oldest release of each engine Nave's stylesheets render in
 * (relative colour syntax and `light-dark()` set it; `docs/04-adr/0005-browser-floor.md` says
 * why). Everything that spells the floor in code reads it from here, in the spelling of the tool
 * it is handed to, and a test holds every documentation fence to the same renderings.
 *
 * Not exported from the package: the plugin applies it, and no consumer has a use for the module.
 */

/**
 * A browser engine and its oldest supported release, as `[major, minor]`.
 */
interface FloorEngine {
  /**
   * The engine's name in Vite's and esbuild's targets (`chrome125`).
   */
  readonly vite: string
  /**
   * The engine's name in browserslist's queries (`chrome 125`).
   */
  readonly browserslist: string
  /**
   * The engine's key in Lightning CSS's `targets` object.
   */
  readonly lightningcss: string
  readonly version: readonly [major: number, minor: number]
}

export const FLOOR_ENGINES: readonly FloorEngine[] = [
  { vite: 'chrome', browserslist: 'chrome', lightningcss: 'chrome', version: [125, 0] },
  { vite: 'edge', browserslist: 'edge', lightningcss: 'edge', version: [125, 0] },
  { vite: 'firefox', browserslist: 'firefox', lightningcss: 'firefox', version: [128, 0] },
  { vite: 'safari', browserslist: 'safari', lightningcss: 'safari', version: [18, 0] },
  { vite: 'ios', browserslist: 'ios_saf', lightningcss: 'ios_saf', version: [18, 0] },
]

/**
 * `125`, or `16.4` when the minor is not zero.
 */
function versionText([major, minor]: readonly [number, number]): string {
  return minor === 0 ? String(major) : `${major}.${minor}`
}

/**
 * The floor as Vite's `build.cssTarget` list.
 */
export const FLOOR_VITE: readonly string[] = FLOOR_ENGINES.map(
  (engine) => `${engine.vite}${versionText(engine.version)}`,
)

/**
 * The floor as browserslist's queries, the `browserslist` key of a `package.json`.
 */
export const FLOOR_BROWSERSLIST: readonly string[] = FLOOR_ENGINES.map(
  (engine) => `${engine.browserslist} ${versionText(engine.version)}`,
)

/**
 * The floor as Lightning CSS's `targets`: each version packed as `major << 16 | minor << 8`.
 */
export const FLOOR_LIGHTNINGCSS: Readonly<Record<string, number>> = Object.fromEntries(
  FLOOR_ENGINES.map((engine) => [
    engine.lightningcss,
    (engine.version[0] << 16) | (engine.version[1] << 8),
  ]),
)

/**
 * The version of the engine named `name` in Vite's spelling, as text.
 */
function viteVersion(name: string): string {
  const engine = FLOOR_ENGINES.find((candidate) => candidate.vite === name)
  return versionText(engine!.version)
}

/**
 * `Chrome and Edge 125` when the two share a version, `Chrome 125, Edge 126` when they do not.
 */
function pairText(first: string, second: string, firstName: string, secondName: string): string {
  const [a, b] = [viteVersion(first), viteVersion(second)]
  return a === b ? `${firstName} and ${secondName} ${a}` : `${firstName} ${a}, ${secondName} ${b}`
}

/**
 * The floor in a sentence: `Chrome and Edge 125, Firefox 128, Safari 18`. iOS ships Safari's
 * engine, so the sentence names it only when its version differs from Safari's.
 */
export const FLOOR_PROSE = [
  pairText('chrome', 'edge', 'Chrome', 'Edge'),
  `Firefox ${viteVersion('firefox')}`,
  viteVersion('ios') === viteVersion('safari')
    ? `Safari ${viteVersion('safari')}`
    : `Safari ${viteVersion('safari')}, iOS ${viteVersion('ios')}`,
].join(', ')
