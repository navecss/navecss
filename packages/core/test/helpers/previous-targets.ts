/**
 * Vite's previous default CSS targets, stated explicitly. The Vite plugin now sets Nave's floor when
 * a project states no target, so a fixture that measures what a build below the floor does states
 * these instead of leaving the keys unset, and checks that its build really lowered the CSS.
 */

/**
 * The targets Vite 8.2.1 and 8.3.5 resolve `'baseline-widely-available'` to, in Vite's spelling
 * and in Lightning CSS's.
 */
export const OLD: string[] = ['chrome111', 'edge111', 'firefox114', 'safari16.4', 'ios16.4']
export const OLD_LC: Record<string, number> = {
  chrome: 111 << 16,
  edge: 111 << 16,
  firefox: 114 << 16,
  safari: (16 << 16) | (4 << 8),
  ios_saf: (16 << 16) | (4 << 8),
}

/**
 * Throws when `css`, the output of a build at the previous targets, still holds a nested `&` rule:
 * those targets lower CSS nesting, so a nested rule means the build no longer reaches the lowered
 * case the fixture named `fixture` exists to measure.
 */
export function assertLowered(css: string, fixture: string): void {
  if (css.includes('&')) {
    throw new Error(
      `${fixture}: the build kept a nested & rule, so it did not lower CSS for Vite's previous targets and the fixture no longer measures the lowered case`,
    )
  }
}
