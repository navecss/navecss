/**
 * The warning `vite build` prints when a CSS target is below Nave's browser floor. It names each
 * config key below the floor by where its value was written, says what a lower target costs, and
 * says what to set instead. It never says the plugin set anything.
 */
import { FLOOR_PROSE } from './browser-floor.ts'

/**
 * `A`, `A and B`, `A, B and C`.
 */
function listed(items: readonly string[]): string {
  if (items.length <= 1) return items.join('')
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`
}

/**
 * `build.cssTarget` for `build.target`, `environments.ssr.build.cssTarget` for
 * `environments.ssr.build.target`; any other path as it is.
 */
function cssTargetOf(configPath: string): string {
  return configPath.endsWith('build.target')
    ? `${configPath.slice(0, -'target'.length)}cssTarget`
    : configPath
}

/**
 * The sentences that explain a target derived from `build.target`, empty when none is.
 */
function derivedSentences(paths: readonly string[]): { derived: string; fix: string } {
  const targets = paths.filter((each) => each.endsWith('build.target'))
  if (targets.length === 0) return { derived: '', fix: '' }
  const siblings = targets.map((each) => cssTargetOf(each))
  const isOne = siblings.length === 1
  return {
    derived: ` Vite uses ${listed(targets)} for CSS as well when ${listed(siblings)} ${isOne ? 'is' : 'are'} unset.`,
    fix: ` Unlike ${listed(targets)}, ${listed(siblings)} ${isOne ? 'applies' : 'apply'} to CSS only, so your JavaScript target stays as it is.`,
  }
}

/**
 * The warning for the config paths `paths`, each below the floor, in the order given.
 */
export function floorWarning(paths: readonly string[]): string {
  const subject =
    paths.length === 1
      ? `the CSS target in ${listed(paths)} is`
      : `the CSS targets in ${listed(paths)} are`
  const toSet = [...new Set(paths.map((each) => cssTargetOf(each)))]
  const { derived, fix } = derivedSentences(paths)
  return [
    `navePlugin(): ${subject} below Nave's browser floor (${FLOOR_PROSE}).${derived}`,
    "Nave's colours need the floor whatever the target, so a lower one does not make them work in older browsers, and it can cost you: the build can rewrite light-dark() in your CSS, Nave's colours included, into an emulation that a color-scheme set from script, or on part of the page, does not switch.",
    `Set ${listed(toSet)} to the floor or above, in your Vite config and in any plugin that sets ${toSet.length === 1 ? 'it' : 'them'}.${fix}`,
    'See "Vite plugin setup" in node_modules/@navecss/core/README.md.',
  ].join(' ')
}
