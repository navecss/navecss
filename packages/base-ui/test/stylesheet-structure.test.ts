import type { AtRule, ChildNode, Declaration, Root, Rule } from 'postcss'
import type { Attribute } from 'postcss-selector-parser'

import postcss from 'postcss'
import selectorParser from 'postcss-selector-parser'
import { describe, expect, it } from 'vitest'

import type { SelectorNode } from './support/selector.ts'

import { compareText } from '../scripts/compare-text.ts'
import { buildState } from './support/feedback-build.ts'
import {
  allStatesFeedback,
  DRAFT_CLASSES_FEEDBACK,
  type DraftFeedback,
  DRAFTS_FEEDBACK,
  expectedSheet,
  NEW_CLASSES_FEEDBACK,
  RING_REGISTRATION,
  stateKeyFeedback,
} from './support/feedback-states.ts'
import { focusRingClasses, isRingWidthSetter, THUMB } from './support/focus.ts'
import {
  BAR_RULE,
  LIST_ONLY,
  PADDED_ITEM,
  PADDED_LIST,
  RING_PROPERTY,
  RING_WIDTH,
  THUMB_RULE,
} from './support/ring-forms.ts'
import { splitSelectorList } from './support/selector-list.ts'
import { attributeReads, selectorNodes } from './support/selector.ts'
import { type FlatRule, flatten, flattenRules, readStylesheet } from './support/stylesheet.ts'
import { firstOrderStatement, workspaceTokensCss } from './support/tokens.ts'

const PREFIX = 'nave-base-ui-'

const GUARD_QUERY = '(prefers-reduced-motion: reduce)'
const GUARD_VALUE = 'calc(0 * var(--nave-motion-duration-fast))'

/**
 * Applies an edit to a parsed copy of the stylesheet and returns the result's text.
 */
const mutate = (edit: (root: Root) => void, css: string = readStylesheet()): string => {
  const root = postcss.parse(css)
  edit(root)
  return root.toString()
}

const classRule = (root: Root, name: string): Rule => {
  const found = root.nodes
    .flatMap((node) => (node.type === 'atrule' ? (node.nodes ?? []) : [node]))
    .find((node) => node.type === 'rule' && node.selector === `.${PREFIX}${name}`)
  if (found?.type !== 'rule') throw new Error(`no .${PREFIX}${name} rule`)
  return found
}

const isLayerBlock = (node: ChildNode): boolean =>
  node.type === 'atrule' &&
  node.name === 'layer' &&
  node.params === 'components.nave' &&
  node.nodes !== undefined

const orderViolations = (first: ChildNode | undefined): string[] => {
  if (first?.type !== 'atrule' || first.name !== 'layer' || first.nodes !== undefined) {
    return ['the first node is not a block-less @layer at-rule']
  }
  const expected = firstOrderStatement(workspaceTokensCss())
  return first.params === expected ? [] : [`the order statement is not the tokens package's`]
}

// The two `z-index` the stylesheet may hold (AC-17), each as the value and the rule that admit it:
// the top-level class rule, which sits in the `components.nave` layer and nowhere else, then the
// nested rule, if it is in one. The toast area is a portalled container that exists before the
// overlays it must sit above. The Slider's bar lies under the outline of its own element, inside a
// stacking context Base UI already makes there.
const ADMITTED_Z_INDEXES = [
  { rule: [`.${PREFIX}toast-placement`], value: 'var(--nave-layer-toast)' },
  { rule: [`.${THUMB}`, BAR_RULE], value: '-1' },
]

const isComponentsLayer = (node: Rule['parent']): boolean =>
  node?.type === 'atrule' &&
  node.name === 'layer' &&
  node.params === 'components.nave' &&
  node.parent?.type === 'root'

/**
 * Whether a node is the rule the selectors name, the outermost first, with nothing between two of
 * them and the layer around the first.
 */
const isRuleAt = (node: Declaration['parent'], selectors: readonly string[]): boolean => {
  const own = selectors.at(-1)
  if (own === undefined) return isComponentsLayer(node)
  return (
    node?.type === 'rule' && node.selector === own && isRuleAt(node.parent, selectors.slice(0, -1))
  )
}

const isAdmittedZIndex = (decl: Declaration): boolean =>
  ADMITTED_Z_INDEXES.some(({ rule, value }) => decl.value === value && isRuleAt(decl.parent, rule))

const whereIs = (decl: Declaration): string =>
  decl.parent?.type === 'rule' ? decl.parent.selector : 'a rule-less place'

const forbiddenViolations = (root: Root): string[] => {
  const problems: string[] = []
  root.walkAtRules((rule) => {
    if (['import', 'keyframes', 'nave'].includes(rule.name)) problems.push(`@${rule.name}`)
  })
  root.walkRules((rule) => {
    if (/:root|\bhtml\b/.test(rule.selector)) problems.push(`selector ${rule.selector}`)
  })
  // The one custom property a rule may set is the private width of the ring, in the three rules that
  // read it.
  const customProperties = flatten(root.toString())
    .filter((item) => item.property.startsWith('--') && !isRingWidthSetter(item))
    .map((item) => `custom property ${item.property}`)
  problems.push(...customProperties)
  root.walkDecls((decl) => {
    // A property name is ASCII case-insensitive, so `Z-INDEX` is a z-index too.
    const property = decl.prop.toLowerCase()
    if (property === 'isolation') problems.push(`property ${decl.prop} in ${whereIs(decl)}`)
    if (property === 'z-index' && !isAdmittedZIndex(decl)) {
      problems.push(`property ${decl.prop} in ${whereIs(decl)}`)
    }
  })
  return problems
}

/**
 * Whether a node is the registration of the ring's private width, byte for byte.
 */
const isRingRegistration = (node: ChildNode): boolean =>
  `\n${node.toString()}\n` === RING_REGISTRATION

/**
 * What AC-18's first scenario asserts, as the list of what is wrong. One node outside the layer is
 * admitted: the registration of the ring's private width, once.
 */
const componentsOnlyViolations = (css: string): string[] => {
  const root = postcss.parse(css)
  const [first, ...rest] = root.nodes.filter((node) => node.type !== 'comment')
  const registration = rest.find((node) => isRingRegistration(node))
  const stray = rest
    .filter((node) => !isLayerBlock(node) && node !== registration)
    .map(() => 'a top-level node is not an @layer components.nave block')
  return [...orderViolations(first), ...stray, ...forbiddenViolations(root)]
}

describe('AC-base-ui-feedback-navigation-17, AC-base-ui-overlay-completion-20 and AC-base-ui-bridge-18: the stylesheet is components-only, its order statement is live and first, and it holds two z-index', () => {
  it("has nothing in it but the order statement, components.nave blocks and the ring's registration, and no forbidden construct", () => {
    expect(componentsOnlyViolations(readStylesheet())).toEqual([])
  })

  it('admits a comment before the order statement and between nodes: comments are not nodes', () => {
    const css = `/*! NaveCSS */\n${readStylesheet()}\n/* end */\n`

    expect(componentsOnlyViolations(css)).toEqual([])
  })

  it('reds on a stylesheet that carries an @import first (the prototype shape)', () => {
    const prototype = `@import url('@navecss/tokens/css');\n${readStylesheet()}`

    expect(componentsOnlyViolations(prototype)).not.toEqual([])
  })

  it('reds on a copy with the order statement moved after the first block', () => {
    const moved = mutate((root) => {
      const [order, block] = root.nodes
      if (order === undefined || block === undefined) throw new Error('no nodes')
      order.remove()
      block.after(order)
    })

    expect(componentsOnlyViolations(moved)).not.toEqual([])
  })

  it.each([
    [
      'a second registration of the same property',
      RING_REGISTRATION,
      ['a top-level node is not an @layer components.nave block'],
    ],
    [
      'the registration of another property',
      `\n@property --x {\n  syntax: '*';\n  inherits: false;\n}\n`,
      ['a top-level node is not an @layer components.nave block'],
    ],
    [
      'the ring width set by a rule that does not read it',
      `@layer components.nave { .${PREFIX}title { ${RING_PROPERTY}: ${RING_WIDTH} } }`,
      [`custom property ${RING_PROPERTY}`],
    ],
    [
      'the ring width set where it is read, under a selector with another class',
      `@layer components.nave { .${THUMB}.x { ${THUMB_RULE} { ${RING_PROPERTY}: ${RING_WIDTH} } } }`,
      [`custom property ${RING_PROPERTY}`],
    ],
    [
      'the ring width set to another value where it is read',
      `@layer components.nave { .${THUMB} { ${THUMB_RULE} { ${RING_PROPERTY}: 1px } } }`,
      [`custom property ${RING_PROPERTY}`],
    ],
  ])('reds on %s (control)', (_name, plant, expected) => {
    expect(componentsOnlyViolations(`${readStylesheet()}${plant}`)).toEqual(expected)
  })

  it('reds on a custom property, a z-index, an isolation, a :root rule and a keyframes (controls)', () => {
    const css = `${readStylesheet()}\n@layer components.nave { :root { --nave-x: 1; z-index: 1; isolation: isolate } @keyframes k {} }`

    expect(componentsOnlyViolations(css)).toEqual(
      expect.arrayContaining([
        'custom property --nave-x',
        'property z-index in :root',
        'property isolation in :root',
        '@keyframes',
        'selector :root',
      ]),
    )
  })
})

const zIndexes = (css: string): string[] =>
  flatten(css)
    .filter((item) => item.property.toLowerCase() === 'z-index')
    .map((item) => `${item.owner} ${item.selectors.length} ${item.value}`)

const isolations = (css: string): string[] =>
  flatten(css)
    .filter((item) => item.property.toLowerCase() === 'isolation')
    .map((item) => item.owner)

/**
 * The oracle sheet (Appendix C, every draft signed) with a rule or a declaration planted, to give
 * the controls a state that holds the admitted tuple.
 */
const plantedFeedback = (edit: (root: Root) => void): string => mutate(edit, expectedSheet())

const placement = (root: Root): Rule => classRule(root, 'toast-placement')

const THUMB_Z_INDEX = `${THUMB} 2 -1`
const TOAST_Z_INDEX = `${PREFIX}toast-placement 1 var(--nave-layer-toast)`

/**
The rule of the bar behind a focused thumb, in a part that has one.
 */
const barOf = (root: Root, name: string): Rule => {
  const rule = classRule(root, name)
  const found = rule.nodes.find((node) => node.type === 'rule' && node.selector === BAR_RULE)
  if (found?.type !== 'rule') throw new Error(`no ${BAR_RULE} in ${name}`)
  return found
}

describe('AC-base-ui-feedback-navigation-17: exactly two z-index, each on its own criterion', () => {
  it("has, with placement signed, the z-index of toast-placement as a direct declaration of its rule and the one of the Slider's bar, and no isolation", () => {
    const css = readStylesheet()

    expect(zIndexes(css)).toEqual([THUMB_Z_INDEX, TOAST_Z_INDEX])
    expect(isolations(css)).toEqual([])
    expect(componentsOnlyViolations(css)).toEqual([])
  })

  it("has, with placement unsigned, the z-index of the Slider's bar alone, and no isolation at all", async () => {
    const css = await buildState(['toast-placement'])

    expect(zIndexes(css)).toEqual([THUMB_Z_INDEX])
    expect(isolations(css)).toEqual([])
    expect(componentsOnlyViolations(css)).toEqual([])
    expect(css).not.toContain('toast-placement')
  })

  it('admits the two in the expected sheet, and reports nothing there (positive control)', () => {
    const oracle = expectedSheet()

    expect(zIndexes(oracle)).toEqual([THUMB_Z_INDEX, TOAST_Z_INDEX])
    expect(componentsOnlyViolations(oracle)).toEqual([])
    expect(componentsOnlyViolations(expectedSheet([], [...DRAFTS_FEEDBACK]))).toEqual([])
    expect(zIndexes(expectedSheet([], ['toast-placement']))).toEqual([THUMB_Z_INDEX])
  })

  it.each([
    [
      "the bar's declaration directly in slider-thumb",
      (root: Root) => classRule(root, 'slider-thumb').append({ prop: 'z-index', value: '-1' }),
      [`property z-index in .${THUMB}`],
    ],
    [
      "z-index: 0 in the bar's rule",
      (root: Root) => barOf(root, 'slider-thumb').append({ prop: 'z-index', value: '0' }),
      [`property z-index in ${BAR_RULE}`],
    ],
    [
      "the bar's rule in switch-thumb",
      (root: Root) =>
        classRule(root, 'switch-thumb').append({
          selector: BAR_RULE,
          nodes: [{ prop: 'z-index', value: '-1' }],
        }),
      [`property z-index in ${BAR_RULE}`],
    ],
    [
      'the same declaration in toast-root',
      (root: Root) =>
        classRule(root, 'toast-root').append({ prop: 'z-index', value: 'var(--nave-layer-toast)' }),
      [`property z-index in .${PREFIX}toast-root`],
    ],
    [
      'z-index: 501 in toast-placement',
      (root: Root) => placement(root).append({ prop: 'z-index', value: '501' }),
      [`property z-index in .${PREFIX}toast-placement`],
    ],
    [
      'z-index: var(--nave-layer-modal) in toast-placement',
      (root: Root) => placement(root).append({ prop: 'z-index', value: 'var(--nave-layer-modal)' }),
      [`property z-index in .${PREFIX}toast-placement`],
    ],
    [
      'the admitted declaration nested in a child rule of toast-placement',
      (root: Root) =>
        placement(root).append({
          selector: '&[data-x]',
          nodes: [{ prop: 'z-index', value: 'var(--nave-layer-toast)' }],
        }),
      ['property z-index in &[data-x]'],
    ],
    [
      'a z-index in the toast-fade rule of the viewport',
      (root: Root) => classRule(root, 'toast-viewport').append({ prop: 'z-index', value: 'auto' }),
      [`property z-index in .${PREFIX}toast-viewport`],
    ],
    [
      'an upper-case Z-Index in toast-root (a property name is case-insensitive)',
      (root: Root) =>
        classRule(root, 'toast-root').append({ prop: 'Z-Index', value: 'var(--nave-layer-toast)' }),
      [`property Z-Index in .${PREFIX}toast-root`],
    ],
    [
      'an upper-case ISOLATION in toast-placement',
      (root: Root) => placement(root).append({ prop: 'ISOLATION', value: 'isolate' }),
      [`property ISOLATION in .${PREFIX}toast-placement`],
    ],
    [
      'an isolation in toast-placement',
      (root: Root) => placement(root).append({ prop: 'isolation', value: 'isolate' }),
      [`property isolation in .${PREFIX}toast-placement`],
    ],
  ] as const)('reds on %s, and on nothing else (control)', (_name, edit, expected) => {
    const css = plantedFeedback(edit)

    expect(css).not.toBe(expectedSheet())
    expect(componentsOnlyViolations(css)).toEqual(expected)
  })

  it('reds on the existing :root { z-index: 1 } plant, which is not the admitted tuple (control)', () => {
    const css = `${expectedSheet()}\n@layer components.nave { :root { z-index: 1 } }`

    expect(componentsOnlyViolations(css)).toEqual(
      expect.arrayContaining(['property z-index in :root', 'selector :root']),
    )
  })

  it('reds on the admitted declaration planted in a stylesheet that has a media query around it (control)', () => {
    const css = plantedFeedback((root) => {
      placement(root).append({
        name: 'media',
        params: '(min-width: 1px)',
        nodes: [{ prop: 'z-index', value: 'var(--nave-layer-toast)' }],
      })
    })

    expect(componentsOnlyViolations(css)).toEqual(['property z-index in a rule-less place'])
    expect(zIndexes(css)).toHaveLength(3)
  })

  it.each(allStatesFeedback().map((unsigned) => [stateKeyFeedback(unsigned), unsigned] as const))(
    'holds the z-index of toast-placement in the state with %s unsigned exactly when placement is signed (the positive control for the unsigned reading)',
    (_key, unsigned) => {
      const found = zIndexes(expectedSheet([], unsigned))

      expect(found).toEqual(
        unsigned.includes('toast-placement') ? [THUMB_Z_INDEX] : [THUMB_Z_INDEX, TOAST_Z_INDEX],
      )
    },
  )
})

interface Nested {
  readonly at: AtRule
  readonly owner: string
}

/**
 * Every at-rule that is not a top-level node or the layer block, with the class rule it sits in.
 */
const nestedAtRules = (root: Root): Nested[] => {
  const found: Nested[] = []
  root.walkAtRules((at) => {
    const parent = at.parent
    if (parent?.type === 'root') return
    found.push({ at, owner: parent?.type === 'rule' ? parent.selector : '' })
  })
  return found
}

const MOTION_GUARD_SELECTOR = '&, &[data-instant]'

/**
 * The classes that carry the guard, each with the selector of the one rule inside it: the first
 * release's four transitioning classes, the five motion classes of the overlay completion, and the
 * Navigation Menu icon with the two fades of the feedback and navigation spec (`toast fade` and `panel fade`),
 * each of whose guard names `&` only. Twelve with every draft signed.
 */
const GUARDED: ReadonlyMap<string, string> = new Map([
  [`.${PREFIX}accordion-panel`, '&'],
  [`.${PREFIX}backdrop`, MOTION_GUARD_SELECTOR],
  [`.${PREFIX}collapsible-panel`, '&'],
  [`.${PREFIX}disclosure-icon`, '& > svg:last-child'],
  [`.${PREFIX}navigation-menu-fade`, '&'],
  [`.${PREFIX}navigation-menu-icon`, '&'],
  [`.${PREFIX}popup-fade`, MOTION_GUARD_SELECTOR],
  [`.${PREFIX}popup-motion`, MOTION_GUARD_SELECTOR],
  [`.${PREFIX}switch-thumb`, '&'],
  [`.${PREFIX}tab-indicator-motion`, MOTION_GUARD_SELECTOR],
  [`.${PREFIX}toast-fade`, '&'],
  [`.${PREFIX}tooltip-motion`, MOTION_GUARD_SELECTOR],
])

/**
 * The guarded classes of a state: the two fades go with their drafts.
 */
const guardedIn = (unsigned: readonly string[]): ReadonlyMap<string, string> =>
  new Map(
    [...GUARDED].filter(
      ([owner]) =>
        !unsigned
          .flatMap((draft) => DRAFT_CLASSES_FEEDBACK[draft as DraftFeedback] ?? [])
          .includes(owner.slice(1)),
    ),
  )

const strayAtRules = (nested: Nested[], guarded: ReadonlyMap<string, string> = GUARDED): string[] =>
  nested.flatMap(({ at, owner }) => {
    if (at.name !== 'media' || at.params !== GUARD_QUERY) {
      return [`nested at-rule @${at.name} ${at.params} in ${owner}`]
    }
    return guarded.has(owner) ? [] : [`a guard in ${owner}`]
  })

const isLoneDeclaration = (rule: Rule): boolean => {
  const [declaration, ...others] = rule.nodes
  return (
    others.length === 0 &&
    declaration?.type === 'decl' &&
    declaration.prop === 'transition-duration' &&
    declaration.value === GUARD_VALUE
  )
}

const isGuardShape = (guard: AtRule, selector: string): boolean => {
  const [rule, ...others] = guard.nodes ?? []
  return (
    others.length === 0 &&
    rule?.type === 'rule' &&
    rule.selector === selector &&
    isLoneDeclaration(rule)
  )
}

const guardShapes = (nested: Nested[], guarded: ReadonlyMap<string, string> = GUARDED): string[] =>
  guarded
    .entries()
    .flatMap(([owner, selector]) => {
      const guards = nested.filter((item) => item.owner === owner && item.at.params === GUARD_QUERY)
      const [guard] = guards
      if (guard === undefined || guards.length !== 1)
        return [`${owner} has ${guards.length} guards`]
      return isGuardShape(guard.at, selector)
        ? []
        : [`${owner}'s guard is not one rule holding one transition-duration: ${GUARD_VALUE}`]
    })
    .toArray()

/**
 * Every transition-duration outside a guard needs each of its selectors in the selector list of its
 * own class's guard.
 */
const unguardedDurations = (root: Root): string[] => {
  const twins = new Map<string, Set<string>>()
  for (const { at, owner } of nestedAtRules(root)) {
    const selectors = twins.get(owner) ?? new Set<string>()
    at.walkRules((rule) => {
      for (const selector of splitSelectorList(rule.selector)) selectors.add(selector)
    })
    twins.set(owner, selectors)
  }
  return flatten(root.toString())
    .filter((item) => item.property === 'transition-duration' && item.atRules.length === 1)
    .flatMap((item) =>
      splitSelectorList(item.selectors[1] ?? '&').map((relative) => ({
        own: `.${item.owner}`,
        relative,
      })),
    )
    .filter(({ own, relative }) => !twins.get(own)?.has(relative))
    .map(({ own, relative }) => `${own} ${relative} has no guard twin`)
}

/**
 * What AC-18's second scenario asserts, as the list of what is wrong.
 */
const guardViolations = (css: string, guarded: ReadonlyMap<string, string> = GUARDED): string[] => {
  const root = postcss.parse(css)
  const nested = nestedAtRules(root)
  return [
    ...strayAtRules(nested, guarded),
    ...guardShapes(nested, guarded),
    ...unguardedDurations(root),
  ]
}

describe('AC-base-ui-feedback-navigation-36, AC-base-ui-overlay-completion-20 and AC-base-ui-bridge-18: the only nested at-rule is the reduced-motion guard, in its duration form', () => {
  it('is exactly one guard in each of the twelve guarded classes, and every duration has its twin', () => {
    expect(guardViolations(readStylesheet())).toEqual([])
  })

  it('has twelve nested at-rules: the four of the first release, the five motion classes, the Navigation Menu icon and the two fades', () => {
    const nested = nestedAtRules(postcss.parse(readStylesheet()))

    expect(nested.map((item) => item.owner).toSorted(compareText)).toEqual(
      GUARDED.keys().toArray().toSorted(compareText),
    )
  })

  it('writes each motion class guard as one rule, `&, &[data-instant]`, holding the one declaration', () => {
    const nested = nestedAtRules(postcss.parse(readStylesheet()))
    const motion = nested.filter(
      (item) => item.owner !== '' && GUARDED.get(item.owner) === MOTION_GUARD_SELECTOR,
    )

    expect(motion).toHaveLength(5)
    expect(
      motion.map((item) =>
        item.at.nodes?.map((node) => (node.type === 'rule' ? node.selector : '')),
      ),
    ).toEqual(motion.map(() => [MOTION_GUARD_SELECTOR]))
  })

  it.each(allStatesFeedback().map((unsigned) => [stateKeyFeedback(unsigned), unsigned] as const))(
    'has a guard in each class the state with %s unsigned ships: twelve, eleven with one of toast fade and panel fade unsigned, ten with both',
    async (_key, unsigned) => {
      const css = await buildState(unsigned)
      const nested = nestedAtRules(postcss.parse(css))
      const count =
        10 +
        (unsigned.includes('toast-fade') ? 0 : 1) +
        (unsigned.includes('navigation-menu-fade') ? 0 : 1)

      expect(nested).toHaveLength(count)
      expect(guardViolations(css, guardedIn(unsigned))).toEqual([])
    },
  )

  it('counts twelve, eleven and ten guards in the expected sheets of the states the criterion names (the positive control for the counts above)', () => {
    const counts = [
      [],
      ['toast-fade'],
      ['navigation-menu-fade'],
      ['toast-fade', 'navigation-menu-fade'],
    ].map(
      (unsigned) =>
        nestedAtRules(postcss.parse(expectedSheet([], unsigned as DraftFeedback[]))).length,
    )

    expect(counts).toEqual([12, 11, 11, 10])
  })

  it('writes the guard of toast-fade, navigation-menu-fade and navigation-menu-icon as one rule, `&`, holding the one declaration', () => {
    const nested = nestedAtRules(postcss.parse(readStylesheet()))
    const mine = nested.filter(({ owner }) =>
      [
        `.${PREFIX}navigation-menu-fade`,
        `.${PREFIX}navigation-menu-icon`,
        `.${PREFIX}toast-fade`,
      ].includes(owner),
    )

    expect(mine).toHaveLength(3)
    expect(
      mine.map((item) => item.at.nodes?.map((node) => (node.type === 'rule' ? node.selector : ''))),
    ).toEqual(mine.map(() => ['&']))
    const guarded = new Map(mine.map((item) => [item.owner, '&']))

    expect(guardShapes(mine, guarded)).toEqual([])
  })

  it('sets a duration outside the guard only at `&` in the three classes, and the exit key of navigation-menu-fade sets transition-property: none and no duration', () => {
    const found = flatten(readStylesheet()).filter((item) =>
      [
        `${PREFIX}navigation-menu-fade`,
        `${PREFIX}navigation-menu-icon`,
        `${PREFIX}toast-fade`,
      ].includes(item.owner),
    )
    const setters = found.filter(
      (item) => item.property === 'transition-duration' && item.atRules.length === 1,
    )
    const exit = found.filter(
      (item) =>
        item.owner === `${PREFIX}navigation-menu-fade` &&
        item.selectors[1] === '&[data-ending-style]',
    )

    expect(new Set(setters.map((item) => item.owner))).toEqual(
      new Set([
        `${PREFIX}navigation-menu-fade`,
        `${PREFIX}navigation-menu-icon`,
        `${PREFIX}toast-fade`,
      ]),
    )
    expect(setters.filter((item) => item.selectors.length !== 1)).toEqual([])
    expect(exit.map((item) => `${item.property}: ${item.value}`)).toEqual([
      'transition-property: none',
    ])
  })

  it('reds on the guard deleted from navigation-menu-icon (control)', () => {
    const css = mutate((root) => {
      classRule(root, 'navigation-menu-icon').walkAtRules('media', (at) => {
        at.remove()
      })
    }, expectedSheet())

    expect(guardViolations(expectedSheet())).toEqual([])
    expect(guardViolations(css)).toEqual(
      expect.arrayContaining([expect.stringContaining('navigation-menu-icon')]),
    )
  })

  it('reds on a transition-duration planted under the exit key of toast-fade, a setter with no twin (control)', () => {
    const css = mutate((root) => {
      classRule(root, 'toast-fade').append({
        selector: '&[data-ending-style]',
        nodes: [{ prop: 'transition-duration', value: 'var(--nave-motion-duration-instant)' }],
      })
    }, expectedSheet())

    expect(guardViolations(css)).toEqual([
      `.${PREFIX}toast-fade &[data-ending-style] has no guard twin`,
    ])
  })

  it('reds on a transition-property: none planted inside the guard of toast-fade (control)', () => {
    const css = mutate((root) => {
      classRule(root, 'toast-fade').walkAtRules('media', (at) => {
        at.walkRules((rule) => {
          rule.append({ prop: 'transition-property', value: 'none' })
        })
      })
    }, expectedSheet())

    expect(guardViolations(css)).toEqual(
      expect.arrayContaining([expect.stringContaining('toast-fade')]),
    )
  })

  it('reds on the property form of a guard (control)', () => {
    const css = mutate((root) => {
      classRule(root, 'accordion-panel').walkAtRules('media', (at) => {
        at.walkDecls('transition-duration', (decl) => {
          decl.replaceWith({ prop: 'transition-property', value: 'none' })
        })
      })
    })

    expect(guardViolations(css)).not.toEqual([])
  })

  it('reds on a planted nested @media in the title class (control)', () => {
    const css = mutate((root) => {
      classRule(root, 'title').append({ name: 'media', params: '(min-width: 1px)' })
    })

    expect(guardViolations(css)).toEqual(
      expect.arrayContaining([expect.stringContaining('@media (min-width: 1px)')]),
    )
  })

  it('reds on a media query planted directly in the layer block (control)', () => {
    const css = `${readStylesheet()}\n@layer components.nave { @media (min-width: 1px) { .${PREFIX}title { color: red } } }`

    expect(guardViolations(css)).toEqual(
      expect.arrayContaining([expect.stringContaining('@media (min-width: 1px)')]),
    )
  })

  it('reds on a sub-layer planted in the layer block, which the layer contract does not allow (control)', () => {
    const css = `${readStylesheet()}\n@layer components.nave { @layer inner; }`

    expect(guardViolations(css)).toEqual(
      expect.arrayContaining([expect.stringContaining('@layer inner')]),
    )
  })

  it("reds when the icon's guard selector is changed to & (control)", () => {
    const css = mutate((root) => {
      classRule(root, 'disclosure-icon').walkAtRules('media', (at) => {
        at.walkRules((rule) => {
          rule.selector = '&'
        })
      })
    })

    expect(guardViolations(css)).not.toEqual([])
  })

  it('reds when the guard is deleted from the switch thumb (control)', () => {
    const css = mutate((root) => {
      classRule(root, 'switch-thumb').walkAtRules('media', (at) => {
        at.remove()
      })
    })

    expect(guardViolations(css)).toEqual(
      expect.arrayContaining([expect.stringContaining('switch-thumb')]),
    )
  })

  it('reds on a nested @media (min-width: 1px) planted in popup-fade (control)', () => {
    const css = `${readStylesheet()}\n@layer components.nave { .${PREFIX}popup-fade { @media (min-width: 1px) { color: red } } }`

    expect(guardViolations(css)).toEqual(
      expect.arrayContaining([expect.stringContaining('@media (min-width: 1px)')]),
    )
  })

  it('reds on a transition-property: none planted inside a guard (control)', () => {
    const css = mutate((root) => {
      classRule(root, 'switch-thumb').walkAtRules('media', (at) => {
        at.walkRules((rule) => {
          rule.append({ prop: 'transition-property', value: 'none' })
        })
      })
    })

    expect(guardViolations(css)).toEqual(
      expect.arrayContaining([expect.stringContaining('switch-thumb')]),
    )
  })

  it('reds when the &[data-instant] half is deleted from the popup-motion guard (control)', () => {
    const css = mutate((root) => {
      classRule(root, 'popup-motion').walkAtRules('media', (at) => {
        at.walkRules((rule) => {
          rule.selector = '&'
        })
      })
    })

    expect(guardViolations(css)).toEqual(
      expect.arrayContaining([
        expect.stringContaining('popup-motion'),
        `.${PREFIX}popup-motion &[data-instant] has no guard twin`,
      ]),
    )
  })

  it('reds when a duration planted on &[data-instant] has no twin in its guard (control)', () => {
    const css = `${readStylesheet()}\n@layer components.nave { .${PREFIX}switch-thumb { &[data-instant] { transition-duration: var(--nave-motion-duration-instant) } } }`

    expect(guardViolations(css)).toEqual(
      expect.arrayContaining([`.${PREFIX}switch-thumb &[data-instant] has no guard twin`]),
    )
  })
})

/**
 * The fourteen attribute names of the first release, admitted wherever a rule keys on them.
 */
const ATTRIBUTES = new Set([
  'aria-checked',
  'aria-disabled',
  'aria-expanded',
  'aria-invalid',
  'aria-orientation',
  'aria-pressed',
  'data-disabled',
  'data-ending-style',
  'data-nave-size',
  'data-nave-variant',
  'data-orientation',
  'data-placeholder',
  'data-side',
  'data-starting-style',
])

const MOTION_CLASSES = [
  'backdrop',
  'popup-motion',
  'popup-fade',
  'tooltip-motion',
  'tab-indicator-motion',
]

/**
 * What a rule needs to know about where a selector sits to judge the attributes the overlay
 * completion adds: whose rule it is, the selector as resolved, and whether it is inside the guard.
 */
interface Place {
  readonly owner: string
  readonly selector: string
  readonly isInGuard: boolean
}

const isCurrentPage = (owner: string, node: Attribute): boolean =>
  owner === `${PREFIX}current-link` && node.operator === '=' && node.value === 'page'

const isInstantAdmitted = ({ owner, isInGuard }: Place): boolean =>
  [`${PREFIX}popup-motion`, `${PREFIX}tooltip-motion`].includes(owner) ||
  (isInGuard && MOTION_CLASSES.some((name) => owner === `${PREFIX}${name}`))

/**
The three classes that draw a mark in an empty indicator, each with the state of the item it is for.
 */
const DRAWN_MARKS: ReadonlyMap<string, string> = new Map([
  [`${PREFIX}checkbox-item-indicator`, 'data-checked'],
  [`${PREFIX}radio-item-indicator`, 'data-checked'],
  [`${PREFIX}selected-item-indicator`, 'data-selected'],
])

/**
The one key of each of those classes, whole: the indicator of an item in that state that holds nothing.
 */
const isDrawnKey = ({ owner, selector }: Place): boolean =>
  DRAWN_MARKS.has(owner) && selector === `.${owner}[${DRAWN_MARKS.get(owner) ?? ''}]:empty::before`

/**
The keys of the classes that draw an arrow or a cross in a part that holds nothing, each whole.
 */
const EMPTY_PART_KEYS: ReadonlyMap<string, readonly string[]> = new Map([
  [`${PREFIX}arrow-mark`, [':empty::before']],
  [`${PREFIX}cross-mark`, [':empty', ':empty::before', ':empty::after']],
  [`${PREFIX}field-arrow-mark`, [':empty::before']],
  [`${PREFIX}field-cross-mark`, [':empty::before', ':empty::after']],
  [`${PREFIX}scroll-arrow`, [':empty', ':empty::before', '[data-direction="up"]:empty::before']],
])

const isEmptyPartKey = ({ owner, selector }: Place): boolean =>
  EMPTY_PART_KEYS.get(owner)?.some((key) => selector === `.${owner}${key}`) ?? false

/**
The part of a field that comes before its input, which may sit inside another part of the field. The
input is an `input` that has the `combobox` role: Base UI's hidden input has no role, and its
triggers have the role without being inputs.
 */
const BEFORE_INPUT = ':has(~ input[role="combobox"], ~ * input[role="combobox"])'

/**
The same place read by the role alone, which a trigger or an app's button later in the field has too.
 */
const BEFORE_ANY_COMBOBOX = ':has(~ [role="combobox"], ~ * [role="combobox"])'

const FIELD_ARROW = `.${PREFIX}field-arrow-mark`
const FIELD_CROSS = `.${PREFIX}field-cross-mark`

/**
 * The keys that place the mark of a field by where its part is, each whole and resolved. A Base UI
 * part of a field takes no attribute that tells these places apart, so the field's `group` role, the
 * trigger's `aria-haspopup` and the input's `combobox` role do. None of their parts is in the
 * vocabulary.
 */
const LAYOUT_KEYS: ReadonlyMap<string, readonly string[]> = new Map([
  [
    `${PREFIX}field-arrow-mark`,
    [
      `[role="group"] > ${FIELD_ARROW}:empty::before`,
      `[aria-haspopup="dialog"] > ${FIELD_ARROW}:empty::before`,
      `[role="group"] > ${BEFORE_INPUT} > ${FIELD_ARROW}:empty::before`,
    ],
  ],
  [
    `${PREFIX}field-cross-mark`,
    [
      `[role="group"] > ${FIELD_CROSS}${BEFORE_INPUT}:empty::before`,
      `[role="group"] > ${FIELD_CROSS}${BEFORE_INPUT}:empty::after`,
    ],
  ],
])

/**
A layout key is admitted whole, in its own class's rule, directly in the components layer.
 */
const isLayoutKey = ({ atRules, owner }: FlatRule, selector: string): boolean =>
  (LAYOUT_KEYS.get(owner)?.includes(selector) ?? false) &&
  atRules.length === 1 &&
  atRules[0] === '@layer components.nave'

const isMarkStateRead = (place: Place, node: Attribute, inside: readonly string[]): boolean =>
  isUnmarkedRead(place, node, inside) || isDrawnKey(place)

/**
The two classes that are a mark themselves, a Checkbox's and a Radio's.
 */
const CHOICE_MARKS = ['checkbox-indicator', 'radio-indicator']

/**
The one key of those two classes that reads `data-unchecked`, whole: a kept mark that has left.
 */
const isGoneKey = ({ owner, selector }: Place): boolean =>
  CHOICE_MARKS.some((name) => owner === `${PREFIX}${name}`) &&
  selector === `.${owner}[data-unchecked]:not([data-ending-style])`

// Read only to say that the state is absent: a kept mark of an item that has no state is hidden.
const isUnmarkedRead = ({ owner }: Place, _node: Attribute, inside: readonly string[]): boolean =>
  owner === `${PREFIX}item-indicator` && inside.includes(':not')

/**
 * One of the fourteen that the indicator reads only as absent, beside the two mark states.
 */
const isShownRead = (owner: string, name: string, inside: readonly string[]): boolean =>
  owner === `${PREFIX}item-indicator` && name === 'data-ending-style' && !inside.includes(':not')

/**
 * The attributes beyond the fourteen, each with where it may appear.
 */
const SCOPED_ATTRIBUTES: ReadonlyMap<
  string,
  (place: Place, node: Attribute, inside: readonly string[]) => boolean
> = new Map([
  // The six names the feedback and navigation spec adds, each where AC-37 admits it.
  ['aria-current', ({ owner }, node) => isCurrentPage(owner, node)],
  [
    'aria-haspopup',
    ({ owner, selector }, node, inside) =>
      (owner === `${PREFIX}combobox-trigger` && node.operator === '=' && node.value === 'dialog') ||
      (owner === `${PREFIX}button` &&
        selector === OPEN_GHOST_KEY &&
        inside.includes(':is') &&
        node.operator === '=' &&
        POPUP_VALUES.includes(node.value ?? '')),
  ],
  ['data-checked', isMarkStateRead],
  ['data-direction', isEmptyPartKey],
  [
    'data-empty',
    ({ owner, selector }) =>
      owner === `${PREFIX}list-empty` && selector === `[data-empty] > .${owner}`,
  ],
  ['data-has-overflow-x', ({ owner }) => owner === `${PREFIX}scroll-area-viewport`],
  ['data-has-overflow-y', ({ owner }) => owner === `${PREFIX}scroll-area-viewport`],
  [
    'data-highlighted',
    ({ owner }) => [`${PREFIX}active-option`, `${PREFIX}item-highlight`].includes(owner),
  ],
  ['data-indeterminate', ({ owner }) => owner === `${PREFIX}value-bar-indicator`],
  ['data-instant', (place) => isInstantAdmitted(place)],
  ['data-invalid', ({ owner }) => owner === `${PREFIX}input-group`],
  ['data-limited', ({ owner }) => owner === `${PREFIX}toast-limit`],
  ['data-selected', isMarkStateRead],
  [
    'data-swipe-direction',
    ({ owner }, _node, inside) => owner === `${PREFIX}toast-fade` && inside.includes(':not'),
  ],
  ['data-unchecked', (place) => isGoneKey(place)],
])

/**
 * The six attribute names this spec adds to the stylesheet's attribute vocabulary (AC-20).
 */
const ADDED_ATTRIBUTES = [
  'aria-current',
  'data-has-overflow-x',
  'data-has-overflow-y',
  'data-indeterminate',
  'data-limited',
  'data-swipe-direction',
]
const PSEUDO_CLASSES = new Set([
  ':active',
  ':dir',
  ':disabled',
  ':first-child',
  ':has',
  ':hover',
  ':last-child',
  ':not',
])

/**
 * The `aria-haspopup` values R9's open-ghost key names, "menu, popover or dialog" in ARIA's terms.
 */
const POPUP_VALUES: readonly string[] = ['menu', 'true', 'dialog']
const POPUP_ARGUMENTS: readonly string[] = POPUP_VALUES.map((value) => `[aria-haspopup="${value}"]`)
const PSEUDO_ELEMENTS = new Set(['::after', '::before', '::placeholder'])

const isRingPseudo = (owner: string, inside: readonly string[]): boolean =>
  focusRingClasses.includes(owner) && inside.length === 0

const isThumbPseudo = (owner: string, inside: readonly string[]): boolean =>
  owner === THUMB && inside.includes(':has')

const isPseudoOutside = (value: string, inside: readonly string[], place: Place): boolean => {
  const { owner } = place
  if (value.startsWith('::')) return !PSEUDO_ELEMENTS.has(value)
  if (PSEUDO_CLASSES.has(value)) return false
  if (value === ':empty') return !(isDrawnKey(place) || isEmptyPartKey(place))
  if (value === ':is') return !(owner === `${PREFIX}button` && inside.length === 0)
  const isFocus = value === ':focus-visible'
  return !(isFocus && (isRingPseudo(owner, inside) || isThumbPseudo(owner, inside)))
}

const isTypeAdmitted = (value: string, inside: readonly string[], owner: string): boolean =>
  (inside.includes(':dir') && ['ltr', 'rtl'].includes(value)) ||
  (value === 'svg' && owner === `${PREFIX}disclosure-icon`)

/**
 * Whether one node of a resolved selector is outside the vocabulary, as the text to report.
 */
const isNodeOutside = ({ node, inside }: SelectorNode, place: Place): boolean => {
  switch (node.type) {
    case 'attribute': {
      const scoped = SCOPED_ATTRIBUTES.get(node.attribute)
      if (scoped !== undefined) return !scoped(place, node, inside)
      return !ATTRIBUTES.has(node.attribute) || isShownRead(place.owner, node.attribute, inside)
    }
    case 'class': {
      return node.value !== place.owner
    }
    case 'combinator': {
      return node.value !== '>'
    }
    case 'pseudo': {
      return isPseudoOutside(node.value, inside, place)
    }
    case 'tag': {
      return !isTypeAdmitted(node.value, inside, place.owner)
    }
    default: {
      return ['id', 'nesting', 'string', 'universal'].includes(node.type)
    }
  }
}

/**
 * Every argument of every `:has()` begins with `>`, except `:has(:focus-visible)` on the Slider
 * thumb. A list of arguments is judged one argument at a time.
 */
const unadmittedHasArguments = (selector: string, owner: string): string[] => {
  const found: string[] = []
  selectorParser((root) => {
    root.walkPseudos((pseudo) => {
      if (pseudo.value !== ':has') return
      for (const argument of pseudo.nodes) {
        const text = String(argument).trim()
        const isBounded = argument.first?.type === 'combinator' && argument.first.value === '>'
        const isThumbFocus = text === ':focus-visible' && owner === THUMB
        if (!isBounded && !isThumbFocus) found.push(`:has(${text}) in ${selector}`)
      }
    })
  }).processSync(selector)
  return found
}

const OPEN_GHOST_KEY = `.${PREFIX}button[data-nave-variant="ghost"][aria-expanded="true"]:is(${POPUP_ARGUMENTS.join(', ')}):not(:disabled, [aria-disabled="true"])`

/**
 * `:is()` is admitted only in the button's open-ghost key, with exactly the three popup arguments.
 * That it appears there once is held by the sheet-level row, not here.
 */
const unadmittedIsUses = (selector: string, owner: string): string[] => {
  const found: string[] = []
  selectorParser((root) => {
    root.walkPseudos((pseudo) => {
      if (pseudo.value !== ':is') return
      const texts = pseudo.nodes.map((argument) => String(argument).trim())
      const isAdmitted =
        owner === `${PREFIX}button` &&
        selector === OPEN_GHOST_KEY &&
        texts.length === POPUP_ARGUMENTS.length &&
        texts.every((text, index) => text === POPUP_ARGUMENTS[index])
      if (!isAdmitted) found.push(`:is(${texts.join(', ')}) in ${selector}`)
    })
  }).processSync(selector)
  return found
}

/**
 * `aria-expanded` on the button, outside the one open-ghost key, and with any value but `true`.
 */
const buttonExpandedViolations = (owner: string, selector: string): string[] =>
  selector !== OPEN_GHOST_KEY &&
  owner === `${PREFIX}button` &&
  attributeReads(selector).some((read) => read.name === 'aria-expanded')
    ? [`aria-expanded in ${selector}`]
    : []

/**
 * What no selector of a feedback class names (AC-37): `:has()`, and the attributes that are either
 * Base UI's deck and swipe state (`data-expanded`, `data-behind`, `data-swiping`, `data-type`),
 * another part's (`data-side`, `data-instant`, `data-active`, `data-popup-open`, `data-pressed`),
 * or a disabled state (`data-disabled`).
 */
const FORBIDDEN_IN_NEW = new Set([
  'data-active',
  'data-behind',
  'data-disabled',
  'data-expanded',
  'data-instant',
  'data-popup-open',
  'data-pressed',
  'data-side',
  'data-swiping',
  'data-type',
])

const newClassProblems = (owner: string, selector: string): string[] =>
  NEW_CLASSES_FEEDBACK.includes(owner)
    ? selectorNodes(selector)
        .filter(
          ({ node }) =>
            (node.type === 'attribute' && FORBIDDEN_IN_NEW.has(node.attribute)) ||
            (node.type === 'pseudo' && node.value === ':has'),
        )
        .map(({ node }) => `${node.toString().trim()} named in ${selector}`)
    : []

/**
 * `aria-expanded` in a feedback class is the parent key of the icon and nothing else.
 */
const iconExpandedViolations = (owner: string, selector: string): string[] =>
  NEW_CLASSES_FEEDBACK.includes(owner) &&
  owner !== `${PREFIX}navigation-menu-icon` &&
  attributeReads(selector).some((read) => read.name === 'aria-expanded')
    ? [`aria-expanded in ${selector}`]
    : []

/**
 * The one key of the field input, which squares its corners between two controls, as written in its
 * rule and as resolved.
 */
const BETWEEN_CONTROLS = ':is(button, [tabindex])'
const CORNER_KEY = `${BETWEEN_CONTROLS} ~ &:has(~ ${BETWEEN_CONTROLS})`
const RESOLVED_CORNER_KEY = CORNER_KEY.replaceAll('&', () => `.${PREFIX}number-field-input`)

/**
 * The corner key is admitted whole, in the field input's rule, directly in the components layer. None
 * of its parts is in the vocabulary.
 */
const isCornerKey = ({ atRules, owner }: FlatRule, selector: string): boolean =>
  owner === `${PREFIX}number-field-input` &&
  selector === RESOLVED_CORNER_KEY &&
  atRules.length === 1 &&
  atRules[0] === '@layer components.nave'

/**
 * The other selector outside the vocabulary: a menu's plain items keep the mark's room when a
 * checkbox or radio item is anywhere in the same popup. Those can sit in a group, so neither end is
 * a direct child, and no attribute of Base UI's tells the kinds of item apart. Their ARIA roles do.
 */
const MIXED_MENU_KEY = `.${PREFIX}menu-popup:has([role="menuitemcheckbox"], [role="menuitemradio"]) [role="menuitem"]::before`

/**
The keys that place the scroll arrows of a Select, each whole and on its own class: on the arrow,
in a popup with a `Select.List`, which is when Base UI gives the popup `role="presentation"` and the
list is its child; and on the popup, over its trigger at the height Base UI gives it, and for its
list while an arrow is over it. Base UI gives the list no attribute but its role.
 */
const SCROLL_ARROW_KEYS: ReadonlySet<string> = new Set([
  ...[
    '',
    '[data-direction="up"]',
    '[data-direction="down"]',
    ':not([data-visible], [data-ending-style])',
  ].map(
    (key) =>
      `[role="presentation"]:has(> [role="listbox"]:not([data-side])) > .${PREFIX}scroll-arrow${key}`,
  ),
  `.${PREFIX}select-popup[data-side="none"]:is([style^="height: 100%"], [style*=" height: 100%"])`,
  ...['up', 'down'].map(
    (direction) =>
      `.${PREFIX}select-popup:has(> [data-direction="${direction}"][data-visible]) > [role="listbox"]`,
  ),
])

const UP_SHOWS = ':has(> [data-direction="up"][data-visible])'
const DOWN_SHOWS = ':has(> [data-direction="down"][data-visible])'

/**
The keys that give the list of a Select its padding: in a popup with nothing in it but the list and
its arrows, whose own padding it takes, and over the trigger in every popup. Each is admitted whole
and on the popup's class only.
 */
const LIST_PADDING_KEYS = [
  `${LIST_ONLY}:has(> [role="listbox"])`,
  PADDED_LIST,
  PADDED_ITEM,
  `${LIST_ONLY}${UP_SHOWS} > [role="listbox"]`,
  `${LIST_ONLY}${DOWN_SHOWS} > [role="listbox"]`,
  `${LIST_ONLY}${UP_SHOWS}${DOWN_SHOWS} > [role="listbox"]`,
]

const SELECT_KEYS: ReadonlySet<string> = new Set([
  ...SCROLL_ARROW_KEYS,
  ...LIST_PADDING_KEYS.flatMap((key) =>
    splitSelectorList(key).map((branch) => `.${PREFIX}select-popup${branch.trim().slice(1)}`),
  ),
])

/**
 * What AC-27 asserts, as the list of what is wrong.
 */
const vocabularyViolations = (css: string): string[] =>
  flattenRules(css).flatMap((item) =>
    item.selectors.flatMap((selector) => {
      if (isCornerKey(item, selector) || isLayoutKey(item, selector)) return []
      // Admitted on its own only: a condition around it would change when the rows keep their room.
      const isConditional = item.atRules.some((rule) => /^@(?:media|supports) /.test(rule))
      const isWholeKey = selector === MIXED_MENU_KEY || SELECT_KEYS.has(selector)
      if (isWholeKey && !isConditional) return []
      const place: Place = {
        owner: item.owner,
        selector,
        isInGuard: item.atRules.some((rule) => rule.startsWith(`@media ${GUARD_QUERY}`)),
      }
      return [
        ...selectorNodes(selector)
          .filter((entry) => isNodeOutside(entry, place))
          .map((entry) => `${entry.node.toString().trim()} in ${selector}`),
        ...unadmittedHasArguments(selector, item.owner),
        ...unadmittedIsUses(selector, item.owner),
        ...buttonExpandedViolations(item.owner, selector),
        ...newClassProblems(item.owner, selector),
        ...iconExpandedViolations(item.owner, selector),
      ]
    }),
  )

/**
 * The classes with a rule keyed on an attribute, without the prefix.
 */
const ownersKeyedOn = (name: string): string[] =>
  flattenRules(readStylesheet())
    .filter((item) =>
      item.selectors.some((selector) =>
        attributeReads(selector).some((read) => read.name === name),
      ),
    )
    .map((item) => item.owner.replace(PREFIX, ''))

const plantedInLayer = (body: string): string =>
  `${readStylesheet()}\n@layer components.nave { ${body} }`

const PLANTED_KEYS = ['[role="menuitem"]', '[dir="rtl"]', '.other']

const plantedKey = (owner: string, key: string): string =>
  `${readStylesheet()}\n@layer components.nave { .${PREFIX}${owner} { ${key} { color: red } } }`

const plantedIsReports = (owner: string, key: string): string[] =>
  vocabularyViolations(plantedKey(owner, key)).filter((violation) => violation.startsWith(':is('))

describe('AC-base-ui-feedback-navigation-37, AC-base-ui-overlay-completion-27 and AC-base-ui-bridge-20: selectors use only the vocabulary, as the overlay completion and the feedback and navigation spec extend it', () => {
  it('uses only the rule own class, the declared attributes, the admitted pseudo-classes and elements, and the child combinator', () => {
    expect(vocabularyViolations(readStylesheet())).toEqual([])
  })

  it.each(PLANTED_KEYS)('reds on a planted %s key (control)', (key) => {
    const css = `${readStylesheet()}\n@layer components.nave { .${PREFIX}item${key} { color: red } }`

    expect(vocabularyViolations(css)).not.toEqual([])
  })

  it.each([
    ['item', ':has([role="menuitemcheckbox"], [role="menuitemradio"]) [role="menuitem"]::before'],
    ['menu-popup', ':has([role="menuitemcheckbox"]) [role="menuitem"]::before'],
    ['menu-popup', ' [role="menuitem"]'],
  ])(
    'admits the mixed menu key whole and on its own class only: reds on %s%s (control)',
    (name, key) => {
      const css = `${readStylesheet()}\n@layer components.nave { .${PREFIX}${name}${key} { color: red } }`

      expect(vocabularyViolations(css)).not.toEqual([])
    },
  )

  it.each([
    ['popover-popup', '&:has(> [data-direction="up"][data-visible]) > [role="listbox"]'],
    ['select-popup', '&:has(> [data-direction="up"]) > [role="listbox"]'],
    ['select-popup', '&:has([data-direction="up"][data-visible]) > [role="listbox"]'],
    ['select-popup', '&:has(> [data-direction="up"][data-visible]) [role="listbox"]'],
    ['select-popup', '& > [role="listbox"]'],
    ['scroll-arrow', '[role="presentation"] &'],
    ['scroll-arrow', '[role="listbox"] > &'],
    ['scroll-arrow', '&:not([data-visible])'],
    ['arrow-mark', '[role="presentation"] > &'],
  ])(
    'admits the keys that place a scroll arrow whole and on their own classes only: reds on %s with %s (control)',
    (name, key) => {
      expect(vocabularyViolations(plantedKey(name, key))).not.toEqual([])
    },
  )

  it.each([
    ['select-popup', '& > [role="listbox"]'],
    ['select-popup', '&[data-side="bottom"] > [role="listbox"]'],
    ['select-popup', '& [role="option"]'],
    ['select-popup', `${LIST_ONLY.replace(', [data-direction]', '')} > [role="listbox"]`],
    ...LIST_PADDING_KEYS.map((key) => ['popover-popup', key]),
  ])(
    "admits the keys that move a popup's padding onto its list whole and on their own class only: reds on %s with %s (control)",
    (name, key) => {
      expect(vocabularyViolations(plantedKey(name, key))).not.toEqual([])
    },
  )

  it.each(LIST_PADDING_KEYS)(
    'admits %s planted a second time, and reds on it inside @media and @supports (the positive control)',
    (key) => {
      const rule = `.${PREFIX}select-popup { ${key} { color: red } }`
      expect(vocabularyViolations(plantedInLayer(rule))).toEqual([])
      for (const condition of ['@media (min-width: 1px)', '@supports (display: grid)']) {
        expect(vocabularyViolations(plantedInLayer(`${condition} { ${rule} }`))).not.toEqual([])
      }
    },
  )

  it.each([
    ['selected-item-indicator', '[data-selected]'],
    ['selected-item-indicator', '[data-selected]:empty'],
    ['selected-item-indicator', '[data-selected]::before'],
    ['selected-item-indicator', '[data-checked]:empty::before'],
    ['checkbox-item-indicator', '[data-selected]:empty::before'],
    ['radio-item-indicator', '[data-selected]:empty::before'],
  ])(
    'admits each drawn mark for the state of its own items only: reds on %s%s (control)',
    (name, key) => {
      const css = `${readStylesheet()}\n@layer components.nave { .${PREFIX}${name}${key} { color: red } }`

      expect(vocabularyViolations(css)).not.toEqual([])
    },
  )

  it.each([
    ['arrow-mark', ':empty'],
    ['arrow-mark', ':empty::after'],
    ['arrow-mark', '[data-direction="up"]:empty::before'],
    ['field-arrow-mark', ':empty'],
    ['field-cross-mark', ':empty'],
    ['cross-mark', '[data-direction="up"]:empty::before'],
    ['scroll-arrow', '[data-direction="up"]'],
    ['scroll-arrow', '[data-direction="up"]::before'],
    ['scroll-arrow', '[data-direction="down"]:empty::before'],
    ['scroll-arrow', ':empty::after'],
    ['select-icon', ':empty::before'],
  ])(
    'AC-base-ui-bridge-60: admits the keys of an arrow and a cross whole and on their own classes only: reds on %s%s (control)',
    (name, key) => {
      const css = `${readStylesheet()}\n@layer components.nave { .${PREFIX}${name}${key} { color: red } }`

      expect(vocabularyViolations(css)).not.toEqual([])
    },
  )

  it.each([
    ['field-cross-mark', `[role="group"] > ${FIELD_ARROW}:empty::before`],
    ['arrow-mark', `[role="group"] > .${PREFIX}arrow-mark:empty::before`],
    ['field-arrow-mark', `[role="group"] ${FIELD_ARROW}:empty::before`],
    ['field-arrow-mark', `[role="toolbar"] > ${FIELD_ARROW}:empty::before`],
    ['field-arrow-mark', `[aria-haspopup="listbox"] > ${FIELD_ARROW}:empty::before`],
    [
      'field-arrow-mark',
      `[role="group"] > :has(~ [role="combobox"]) > ${FIELD_ARROW}:empty::before`,
    ],
    ['field-arrow-mark', `${BEFORE_INPUT} > ${FIELD_ARROW}:empty::before`],
    ['field-cross-mark', `[role="group"] > ${FIELD_CROSS}:has(~ input):empty::before`],
    ['field-cross-mark', `[role="group"] > ${FIELD_CROSS}${BEFORE_INPUT}`],
    ['field-arrow-mark', `[role="group"] > ${BEFORE_ANY_COMBOBOX} > ${FIELD_ARROW}:empty::before`],
    ['field-cross-mark', `[role="group"] > ${FIELD_CROSS}${BEFORE_ANY_COMBOBOX}:empty::before`],
    ['field-cross-mark', `[role="group"] > ${FIELD_CROSS}${BEFORE_ANY_COMBOBOX}:empty::after`],
  ])(
    'AC-base-ui-bridge-60: admits the layout keys of a field mark whole and on their own classes only: reds in %s on %s (control)',
    (name, selector) => {
      const css = `${readStylesheet()}\n@layer components.nave { .${PREFIX}${name} { ${selector.replace(`.${PREFIX}${name}`, '&')} { color: red } } }`

      expect(vocabularyViolations(css)).not.toEqual([])
    },
  )

  it('AC-base-ui-bridge-60: admits a layout key planted a second time, and reds on it inside @media (the positive control)', () => {
    const rule = `.${PREFIX}field-arrow-mark { [role="group"] > &:empty::before { color: red } }`
    expect(vocabularyViolations(plantedInLayer(rule))).toEqual([])
    expect(vocabularyViolations(plantedInLayer(`@media (min-width: 1px) { ${rule} }`))).not.toEqual(
      [],
    )
  })

  it.each(['@media (min-width: 40rem)', '@supports (display: grid)'])(
    'does not admit the mixed menu key inside %s (control)',
    (condition) => {
      const css = `${readStylesheet()}\n@layer components.nave { ${condition} { ${MIXED_MENU_KEY} { color: red } } }`

      expect(vocabularyViolations(css)).not.toEqual([])
    },
  )

  it.each([
    ['item', ':not([data-selected], [data-checked])'],
    ['item-indicator', '[data-selected]'],
    ['item-indicator', '[data-checked]'],
    ['item-indicator', '[data-ending-style]'],
  ])(
    'admits the two mark states only as absent, and reads the leaving one so, on the indicator: reds on %s%s (control)',
    (name, key) => {
      const css = `${readStylesheet()}\n@layer components.nave { .${PREFIX}${name}${key} { color: red } }`

      expect(vocabularyViolations(css)).not.toEqual([])
    },
  )

  it('keys on data-unchecked only in the marks of a Checkbox and a Radio', () => {
    expect(new Set(ownersKeyedOn('data-unchecked'))).toEqual(new Set(CHOICE_MARKS))
  })

  it.each([
    ['checkbox-indicator', '[data-unchecked]'],
    ['checkbox-indicator', ':not([data-unchecked])'],
    ['radio-indicator', '[data-unchecked][data-ending-style]'],
    ['checkbox', '[data-unchecked]:not([data-ending-style])'],
    ['item-indicator', '[data-unchecked]:not([data-ending-style])'],
  ])(
    'admits the key of a mark that has left whole, and on its own classes only: reds on %s%s (control)',
    (name, key) => {
      const css = `${readStylesheet()}\n@layer components.nave { .${PREFIX}${name}${key} { color: red } }`

      expect(vocabularyViolations(css)).not.toEqual([])
    },
  )

  it('reds on a descendant combinator, a type selector outside the disclosure icon and an unadmitted pseudo-class', () => {
    const css = `${readStylesheet()}\n@layer components.nave { .${PREFIX}item span:focus { color: red } }`

    expect(vocabularyViolations(css).join('\n')).toMatch(/span[\s\S]*:focus/)
  })

  it('reads :focus-visible as admitted only as focusRing on a Table T2 class and in the thumb :has()', () => {
    const css = `${readStylesheet()}\n@layer components.nave { .${PREFIX}title:focus-visible { color: red } }`

    expect(vocabularyViolations(css)).toEqual([`:focus-visible in .${PREFIX}title:focus-visible`])
  })

  it('reds on every :has() argument that is not bounded to a direct child, not only the first (control)', () => {
    const selector = `:has(> [aria-invalid="true"], [aria-invalid="true"])`
    const css = `${readStylesheet()}\n@layer components.nave { .${PREFIX}number-field-group { &${selector} { border-color: red } } }`

    expect(vocabularyViolations(css)).toEqual([
      `:has([aria-invalid="true"]) in .${PREFIX}number-field-group${selector}`,
    ])
  })

  it('reds on a type selector inside :dir() that is not a direction (control)', () => {
    const css = `${readStylesheet()}\n@layer components.nave { .${PREFIX}tab-indicator { &:dir(span) { left: 0 } } }`

    expect(vocabularyViolations(css)).toEqual([`span in .${PREFIX}tab-indicator:dir(span)`])
  })

  it('keys on data-highlighted, data-instant, data-empty, data-invalid and aria-haspopup only where the criterion admits them', () => {
    expect(new Set(ownersKeyedOn('data-highlighted'))).toEqual(
      new Set(['active-option', 'item-highlight']),
    )
    expect(new Set(ownersKeyedOn('data-instant'))).toEqual(
      new Set(['popup-motion', 'tooltip-motion', ...MOTION_CLASSES]),
    )
    expect(new Set(ownersKeyedOn('data-empty'))).toEqual(new Set(['list-empty']))
    expect(new Set(ownersKeyedOn('data-invalid'))).toEqual(new Set(['input-group']))
    expect(new Set(ownersKeyedOn('aria-haspopup'))).toEqual(
      new Set(['button', 'combobox-trigger', 'field-arrow-mark']),
    )
  })

  it('keys on data-checked and data-selected only in the classes that draw a mark, and as absent on the indicator', () => {
    expect(new Set(ownersKeyedOn('data-checked'))).toEqual(
      new Set(['checkbox-item-indicator', 'item-indicator', 'radio-item-indicator']),
    )
    expect(new Set(ownersKeyedOn('data-selected'))).toEqual(
      new Set(['item-indicator', 'selected-item-indicator']),
    )
  })

  it.each([
    ['[data-checked]'],
    [':empty'],
    ['[data-checked]:empty'],
    ['[data-checked]::before'],
    [':empty::before'],
    [':not([data-checked])'],
    ['[data-checked="false"]:empty::before'],
  ])(
    'admits the drawn mark key whole only: reds on %s of a class that draws one (control)',
    (key) => {
      const css = `${readStylesheet()}\n@layer components.nave { .${PREFIX}radio-item-indicator${key} { color: red } }`

      expect(vocabularyViolations(css)).not.toEqual([])
    },
  )

  it('keys data-instant outside the guard only in popup-motion and tooltip-motion', () => {
    const outside = flattenRules(readStylesheet())
      .filter((item) => item.atRules.every((rule) => !rule.startsWith('@media')))
      .filter((item) =>
        item.selectors.some((selector) =>
          attributeReads(selector).some((read) => read.name === 'data-instant'),
        ),
      )
      .map((item) => item.owner.replace(PREFIX, ''))

    expect(new Set(outside)).toEqual(new Set(['popup-motion', 'tooltip-motion']))
  })

  it('keys aria-expanded in the button only in the open ghost key, with the value true', () => {
    const keys = flattenRules(readStylesheet())
      .filter((item) => item.owner === `${PREFIX}button`)
      .flatMap((item) => item.selectors)
      .filter((selector) => attributeReads(selector).some((read) => read.name === 'aria-expanded'))

    expect(keys).toEqual([OPEN_GHOST_KEY])
  })

  it('keys aria-haspopup in the button only inside the open ghost key :is(), with the values menu, true and dialog, and uses :is() nowhere else', () => {
    const rules = flattenRules(readStylesheet())
    const reads = rules
      .filter((item) => item.owner === `${PREFIX}button`)
      .flatMap((item) => item.selectors)
      .flatMap((selector) =>
        attributeReads(selector)
          .filter((read) => read.name === 'aria-haspopup')
          .map((read) => `${selector} | ${read.inside.join(' ')} | ${read.operator}${read.value}`),
      )
    const usesOfIs = rules.flatMap((item) =>
      item.selectors
        .filter((selector) => selectorNodes(selector).some(({ node }) => node.value === ':is'))
        .map((selector) => `${item.owner} ${selector}`),
    )

    expect(reads).toEqual(POPUP_VALUES.map((value) => `${OPEN_GHOST_KEY} | :is | =${value}`))
    expect(usesOfIs).toEqual([
      `${PREFIX}button ${OPEN_GHOST_KEY}`,
      `${PREFIX}number-field-input ${RESOLVED_CORNER_KEY}`,
      `${PREFIX}select-popup .${PREFIX}select-popup[data-side="none"]:is([style^="height: 100%"], [style*=" height: 100%"])`,
    ])
  })

  it('reads tabindex and the button type only in the field input corner key, and a sibling combinator only there and in the layout keys of a field mark', () => {
    const readers = flattenRules(readStylesheet()).filter((item) =>
      item.selectors.some((selector) =>
        selectorNodes(selector).some(
          ({ node }) =>
            (node.type === 'attribute' && node.attribute === 'tabindex') ||
            (node.type === 'combinator' && node.value === '~') ||
            (node.type === 'tag' && node.value === 'button'),
        ),
      ),
    )

    const layoutReaders = readers.filter((item) =>
      item.selectors.every((selector) => isLayoutKey(item, selector)),
    )
    const others = readers.filter((item) => !layoutReaders.includes(item))

    expect(others.map((item) => item.selectors)).toEqual([[RESOLVED_CORNER_KEY]])
    expect(layoutReaders.flatMap((item) => item.selectors)).toEqual(
      LAYOUT_KEYS.values()
        .toArray()
        .flat()
        .filter((selector) => selector.includes('~')),
    )
    expect(others.filter((item) => !isCornerKey(item, RESOLVED_CORNER_KEY))).toEqual([])
  })

  it.each([
    ['the whole key on another class', 'input', CORNER_KEY],
    ['the key with button alone', 'number-field-input', 'button ~ &:has(~ button)'],
    ['the half before the input', 'number-field-input', `${BETWEEN_CONTROLS} ~ &`],
    ['the half after the input', 'number-field-input', `&:has(~ ${BETWEEN_CONTROLS})`],
    [
      'the whole key inside @media',
      'number-field-input',
      `@media (min-width: 1px) { ${CORNER_KEY}`,
    ],
    [
      'the whole key inside @supports',
      'number-field-input',
      `@supports (display: grid) { ${CORNER_KEY}`,
    ],
  ])('reds on %s (control)', (_name, owner, key) => {
    const close = key.startsWith('@') ? ' }' : ''
    const css = `${readStylesheet()}\n@layer components.nave { .${PREFIX}${owner} { ${key} { border-radius: 0 }${close} } }`

    expect(vocabularyViolations(css)).not.toEqual([])
  })

  it.each(['@media (min-width: 1px)', '@supports (display: grid)', '@layer overrides'])(
    'reds on the whole key in %s alone, outside the components layer (control)',
    (atRule) => {
      const css = `${readStylesheet()}\n${atRule} { .${PREFIX}number-field-input { ${CORNER_KEY} { border-radius: 0 } } }`

      expect(vocabularyViolations(css)).not.toEqual([])
    },
  )

  it('admits the whole key planted a second time in the field input (the positive control for the rows above)', () => {
    expect(vocabularyViolations(plantedKey('number-field-input', CORNER_KEY))).toEqual([])
  })

  it('reds on a planted listbox, a reordered or a narrower :is() on the button open ghost key, and on a planted :is([data-highlighted]) key on item-highlight (control)', () => {
    const ghost = '&[data-nave-variant="ghost"][aria-expanded="true"]'

    expect(plantedIsReports('button', `${ghost}:is([aria-haspopup="listbox"])`)).not.toEqual([])
    expect(
      plantedIsReports('button', `${ghost}:is([aria-haspopup="menu"], [aria-haspopup="dialog"])`),
    ).not.toEqual([])
    expect(
      plantedIsReports(
        'button',
        `${ghost}:is([aria-haspopup="dialog"], [aria-haspopup="true"], [aria-haspopup="menu"])`,
      ),
    ).not.toEqual([])
    expect(plantedIsReports('item-highlight', '&:is([data-highlighted])')).not.toEqual([])
  })

  it('reds on the three popup arguments in a :is() anywhere but the open ghost key (control)', () => {
    const three = `:is(${POPUP_ARGUMENTS.join(', ')})`
    const hover = '&[data-nave-variant="ghost"]:hover'

    expect(plantedIsReports('button', `${hover}${three}`)).not.toEqual([])
    expect(
      plantedIsReports('button', `&[data-nave-variant="ghost"][aria-expanded="true"]${three}`),
    ).not.toEqual([])
    expect(
      vocabularyViolations(plantedKey('button', `${hover}${three}`)).filter((violation) =>
        violation.startsWith('[aria-haspopup='),
      ),
    ).not.toEqual([])
  })

  it('names data-popup-open in no selector', () => {
    const named = flattenRules(readStylesheet()).filter((item) =>
      item.selectors.some((selector) => selector.includes('data-popup-open')),
    )

    expect(named).toEqual([])
  })

  it.each([
    ['item-highlight', '[data-popup-open]'],
    ['title', '[data-highlighted]'],
    ['item', '[data-highlighted]'],
    ['item-indicator', '[data-checked]'],
    ['item-indicator', ':empty'],
    ['item-indicator', '[data-checked]:empty::before'],
    ['item-indicator', '[data-selected]:empty::before'],
    ['popup-fade', '[data-instant]'],
    ['chip', '[data-invalid]'],
    ['combobox-trigger', '[aria-haspopup="menu"]'],
    ['input-group', '[aria-haspopup="dialog"]'],
    ['list-empty', '[data-empty]'],
    ['button', '[aria-expanded="false"]'],
    ['button', '[data-nave-variant="primary"][aria-expanded="true"]'],
  ])('reds on a planted %s%s key (control)', (name, key) => {
    const css = `${readStylesheet()}\n@layer components.nave { .${PREFIX}${name} { &${key} { color: red } } }`

    expect(vocabularyViolations(css)).not.toEqual([])
  })

  it('admits data-instant inside the guard of a motion class, and data-empty as an ancestor key (control)', () => {
    const css = `${readStylesheet()}\n@layer components.nave { .${PREFIX}backdrop { @media (prefers-reduced-motion: reduce) { &[data-instant] { color: red } } } .${PREFIX}list-empty { [data-empty] > & { color: red } } }`

    expect(vocabularyViolations(css)).toEqual([])
  })

  it('admits the fourteen attribute names, overlay five scoped ones, this spec six scoped ones, the three mark states and the direction of the scroll arrow: the spec gives the vocabulary exactly the six names', () => {
    const scoped = SCOPED_ATTRIBUTES.keys().toArray().toSorted(compareText)

    expect(ATTRIBUTES.size).toBe(14)
    expect(ADDED_ATTRIBUTES.toSorted(compareText)).toEqual([
      'aria-current',
      'data-has-overflow-x',
      'data-has-overflow-y',
      'data-indeterminate',
      'data-limited',
      'data-swipe-direction',
    ])
    expect(scoped.filter((name) => !ADDED_ATTRIBUTES.includes(name))).toEqual([
      'aria-haspopup',
      'data-checked',
      'data-direction',
      'data-empty',
      'data-highlighted',
      'data-instant',
      'data-invalid',
      'data-selected',
      'data-unchecked',
    ])
    expect(scoped).toHaveLength(15)
    expect(ADDED_ATTRIBUTES.filter((name) => ATTRIBUTES.has(name))).toEqual([])
  })

  it('keys data-limited only in toast-limit, aria-current only in current-link with the value page, data-indeterminate only in value-bar-indicator, and data-has-overflow-x and -y only in scroll-area-viewport', () => {
    const css = readStylesheet()
    const keyed = (name: string): string[] =>
      flattenRules(css)
        .filter((item) =>
          item.selectors.some((selector) =>
            attributeReads(selector).some((read) => read.name === name),
          ),
        )
        .map((item) => item.owner)

    expect(new Set(keyed('data-limited'))).toEqual(new Set([`${PREFIX}toast-limit`]))
    expect(new Set(keyed('aria-current'))).toEqual(new Set([`${PREFIX}current-link`]))
    expect(new Set(keyed('data-indeterminate'))).toEqual(new Set([`${PREFIX}value-bar-indicator`]))
    expect(new Set(keyed('data-has-overflow-x'))).toEqual(
      new Set([`${PREFIX}scroll-area-viewport`]),
    )
    expect(new Set(keyed('data-has-overflow-y'))).toEqual(
      new Set([`${PREFIX}scroll-area-viewport`]),
    )
    expect(
      flattenRules(css)
        .flatMap((item) => item.selectors)
        .flatMap((selector) => attributeReads(selector))
        .filter((read) => read.name === 'aria-current')
        .map((read) => `${read.operator}${read.value}`),
    ).toEqual(['=page'])
  })

  it('keys data-swipe-direction only inside :not() in toast-fade', () => {
    const reads = flattenRules(readStylesheet()).flatMap((item) =>
      item.selectors.flatMap((selector) =>
        attributeReads(selector)
          .filter((read) => read.name === 'data-swipe-direction')
          .map((read) => `${item.owner} ${read.inside.join(' ')}`),
      ),
    )

    expect(reads).toEqual([`${PREFIX}toast-fade :not`])
  })

  it('keys data-orientation in scroll-area-scrollbar and scroll-area-thumb, data-starting-style and data-ending-style in toast-fade and navigation-menu-fade, and aria-expanded in the feedback classes only as the parent key of the icon', () => {
    const owners = (name: string): Set<string> =>
      new Set(
        flattenRules(readStylesheet())
          .filter((item) =>
            item.selectors.some((selector) =>
              attributeReads(selector).some((read) => read.name === name),
            ),
          )
          .map((item) => item.owner)
          .filter((owner) => NEW_CLASSES_FEEDBACK.includes(owner)),
      )
    const expanded = flattenRules(readStylesheet())
      .filter((item) => NEW_CLASSES_FEEDBACK.includes(item.owner))
      .flatMap((item) => item.selectors)
      .filter((selector) => attributeReads(selector).some((read) => read.name === 'aria-expanded'))

    expect(owners('data-orientation')).toEqual(
      new Set([`${PREFIX}scroll-area-scrollbar`, `${PREFIX}scroll-area-thumb`]),
    )
    expect(owners('data-starting-style')).toEqual(
      new Set([`${PREFIX}navigation-menu-fade`, `${PREFIX}toast-fade`]),
    )
    expect(owners('data-ending-style')).toEqual(
      new Set([`${PREFIX}navigation-menu-fade`, `${PREFIX}toast-fade`]),
    )
    expect(expanded).toEqual([`[aria-expanded="true"] > .${PREFIX}navigation-menu-icon`])
  })

  it('names, in no feedback class, :has(), data-side, data-active, data-popup-open, data-pressed, data-disabled, data-instant, data-expanded, data-behind, data-swiping or data-type', () => {
    const problems = flattenRules(readStylesheet())
      .filter((item) => NEW_CLASSES_FEEDBACK.includes(item.owner))
      .flatMap((item) =>
        item.selectors.flatMap((selector) => newClassProblems(item.owner, selector)),
      )

    expect(NEW_CLASSES_FEEDBACK).toHaveLength(21)
    expect(
      flattenRules(readStylesheet()).filter((item) => NEW_CLASSES_FEEDBACK.includes(item.owner))
        .length,
    ).toBeGreaterThan(20)
    expect(problems).toEqual([])
  })

  it('has no violation in the expected sheet, which holds every class of the block (positive control for the three below)', () => {
    expect(vocabularyViolations(expectedSheet())).toEqual([])
  })

  it.each([
    [
      'a planted &:has(> [data-side]) in toast-placement',
      'toast-placement',
      '&:has(> [data-side])',
    ],
    [
      'a planted &[data-swipe-direction] outside :not() in toast-fade',
      'toast-fade',
      '&[data-swipe-direction]',
    ],
    ['a planted &[data-active] in current-link', 'current-link', '&[data-active]'],
    ['a planted &[data-limited] in toast-root', 'toast-root', '&[data-limited]'],
    [
      'a planted &[aria-current="false"] in current-link',
      'current-link',
      '&[aria-current="false"]',
    ],
    [
      'a planted &[data-popup-open] in navigation-menu-trigger',
      'navigation-menu-trigger',
      '&[data-popup-open]',
    ],
    [
      'a planted &[aria-expanded="true"] in navigation-menu-trigger',
      'navigation-menu-trigger',
      '&[aria-expanded="true"]',
    ],
  ])('reds on %s (control)', (_name, owner, key) => {
    const css = `${expectedSheet()}\n@layer components.nave { .${PREFIX}${owner} { ${key} { color: red } } }`

    expect(vocabularyViolations(css)).not.toEqual([])
    expect(vocabularyViolations(css).join('\n')).toContain(key.replaceAll('&', ''))
  })
})
