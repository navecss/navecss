/**
 * The page an engines test reads: the built sheets as consumer sheets, static markup carrying the
 * package's classes, and the root font size the test gives it. Static, because what is read is
 * what an engine computes from the sheets, not what a component renders.
 */

import tokens from '@navecss/tokens/css?raw'
import floorTokens from 'navecss-tokens-floor/css?raw'

import { PREFIX } from '../../../support/ring-forms.ts'

/**
The root font sizes every length is read at, in px.
 */
export const ROOTS = [10, 12, 16, 20, 24, 28, 32] as const

/**
 * The two token sheets the stylesheet has to hold on: the ones built beside it, and the published
 * ones at the lowest version the package accepts.
 */
export const TOKEN_SHEETS = [
  ['the built tokens', tokens],
  ['the tokens at the peer floor', floorTokens],
] as const

const STILL = '*, *::before, *::after { transition: none !important; animation: none !important }'

export interface Scene {
  readonly dispose: () => void
  readonly find: (selector: string) => HTMLElement
  readonly setRoot: (size: number) => void
}

const opened = new Set<Scene>()

/**
 * Puts sheets and markup in the page. The root size is the page's own until `setRoot`. It stays
 * until `dispose` or `closeScenes`.
 */
export const openScene = (html: string, sheets: readonly string[]): Scene => {
  const styles = [...sheets, STILL].map((css) => {
    const style = document.createElement('style')
    style.textContent = css
    document.head.append(style)
    return style
  })
  const container = document.createElement('div')
  container.innerHTML = html
  document.body.append(container)
  const scene: Scene = {
    dispose: () => {
      opened.delete(scene)
      for (const node of [container, ...styles]) node.remove()
      document.documentElement.style.removeProperty('font-size')
    },
    find: (selector) => {
      const found = container.querySelector<HTMLElement>(selector)
      if (found === null) throw new Error(`the scene has no ${selector}`)
      return found
    },
    setRoot: (size) => {
      document.documentElement.style.fontSize = `${String(size)}px`
    },
  }
  opened.add(scene)
  return scene
}

/**
Takes every scene still open out of the page, for a test file's `afterEach`.
 */
export const closeScenes = (): void => {
  for (const scene of opened) scene.dispose()
}

/**
 * What `read` finds wrong at each root size, one line each, led by the size.
 */
export const problemsAtRoots = (
  scene: Scene,
  read: (root: number) => readonly string[],
  roots: readonly number[] = ROOTS,
): string[] =>
  roots.flatMap((root) => {
    scene.setRoot(root)
    return read(root).map((problem) => `${String(root)}px root: ${problem}`)
  })

/**
 * A sheet with one piece of its text replaced, which has to be there. A string `to` goes in as it
 * is written; to put a pattern's group back, `to` is a function of the match and its groups.
 */
export const withText = (
  css: string,
  from: RegExp | string,
  to: string | ((match: string, ...groups: string[]) => string),
): string => {
  const changed = css.replace(from, (match: string, ...groups: string[]) =>
    typeof to === 'function' ? to(match, ...groups) : to,
  )
  if (changed === css) throw new Error(`the sheet does not hold ${String(from)}`)
  return changed
}

/**
A consumer's own values for some tokens.
 */
export const overrides = (values: Readonly<Record<string, string>>): string =>
  `@layer overrides { :root { ${Object.entries(values)
    .map(([name, value]) => `${name}: ${value}`)
    .join('; ')} } }`

/**
A computed length in px, as a number. NaN for a keyword, so a comparison with it fails.
 */
export const px = (value: string): number => Number(value.replace('px', '') || 'none')

/**
The used value of one property, in px.
 */
export const read = (element: Element, property: string, pseudo?: string): number =>
  px(getComputedStyle(element, pseudo).getPropertyValue(property))

/**
The length a CSS value computes to at the current root size, unrounded.
 */
export const lengthOf = (value: string): number => {
  const probe = document.createElement('div')
  probe.style.cssText = `position: fixed; visibility: hidden; width: ${value}`
  document.body.append(probe)
  const length = read(probe, 'width')
  probe.remove()
  return length
}

/**
Two lengths are the same when they are within what an engine's own layout unit rounds away.
 */
export const isSame = (a: number, b: number, tolerance = 0.02): boolean =>
  Math.abs(a - b) <= tolerance

export interface ClassRule {
  readonly name: string
  /**
  The nested rule's selector as the engine writes it, empty for the class's own declarations.
   */
  readonly selector: string
  readonly style: CSSStyleDeclaration
}

const styleRulesIn = (rules: CSSRuleList): CSSStyleRule[] =>
  [...rules].flatMap((rule) => {
    if (rule instanceof CSSStyleRule) return [rule]
    return 'cssRules' in rule ? styleRulesIn(rule.cssRules as CSSRuleList) : []
  })

/**
 * The rules of the package's classes, as the engine parsed them, one level of nesting deep.
 */
export const classRules = (css: string): ClassRule[] => {
  const sheet = new CSSStyleSheet()
  sheet.replaceSync(css)
  return styleRulesIn(sheet.cssRules).flatMap((rule) => {
    const name = rule.selectorText.replace(`.${PREFIX}`, '')
    return [
      { name, selector: '', style: rule.style },
      ...styleRulesIn(rule.cssRules).map(({ selectorText, style }) => ({
        name,
        selector: selectorText,
        style,
      })),
    ]
  })
}

/**
The names of the classes with a rule that passes, each once.
 */
export const classesWhere = (css: string, isWanted: (rule: ClassRule) => boolean): string[] => [
  ...new Set(
    classRules(css)
      .filter((rule) => isWanted(rule))
      .map(({ name }) => name),
  ),
]

/**
The attributes that select each of the package's classes: `nave-base-ui-` and a name.
 */
export const classed = (...names: readonly string[]): string =>
  `class="${names.map((name) => `${PREFIX}${name}`).join(' ')}"`

/**
Focuses an element the way the keyboard would, so that it shows its ring.
 */
export const focusVisibly = (element: HTMLElement): void => {
  element.blur()
  element.focus({ focusVisible: true })
  if (!element.matches(':focus-visible')) throw new Error('the element shows no focus')
}

export { default as stylesheet } from '../../../../dist/styles.css?raw'
export { default as atomic } from '@navecss/core/atomic?raw'
export { default as tokens } from '@navecss/tokens/css?raw'
export { default as floorTokens } from 'navecss-tokens-floor/css?raw'
