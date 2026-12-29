/**
 * Runs the layer order check on a fixture under both values of `uncheckedLayerOrder` and says where
 * they differ: `'error'` stops the build on what `'warn'` warns about, with the same reasons, routes
 * and files. Each test file that makes such a build calls `registerParity()`, and then every build
 * that a shared runner checks is compared too, whatever the row is about. Not a test file and
 * registers no tests.
 */
import { existsSync } from 'node:fs'
import path from 'node:path'
import { afterAll, expect } from 'vitest'

import type { HookConfig } from '../../src/hook.ts'
import type { UncheckedLayerOrder } from '../../src/layer-order.ts'
import type { NaveOptions } from '../../src/options.ts'
import type { Recorded } from './layer-order-record.ts'
import type { Project } from './project.ts'

import { checkBuild } from '../../src/hook.ts'
import { NEXT_INLINE_CSS_STOP } from '../../src/layer-order-stops.ts'
import { nextVersion } from '../../src/next-version.ts'
import { builtStylesheets, hasAtomRules } from '../../src/output-check.ts'
import { hookMetadata } from './build-output.ts'
import { saidIn } from './layer-order-reasons.ts'
import { recording } from './layer-order-record.ts'

/**
 * How the two values compare on one build. `same`: they name the same things, or nothing.
 * `inversion`: so they do, and a route out of order stops both. `inline css`: the default is silent
 * under `experimental.inlineCss`. `no record`: the default does not run the check on a build with no
 * record from the PostCSS plugin and no atom in its CSS. `apart`: they differ and none of these is
 * why.
 */
export type Comparison = 'apart' | 'inline css' | 'inversion' | 'no record' | 'same'

/**
 * A build and what the check is given with it, the value of the option apart.
 */
export interface Compared {
  readonly config?: HookConfig
  readonly distDir?: string
  readonly options: NaveOptions
  readonly project: Project
}

const INVERSION = 'withNave(): the layers on route '

/**
 * How every text of the layer order check opens under either value, an inversion apart. One that
 * opened otherwise would be left out of the comparison.
 */
export const LAYER_ORDER =
  /^withNave\(\): (?:with uncheckedLayerOrder|the layer order |this build's CSS )/u

/**
 * Whether a text has no twin under the other value: an inversion, or the stop that says the check
 * does not run.
 */
const isWhole = (text: string): boolean =>
  text.startsWith(INVERSION) || text === NEXT_INLINE_CSS_STOP

/**
 * What the layer order check printed under a value: each text with no twin as it is, and each other
 * text of the check as its reason and what it lists.
 */
function namesIn(
  recorded: Recorded,
  value: UncheckedLayerOrder,
  slots: { readonly dist: string; readonly version: string },
): string[] {
  return recorded.calls
    .filter(({ text }) => text.startsWith(INVERSION) || LAYER_ORDER.test(text))
    .map(({ text }) => (isWhole(text) ? text : saidIn(text, value, slots)))
    .toSorted((a, b) => a.localeCompare(b))
}

/**
 * Whether the build left no record of the PostCSS plugin and its CSS holds no atom.
 */
function isUnrecorded(project: Project, distDir: string, recordDistDir: string): boolean {
  if (existsSync(path.join(project.dir, recordDistDir, 'cache'))) return false
  return !hasAtomRules(builtStylesheets(project.dir, distDir))
}

/**
 * How the two values compare on a build. `run` is the real check unless a scratch copy is given.
 */
export async function comparisonOf(
  { config = {}, distDir = '.next', options, project }: Compared,
  run: typeof checkBuild = checkBuild,
): Promise<Comparison> {
  const slots = { dist: distDir, version: nextVersion(project.dir) }
  const namesUnder = async (value: UncheckedLayerOrder): Promise<string[]> => {
    const given = { ...config, uncheckedLayerOrder: value }
    const recorded = await recording(() => run(hookMetadata(project, distDir), options, given))
    return namesIn(recorded, value, slots)
  }
  const warned = await namesUnder('warn')
  const stopped = await namesUnder('error')
  if (JSON.stringify(warned) === JSON.stringify(stopped)) {
    return warned.some((text) => text.startsWith(INVERSION)) ? 'inversion' : 'same'
  }
  if (warned.length > 0) return 'apart'
  if (config.isInlineCss === true) return 'inline css'
  return isUnrecorded(project, distDir, config.recordDistDir ?? distDir) ? 'no record' : 'apart'
}

/**
 * How many builds of this test file were compared, and whether it registered.
 */
const registry = { compared: 0, isRegistered: false }

/**
 * Has every build that a shared runner checks in this test file compared under both values. A file
 * that registers and has none compared fails.
 */
export function registerParity(): void {
  registry.isRegistered = true
  afterAll(() => {
    expect(registry.compared, 'the builds of this file compared under both values').toBeGreaterThan(
      0,
    )
  })
}

/**
 * Counts builds that the file compares under both values by itself.
 */
export function countCompared(builds: number): void {
  registry.compared += builds
}

/**
 * Compares the two values on a build the file checks, when the file has registered.
 */
export async function compareValues(compared: Compared): Promise<void> {
  if (!registry.isRegistered) return
  countCompared(1)
  expect(await comparisonOf(compared), 'the two values compared on this build').not.toBe('apart')
}
