/**
 * The floor warning as the plugin's documentation specifies it, and a logger that records what a
 * build warns.
 */
import { createLogger, type Logger } from 'vite'

import { FLOOR_PROSE } from '../../src/browser-floor.ts'

/**
 * The opening every floor warning shares, which the command-line rows count.
 */
export const WARNING_OPENING = 'navePlugin(): the CSS target'

/**
 * A logger that records every `warn` message and prints nothing.
 */
export function recordingLogger(): { logger: Logger; warnings: string[] } {
  const warnings: string[] = []
  const logger = createLogger('silent')
  logger.warn = (message) => {
    warnings.push(message)
  }
  return { logger, warnings }
}

/**
 * `A`, `A and B`, `A, B and C`.
 */
function joined(items: readonly string[]): string {
  if (items.length <= 1) return items.join('')
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`
}

/**
 * The sibling `build.cssTarget` path of a `build.target` path; any other path as it is.
 */
function cssTargetSibling(configPath: string): string {
  return configPath.endsWith('build.target')
    ? `${configPath.slice(0, -'build.target'.length)}build.cssTarget`
    : configPath
}

/**
 * The warning the documentation specifies for the config paths `paths`, below the floor, in the
 * order given: the template transcribed from the spec's message, with the floor sentence read from
 * the one source.
 */
export function expectedWarning(paths: readonly string[]): string {
  const subject =
    paths.length === 1
      ? `the CSS target in ${joined(paths)} is`
      : `the CSS targets in ${joined(paths)} are`
  const fix = [...new Set(paths.map((each) => cssTargetSibling(each)))]
  const targets = paths.filter((each) => each.endsWith('build.target'))
  const siblings = targets.map((each) => cssTargetSibling(each))
  const derived =
    targets.length === 0
      ? ''
      : ` Vite uses ${joined(targets)} for CSS as well when ${joined(siblings)} ${siblings.length === 1 ? 'is' : 'are'} unset.`
  const derivedFix =
    targets.length === 0
      ? ''
      : ` Unlike ${joined(targets)}, ${joined(siblings)} ${siblings.length === 1 ? 'applies' : 'apply'} to CSS only, so your JavaScript target stays as it is.`
  return (
    `navePlugin(): ${subject} below Nave's browser floor (${FLOOR_PROSE}).${derived} ` +
    "Nave's colours need the floor whatever the target, so a lower one does not make them work in " +
    'older browsers, and it can cost you: the build can rewrite light-dark() in your CSS, ' +
    "Nave's colours included, into an emulation that a color-scheme set from script, or on part " +
    `of the page, does not switch. Set ${joined(fix)} to the floor or above, in your Vite config ` +
    `and in any plugin that sets ${fix.length === 1 ? 'it' : 'them'}.${derivedFix} ` +
    'See "Vite plugin setup" in node_modules/@navecss/core/README.md.'
  )
}
