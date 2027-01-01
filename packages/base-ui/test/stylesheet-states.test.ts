import postcss from 'postcss'
import { describe, expect, it } from 'vitest'

import type { FlatDeclaration } from './support/stylesheet.ts'

import { expectedSheet, NEW_CLASSES_FEEDBACK } from './support/feedback-states.ts'
import { ringBlock } from './support/focus.ts'
import { readLength } from './support/length-px.ts'
import { CLIP_ROWS, LIST_ONLY, PADDED_ITEM, PADDED_LIST, ROOM } from './support/ring-forms.ts'
import { isForGeneratedBoxes } from './support/selector-list.ts'
import {
  requiresDisabled,
  requiresInvalidGroup,
  requiresInvalidState,
  selectorNodes,
} from './support/selector.ts'
import { flatten, flattenRules, readStylesheet } from './support/stylesheet.ts'
import { declaredTokens, workspaceTokensCss } from './support/tokens.ts'

const PREFIX = 'nave-base-ui-'
const tokenValues = declaredTokens(workspaceTokensCss())

const planted = (rule: string): string => `${readStylesheet()}\n@layer components.nave { ${rule} }`

const DISABLED_PAINT = new Map([
  ['border-color', 'var(--nave-color-border-disabled)'],
  ['color', 'var(--nave-color-content-disabled)'],
  ['cursor', 'not-allowed'],
])

const isTransparentFill = (item: FlatDeclaration): boolean =>
  item.property === 'background-color' &&
  item.value === 'transparent' &&
  [`${PREFIX}button`, `${PREFIX}toggle`].includes(item.owner)

const disabledPaintProblems = (item: FlatDeclaration): string[] => {
  if (item.selectors.every((selector) => !requiresDisabled(selector))) return []
  const where = `${item.owner} ${item.property}: ${item.value}`
  const problems: string[] = []
  if (!isTransparentFill(item) && DISABLED_PAINT.get(item.property) !== item.value) {
    problems.push(where)
  }
  if (['filter', 'opacity'].includes(item.property)) problems.push(`${where} is opacity or filter`)
  if ([`${PREFIX}label`, `${PREFIX}legend`].includes(item.owner)) {
    problems.push(`${where} is a disabled rule on a label`)
  }
  return problems
}

/**
 * Whether a declaration sits under an invalid key: `[aria-invalid="true"]`, or, on the input group
 * only, `[data-invalid]` with `:not([data-disabled])`.
 */
const isInvalidKey = (item: FlatDeclaration): boolean =>
  item.selectors.some(
    (selector) =>
      requiresInvalidState(selector) ||
      (item.owner === `${PREFIX}input-group` && requiresInvalidGroup(selector)),
  )

const orderProblems = (found: FlatDeclaration[]): string[] =>
  [...new Set(found.map((item) => item.owner))].flatMap((owner) => {
    const own = found.filter((item) => item.owner === owner)
    const lastInvalid = own.findLastIndex((item) => isInvalidKey(item))
    const firstDisabled = own.findIndex((item) =>
      item.selectors.some((selector) => requiresDisabled(selector)),
    )
    return lastInvalid !== -1 && firstDisabled !== -1 && lastInvalid > firstDisabled
      ? [`${owner} has its invalid rule after its disabled rule`]
      : []
  })

/**
 * What AC-30 asserts, as the list of what is wrong.
 */
const disabledViolations = (css: string): string[] => {
  const found = flatten(css)
  return [...found.flatMap((item) => disabledPaintProblems(item)), ...orderProblems(found)]
}

/**
 * The rules of the 21 new classes whose selector requires a disabled state, outside a `:not()`:
 * what AC-42's first scenario says there are none of, as `class selector` for each.
 */
const newDisabledRules = (css: string): string[] =>
  flattenRules(css)
    .filter((item) => NEW_CLASSES_FEEDBACK.includes(item.owner))
    .flatMap((item) => item.selectors)
    .filter((selector) => requiresDisabled(selector))

const TRIGGER = `${PREFIX}navigation-menu-trigger`

/**
 * Where the trigger's `:disabled` and `[aria-disabled="true"]` sit: every selector of its rules that
 * names either, with whether each occurrence is inside a `:not()`.
 */
const triggerDisabledNodes = (css: string): { inside: boolean; selector: string }[] =>
  flattenRules(css)
    .filter((item) => item.owner === TRIGGER)
    .flatMap((item) => item.selectors)
    .flatMap((selector) =>
      selectorNodes(selector)
        .filter(
          ({ node }) =>
            (node.type === 'pseudo' && node.value === ':disabled') ||
            (node.type === 'attribute' &&
              node.attribute === 'aria-disabled' &&
              node.value === 'true'),
        )
        .map(({ inside }) => ({ inside: inside.includes(':not'), selector })),
    )

describe('AC-base-ui-feedback-navigation-42 (first scenario), AC-base-ui-overlay-completion-33 and AC-base-ui-bridge-30: B4, disabled paint is tokens, never opacity, and the new classes paint none', () => {
  it('has no rule of the 21 new classes whose selector requires :disabled, [aria-disabled="true"] or [data-disabled] outside a :not()', () => {
    expect(
      NEW_CLASSES_FEEDBACK.filter((name) =>
        flatten(readStylesheet()).every((item) => item.owner !== name),
      ),
    ).toEqual([])
    expect(newDisabledRules(readStylesheet())).toEqual([])
  })

  it('puts the trigger\'s :disabled and [aria-disabled="true"] only inside :not() in its hover and active keys', () => {
    const nodes = triggerDisabledNodes(readStylesheet())
    const selectors = flattenRules(readStylesheet())
      .filter((item) => item.owner === TRIGGER)
      .flatMap((item) => item.selectors)
      .toSorted((a, b) => a.localeCompare(b))

    expect(nodes).toHaveLength(4)
    expect(nodes.filter(({ inside }) => !inside)).toEqual([])
    expect(selectors).toEqual([
      `.${TRIGGER}`,
      // focusRing's `outline: none`, alone in a `& { }` after the role's blocks.
      `.${TRIGGER}`,
      `.${TRIGGER}:active:not(:disabled, [aria-disabled="true"])`,
      // focusRing, composed because the trigger is in Table T2; it names no disabled state.
      `.${TRIGGER}:focus-visible`,
      `.${TRIGGER}:hover:not(:disabled, [aria-disabled="true"])`,
    ])
  })

  it('reads the same of the expected sheet: the hover and active keys hold both, inside :not() (positive control for the check above)', () => {
    const nodes = triggerDisabledNodes(expectedSheet())

    expect(nodes).toHaveLength(4)
    expect(nodes.every(({ inside }) => inside)).toBe(true)
    expect(newDisabledRules(expectedSheet())).toEqual([])
  })

  it.each([
    [
      'a :disabled rule in the trigger',
      'navigation-menu-trigger',
      '&:disabled { color: var(--nave-color-content-disabled) }',
    ],
    [
      'an [aria-disabled="true"] rule in the trigger',
      'navigation-menu-trigger',
      '&[aria-disabled="true"] { cursor: not-allowed }',
    ],
    [
      'a [data-disabled] rule in the trigger, which no minor older than 1.8.0 sets',
      'navigation-menu-trigger',
      '&[data-disabled] { color: var(--nave-color-content-disabled) }',
    ],
    [
      'an [aria-disabled="true"] rule in the toast card',
      'toast-root',
      '&[aria-disabled="true"] { border-color: var(--nave-color-border-disabled) }',
    ],
  ])('reds on %s (control)', (_name, owner, rule) => {
    const css = `${expectedSheet()}\n@layer components.nave { .${PREFIX}${owner} { ${rule} } }`

    expect(newDisabledRules(css)).toHaveLength(1)
    expect(newDisabledRules(css)[0]).toContain(owner)
  })

  it('does not read the trigger disabled keys inside :not() as disabled paint, and does not red on them (control)', () => {
    const css = `${expectedSheet()}\n@layer components.nave { .${PREFIX}navigation-menu-trigger { &:focus-visible:not(:disabled, [aria-disabled="true"]) { color: red } } }`

    expect(newDisabledRules(css)).toEqual([])
  })

  it('sets only content.disabled, border.disabled, not-allowed and a transparent fill on a disabled key', () => {
    expect(disabledViolations(readStylesheet())).toEqual([])
  })

  it('reds on an opacity under a disabled key (control)', () => {
    const css = planted(`.${PREFIX}item { &[aria-disabled="true"] { opacity: 0.5 } }`)

    expect(disabledViolations(css)).toEqual(
      expect.arrayContaining([expect.stringContaining('is opacity or filter')]),
    )
  })

  it.each([
    ['item', '&[aria-disabled=true]', 'color: var(--nave-color-content-secondary)'],
    [
      'number-field-group',
      '&[data-disabled=""]',
      'background-color: var(--nave-color-surface-raised)',
    ],
  ])('reads a disabled key however its value is quoted: %s %s (control)', (owner, key, paint) => {
    const css = planted(`.${PREFIX}${owner} { ${key} { ${paint} } }`)

    expect(disabledViolations(css)).toEqual([`${PREFIX}${owner} ${paint}`])
  })

  it('does not read a disabled attribute inside :not() as a disabled key (control)', () => {
    const css = planted(
      `.${PREFIX}item { &:not([aria-disabled=true]) { color: var(--nave-color-content-secondary) } }`,
    )

    expect(disabledViolations(css)).toEqual([])
  })

  it('reds on a disabled rule on a label (control)', () => {
    const css = planted(
      `.${PREFIX}label { &[data-disabled] { color: var(--nave-color-content-disabled) } }`,
    )

    expect(disabledViolations(css)).toEqual([expect.stringContaining('disabled rule on a label')])
  })

  it('reds on an invalid rule after the disabled one (control)', () => {
    const css = planted(
      `.${PREFIX}radio { &[aria-invalid="true"] { border-color: var(--nave-color-feedback-danger) } }`,
    )

    expect(disabledViolations(css)).toEqual([
      expect.stringContaining('invalid rule after its disabled'),
    ])
  })

  it('has an invalid rule and a disabled rule in the input group and the combobox trigger, the invalid one first', () => {
    const found = flatten(readStylesheet())
    const both = [...new Set(found.map((item) => item.owner))].filter((owner) => {
      const own = found.filter((item) => item.owner === owner)
      return (
        own.some((item) => isInvalidKey(item)) &&
        own.some((item) => item.selectors.some((selector) => requiresDisabled(selector)))
      )
    })

    expect(both).toEqual(
      expect.arrayContaining([`${PREFIX}input-group`, `${PREFIX}combobox-trigger`]),
    )
    expect(disabledViolations(readStylesheet())).toEqual([])
  })

  it('does not read a disabled attribute inside :not() on the input group invalid key as a disabled key', () => {
    const css = `@layer components.nave { .${PREFIX}input-group { &[data-invalid]:not([data-disabled]) { border-color: var(--nave-color-feedback-danger) } &[data-disabled] { border-color: var(--nave-color-border-disabled) } } }`

    expect(disabledViolations(css)).toEqual([])
  })

  it('reds on the input group disabled rule moved before its invalid rule (control)', () => {
    const css = `@layer components.nave { .${PREFIX}input-group { &[data-disabled] { border-color: var(--nave-color-border-disabled) } &[data-invalid]:not([data-disabled]) { border-color: var(--nave-color-feedback-danger) } } }`

    expect(disabledViolations(css)).toEqual([
      `${PREFIX}input-group has its invalid rule after its disabled rule`,
    ])
  })

  it('reds on the highlight fill planted in the chip disabled rule (control)', () => {
    const css = planted(
      `.${PREFIX}chip { &[aria-disabled="true"] { background-color: var(--nave-color-action-highlight) } }`,
    )

    expect(disabledViolations(css)).toEqual([
      `${PREFIX}chip background-color: var(--nave-color-action-highlight)`,
    ])
  })

  it('reds on a fill planted in the input group disabled rule (control)', () => {
    const css = planted(
      `.${PREFIX}input-group { &[data-disabled] { background-color: var(--nave-color-action-highlight) } }`,
    )

    expect(disabledViolations(css)).toEqual([
      `${PREFIX}input-group background-color: var(--nave-color-action-highlight)`,
    ])
  })

  it('leaves the ghost, open ghost, primary and highlight rules outside its scope, their disabled state being inside :not()', () => {
    const css = `@layer components.nave { .${PREFIX}button { &[data-nave-variant="ghost"]:hover:not(:disabled, [aria-disabled="true"]) { background-color: var(--nave-color-action-highlight) } } .${PREFIX}item-highlight { &[data-highlighted]:not([aria-disabled="true"]) { background-color: var(--nave-color-action-highlight) } } }`

    expect(disabledViolations(css)).toEqual([])
  })
})

/**
 * What AC-14's stylesheet clause asserts, as the list of what is wrong: the highlight class sets
 * its radius at rest and its fill under the one key, and nothing else, no `color` among it.
 */
const highlightViolations = (css: string): string[] => {
  const own = flatten(css).filter((item) => item.owner === `${PREFIX}item-highlight`)
  const key = '&[data-highlighted]:not([aria-disabled="true"])'
  const expected = [
    {
      selectors: [`.${PREFIX}item-highlight`],
      property: 'border-radius',
      value: 'var(--nave-radius-sm)',
    },
    {
      selectors: [`.${PREFIX}item-highlight`, key],
      property: 'background-color',
      value: 'var(--nave-color-action-highlight)',
    },
  ]
  const problems = own
    .filter((item) => item.property === 'color')
    .map((item) => `${item.selectors.join(' ')} sets color`)
  const stray = own
    .filter((item) =>
      expected.every(
        (rule) =>
          !(
            rule.property === item.property &&
            rule.value === item.value &&
            rule.selectors.join(' ') === item.selectors.join(' ')
          ),
      ),
    )
    .map((item) => `${item.selectors.join(' ')} sets ${item.property}: ${item.value}`)
  const missing = expected
    .filter((rule) =>
      own.every(
        (item) =>
          !(
            item.property === rule.property && item.selectors.join(' ') === rule.selectors.join(' ')
          ),
      ),
    )
    .map((rule) => `${rule.selectors.join(' ')} lacks ${rule.property}`)
  return [...missing, ...stray, ...problems]
}

describe('AC-base-ui-overlay-completion-14: the highlight fill reaches every list item and keys only what the requirement says', () => {
  it('sets only the radius at rest and only the fill under the highlighted, enabled key, and no color', () => {
    expect(highlightViolations(readStylesheet())).toEqual([])
  })

  it.each([
    [
      'a color under the highlighted key',
      '&[data-highlighted]:not([aria-disabled="true"]) { color: red }',
    ],
    [
      'a fill under the bare highlighted key',
      '&[data-highlighted] { background-color: var(--nave-color-action-highlight) }',
    ],
    ['a fill on hover', '&:hover { background-color: var(--nave-color-action-highlight) }'],
  ])('reds on %s planted in the highlight class (control)', (_name, rule) => {
    const css = planted(`.${PREFIX}item-highlight { ${rule} }`)

    expect(highlightViolations(css)).not.toEqual([])
  })
})

/**
 * A length in px at a 16px root, from a literal, a workspace token or a function of the two;
 * undefined when it does not resolve to one.
 */
const px = (value: string): number | undefined => {
  try {
    return readLength(value, tokenValues)
  } catch {
    return undefined
  }
}

interface Side {
  /**
  The class whose rounded corner the side meets, where it is not the row's own.
   */
  readonly corner?: string
  /**
  A second length that keeps the same edge clear, added to the first.
   */
  readonly plus?: Pick<Side, 'property' | 'selector'>
  readonly property: string
  readonly selector?: string
  /**
  What the side must clear beyond the ring and the corner: the scrollbar strip, on a scrollbar edge,
  or what a scroll arrow covers.
   */
  readonly strip?: number
}

const PANEL: readonly Side[] = [
  { property: 'padding-inline' },
  { property: 'margin-block-start', selector: '& > :first-child' },
  { property: 'margin-block-end', selector: '& > :last-child' },
]

const POPUP: readonly Side[] = [{ property: 'padding' }, { property: 'scroll-padding' }]

// The Scroll Area viewport (Table T3 gains it, tied to the inline-overflow row of AC-39): the class
// declares no clip, and Base UI's inline `overflow: scroll` clips. P is 4 on an edge with no
// scrollbar, and 28 on a scrollbar edge, the 24px strip plus the ring's reach, for `padding` and
// `scroll-padding` alike.
const STRIP = 24
const GUTTER = `calc(var(--nave-size-control-xs) + ${ROOM['control-xs at 4px']})`
const VIEWPORT: readonly Side[] = [
  { property: 'padding' },
  { property: 'scroll-padding' },
  { property: 'padding-inline-end', selector: '&[data-has-overflow-y]', strip: STRIP },
  { property: 'scroll-padding-inline-end', selector: '&[data-has-overflow-y]', strip: STRIP },
  { property: 'padding-block-end', selector: '&[data-has-overflow-x]', strip: STRIP },
  { property: 'scroll-padding-block-end', selector: '&[data-has-overflow-x]', strip: STRIP },
]

// The list of a Select while a scroll arrow is over it. The arrow covers at most as much of it as the
// clip takes off, on its own edge only, so the scroll padding of that edge has to clear that much more.
const COVERED = 'calc(1.125rem + var(--nave-border-width-sm))'
const listUnder = (direction: string): string =>
  `&:has(> [data-direction="${direction}"][data-visible]) > [role="listbox"]`
const LIST_CLIPS = [
  { selector: listUnder('up'), value: `inset(${COVERED} 0 0)` },
  ...CLIP_ROWS.map(({ rule, value }) => ({ selector: rule, value })),
]
const ARROW_EDGES = [
  ['up', 'start'],
  ['down', 'end'],
] as const

/**
 * The popup of a Select. With only its list and the arrows in it, the list has the padding, and an
 * arrow covers that much more of it, which the scroll margin of its items makes up for. Over its
 * trigger the list has the same padding and margin beside a header too, where the arrow covers only
 * what the first clip takes off. Beside its trigger with a header, which is the named exception, the
 * list has none, and the scroll padding alone clears the arrow.
 */
const SELECT_LIST: readonly Side[] = [
  ...ARROW_EDGES.map(([direction, edge]) => ({
    property: `scroll-padding-block-${edge}`,
    selector: listUnder(direction),
    strip: px(COVERED) ?? Number.NaN,
  })),
  { corner: `${PREFIX}list-popup`, property: 'padding', selector: PADDED_LIST },
  ...ARROW_EDGES.map(([direction, edge]) => ({
    plus: { property: 'scroll-margin-block', selector: PADDED_ITEM },
    property: `scroll-padding-block-${edge}`,
    selector: listUnder(direction),
    strip: px(`calc(${ROOM['control-sm at 6px']} + ${COVERED.slice(5, -1)})`) ?? Number.NaN,
  })),
]

const T3: ReadonlyMap<string, readonly Side[]> = new Map([
  [`${PREFIX}accordion-panel`, PANEL],
  [`${PREFIX}collapsible-panel`, PANEL],
  [`${PREFIX}dialog-popup`, POPUP],
  [`${PREFIX}list-popup`, POPUP],
  [`${PREFIX}listbox`, POPUP],
  [`${PREFIX}popover-popup`, POPUP],
  [`${PREFIX}select-popup`, SELECT_LIST],
])

/**
 * Table T3 as the feedback and navigation spec amends it: the rows above and the Scroll Area
 * viewport's.
 */
const T3_AMENDED: ReadonlyMap<string, readonly Side[]> = new Map([
  ...T3,
  [`${PREFIX}scroll-area-viewport`, VIEWPORT],
])

const declared = (found: FlatDeclaration[], owner: string, side: Side): string | undefined =>
  found.find(
    (item) =>
      item.owner === owner &&
      item.property === side.property &&
      item.selectors.slice(1).join(',') === (side.selector ?? ''),
  )?.value

/**
 * What a rounded corner takes off the inset's clearance, as a fraction of the corner's radius: the
 * focus ring follows the popup's curve, and at 45 degrees the curve sits `1 - sqrt(1/2)`, about
 * 0.293, of a radius away from the square corner it replaces.
 */
const CORNER_SAGITTA = 0.293

/**
 * The resolved border radius minus the resolved border width: the curve the inset must clear.
 * A radius or width that is declared and does not resolve to px is undefined, never read as square.
 */
const innerRadius = (found: FlatDeclaration[], owner: string): number | undefined => {
  const declaredRadius = declared(found, owner, { property: 'border-radius' })
  const border = declared(found, owner, { property: 'border' })
  const radius = declaredRadius === undefined ? 0 : px(declaredRadius)
  const widthToken =
    border === undefined ? '0' : /var\(--nave-border-width-[a-z]+\)/.exec(border)?.[0]
  const width = widthToken === undefined ? undefined : px(widthToken)
  return radius === undefined || width === undefined ? undefined : Math.max(0, radius - width)
}

/**
 * What a side keeps clear, in px: its length, and the one added to it.
 */
const insetOf = (found: FlatDeclaration[], owner: string, side: Side): number | undefined => {
  const lengths = [side, ...(side.plus === undefined ? [] : [side.plus])].map((part) =>
    px(declared(found, owner, part) ?? ''),
  )
  return lengths.reduce(
    (sum, length) => (sum === undefined || length === undefined ? undefined : sum + length),
    0,
  )
}

const rowProblem = (found: FlatDeclaration[], owner: string, sides: readonly Side[]): string[] => {
  const width = px(ringBlock['outline-width'] ?? '')
  const offset = px(ringBlock['outline-offset'] ?? '')
  const unresolved = [`${owner} has a side that does not resolve to px`]
  if (width === undefined || offset === undefined) return unresolved
  const problems = sides.map((side) => {
    const radius = innerRadius(found, side.corner ?? owner)
    const inset = insetOf(found, owner, side)
    if (radius === undefined || inset === undefined) return
    const required = width + offset + CORNER_SAGITTA * radius + (side.strip ?? 0)
    return inset >= required ? [] : [`${owner}: ${inset} < ${required}`]
  })
  return problems.includes(undefined) ? unresolved : problems.flatMap((problem) => problem ?? [])
}

const OVERFLOW_PROPERTIES = new Set([
  'overflow',
  'overflow-block',
  'overflow-inline',
  'overflow-x',
  'overflow-y',
])

/**
 * `contain` values that clip a descendant: paint containment, and the `strict` and `content`
 * shorthands that include it.
 */
const CLIPPING_CONTAIN = new Set(['content', 'paint', 'strict'])

const unprefixed = (property: string): string => property.toLowerCase().replace(/^-[a-z]+-/, '')

const wordsOf = (value: string): string[] => value.trim().toLowerCase().split(/\s+/)

/**
 * Whether a declaration makes a box clip its descendants, so that a focus ring drawn outside a
 * child can be cut off: an overflow other than visible, paint containment, content-visibility
 * other than visible, a `clip-path` other than none, or a `clip` other than auto. The property
 * name is compared with any vendor prefix stripped.
 */
const isClipping = (item: FlatDeclaration): boolean => {
  const property = unprefixed(item.property)
  const words = wordsOf(item.value)
  if (OVERFLOW_PROPERTIES.has(property)) return words.some((word) => word !== 'visible')
  if (property === 'contain') return words.some((word) => CLIPPING_CONTAIN.has(word))
  if (property === 'content-visibility') return words.some((word) => word !== 'visible')
  return isUncomputableClip(item)
}

/**
 * Whether a declaration clips along a shape or rectangle the inset rule cannot turn into a number.
 */
const isUncomputableClip = (item: FlatDeclaration): boolean => {
  const property = unprefixed(item.property)
  const value = item.value.trim().toLowerCase()
  return (property === 'clip-path' && value !== 'none') || (property === 'clip' && value !== 'auto')
}

/**
The clips whose geometry a row of Table T3 computes, each compared whole.
 */
const isListClip = ({ owner, property, selectors, value }: FlatDeclaration): boolean =>
  owner === `${PREFIX}select-popup` &&
  property === 'clip-path' &&
  LIST_CLIPS.some((clip) => selectors.slice(1).join(',') === clip.selector && value === clip.value)

/**
 * P >= W + O + CORNER_SAGITTA x R for each row of Table T3, every class that clips a row, and
 * every clip the inset rule cannot compute reported to be checked by hand.
 */
const clipViolations = (
  css: string,
  table: ReadonlyMap<string, readonly Side[]> = T3,
): string[] => {
  const found = flatten(css)
  const rows = table.entries().flatMap(([owner, sides]) => rowProblem(found, owner, sides))
  const missing = found
    .filter(
      (item) =>
        isClipping(item) &&
        !isForGeneratedBoxes(item.selectors.at(-1) ?? '') &&
        !table.has(item.owner),
    )
    .map((item) => `${item.owner} clips and is not a row of Table T3`)
  const byHand = found
    .filter((item) => isUncomputableClip(item) && !isListClip(item))
    .map(
      (item) =>
        `${item.owner} declares ${item.property}: ${item.value}, and its geometry needs checking by hand`,
    )
  return [...rows, ...new Set(missing), ...byHand]
}

const withDeclaration = (
  rule: string,
  property: string,
  value: string,
  css: string = readStylesheet(),
): string => {
  const root = postcss.parse(css)
  root.walkRules(`.${PREFIX}${rule}`, (found) => {
    found.walkDecls(property, (decl) => {
      decl.value = value
    })
  })
  return root.toString()
}

describe('AC-base-ui-bridge-31: clip insets and scroll-padding, computed from the built tokens and atoms', () => {
  it('holds P >= W + O + CORNER_SAGITTA x R for every row of Table T3', () => {
    expect(clipViolations(readStylesheet())).toEqual([])
  })

  it('holds P = 4 on an edge with no scrollbar and P = 28 on a scrollbar edge for the Scroll Area viewport, padding and scroll-padding alike, as Table T3 amended', () => {
    expect(T3_AMENDED.has(`${PREFIX}scroll-area-viewport`)).toBe(true)
    const found = flatten(readStylesheet())
    const gutter = declared(found, `${PREFIX}scroll-area-viewport`, {
      property: 'scroll-padding-inline-end',
      selector: '&[data-has-overflow-y]',
    })

    expect(clipViolations(readStylesheet(), T3_AMENDED)).toEqual([])
    expect(gutter).toBe(GUTTER)
  })

  it('holds the same of the expected sheet, whose viewport is the row (positive control for the three below)', () => {
    expect(clipViolations(expectedSheet(), T3_AMENDED)).toEqual([])
    expect(px(GUTTER)).toBe(28)
  })

  it.each([
    ['the viewport padding planted to zero', 'padding', '0'],
    [
      'the earlier 16px gutter on the inline-end scroll-padding',
      'scroll-padding-inline-end',
      '16px',
    ],
    ['the 12px strip arithmetic on the block-end padding', 'padding-block-end', 'calc(12px + 4px)'],
  ])('reds on %s, naming the Scroll Area viewport (control)', (_name, property, value) => {
    const css = withDeclaration('scroll-area-viewport', property, value, expectedSheet())
    const problems = clipViolations(css, T3_AMENDED)

    expect(problems).not.toEqual([])
    expect(problems.every((problem) => problem.includes('scroll-area-viewport'))).toBe(true)
  })

  it('reds when the accordion panel inset is planted to zero (control)', () => {
    expect(clipViolations(withDeclaration('accordion-panel', 'padding-inline', '0'))).toEqual([
      expect.stringContaining('accordion-panel'),
    ])
  })

  it('reds on a value that does not resolve to px instead of skipping the row (control)', () => {
    const css = withDeclaration('list-popup', 'padding', 'var(--nave-no-such-token)')

    expect(clipViolations(css)).toEqual([expect.stringContaining('does not resolve to px')])
  })

  it('reds on a declared radius that does not resolve to px instead of reading it as square (control)', () => {
    const css = withDeclaration('list-popup', 'border-radius', 'var(--nave-no-such-token)')

    // The list of a Select fits the corners of the same popup.
    expect(clipViolations(css)).toEqual([
      expect.stringMatching(/list-popup .* does not resolve to px/),
      expect.stringMatching(/select-popup .* does not resolve to px/),
    ])
  })

  it('reds on a scroll padding that leaves an item no room beside a scroll arrow for its ring, and on a wider clip (control)', () => {
    const tight = withDeclaration('select-popup', 'scroll-padding-block-start', COVERED)
    const wide = withDeclaration('select-popup', 'clip-path', `inset(${COVERED})`)

    expect(clipViolations(tight)).toEqual([
      `${PREFIX}select-popup: 19 < 23`,
      `${PREFIX}select-popup: 25 < 29`,
    ])
    expect(clipViolations(wide)).toEqual(
      LIST_CLIPS.map((): unknown => expect.stringContaining('checking by hand')),
    )
  })

  it.each([
    ['a list padding of 3px', 'padding', '3px', ['3 < 5.465']],
    ["no scroll margin on the list's items", 'scroll-margin-block', '0', ['24 < 29', '24 < 29']],
  ])(
    'AC-base-ui-bridge-62: reds on %s in the popup of a Select (control)',
    (_name, property, value, problems) => {
      const css = withDeclaration('select-popup', property, value)

      expect(clipViolations(css)).toEqual(
        problems.map((problem) => `${PREFIX}select-popup: ${problem}`),
      )
    },
  )

  it('AC-base-ui-bridge-62: reds on a clip that takes 27px off the top of a padded list (control)', () => {
    const [clip] = CLIP_ROWS
    const css = readStylesheet().replace(clip!.value, 'inset(27px 0 0)')

    expect(clipViolations(css)).toEqual([expect.stringContaining('checking by hand')])
  })

  // What the app adds beside the list stands on the popup's padding, so there the popup keeps it. Over
  // the trigger the list has its own inside that. Beside the trigger it has none, and where such a
  // list scrolls, the ring of an item is cut at its sides: Table T3 names that exception.
  it('AC-base-ui-bridge-62: takes the padding off no popup that holds a header, and gives its list one over the trigger only', () => {
    const padded = flatten(readStylesheet())
      .filter(
        ({ owner, property }) =>
          owner === `${PREFIX}select-popup` && ['padding', 'scroll-padding'].includes(property),
      )
      .map(({ property, selectors, value }) => [selectors.slice(1).join(','), property, value])

    expect(padded).toEqual([
      [`${LIST_ONLY}:has(> [role="listbox"])`, 'padding', '0'],
      [`${LIST_ONLY}:has(> [role="listbox"])`, 'scroll-padding', '0'],
      [PADDED_LIST, 'padding', ROOM['control-sm at 6px']],
    ])
  })

  it('reds on a clipping class that is not a row (control)', () => {
    expect(clipViolations(planted(`.${PREFIX}title { overflow: hidden }`))).toEqual([
      expect.stringContaining('title clips'),
    ])
  })

  it.each([
    ['&:empty::before', 0],
    ['&::before, &::after', 0],
    ['&:has(~ input, ~ * input)::before', 0],
    ['&:empty', 1],
    ['&, &::before', 1],
    ['&:has(~ input, ~ * input)', 1],
  ])('counts a clip on a ::before alone as none, and any wider one: %s (control)', (key, count) => {
    const css = planted(`.${PREFIX}title { ${key} { overflow: hidden } }`)

    expect(clipViolations(css)).toHaveLength(count)
  })

  it.each([
    'content-visibility: auto',
    'content-visibility: hidden',
    'contain: paint',
    'contain: content',
    'contain: strict',
    'contain: layout paint',
    'overflow-inline: hidden',
    'overflow-block: clip',
    '-webkit-overflow-x: hidden',
  ])('reds on a planted %s on a class that is not a row (control)', (declaration) => {
    expect(clipViolations(planted(`.${PREFIX}title { ${declaration} }`))).toEqual([
      `${PREFIX}title clips and is not a row of Table T3`,
    ])
  })

  it.each(['clip-path: inset(0)', '-webkit-clip-path: inset(0)', 'clip: rect(0 0 0 0)'])(
    'reds on a planted %s, whose geometry the inset rule cannot compute (control)',
    (declaration) => {
      expect(clipViolations(planted(`.${PREFIX}title { ${declaration} }`))).toEqual([
        `${PREFIX}title clips and is not a row of Table T3`,
        expect.stringContaining('needs checking by hand'),
      ])
    },
  )

  it('reds on a clip-path planted on a row of Table T3 as well, by hand (control)', () => {
    expect(clipViolations(planted(`.${PREFIX}list-popup { clip-path: inset(0) }`))).toEqual([
      expect.stringContaining('needs checking by hand'),
    ])
  })

  it.each([
    'contain: layout',
    'contain: size',
    'container-type: inline-size',
    'content-visibility: visible',
    'overflow-clip-margin: 4px',
    'overflow: visible',
    'clip-path: none',
    'clip: auto',
  ])('does not report a planted %s, which clips nothing (control)', (declaration) => {
    expect(clipViolations(planted(`.${PREFIX}title { ${declaration} }`))).toEqual([])
  })
})
