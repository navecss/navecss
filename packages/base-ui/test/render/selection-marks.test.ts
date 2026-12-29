/**
 * What the stylesheet reads off the items and marks Base UI renders: the roles that decide which
 * items of a menu keep room for a mark, the attributes that say a kept mark's item is selected or
 * its Checkbox or Radio is not, and what tells the empty indicator of a checked menu item apart.
 */
import { type ElementType, createElement as h, type ReactNode } from 'react'
import { afterEach, describe, expect, it } from 'vitest'

import type { Props } from '../support/scenes.ts'

import { partsNamed } from '../support/dom.ts'
import { cleanup, render } from '../support/react.ts'
import { recordCarried, recordRelated, unrecordedPairs } from '../support/row-pairs.ts'
import { scenes } from '../support/scenes.ts'
import { loadNave } from '../support/sources.ts'
import { openProps } from '../support/states.ts'
import { SELECTION_PAIRS } from '../support/vocabulary-pairs.ts'

const nave = await loadNave()

afterEach(cleanup)

const ROLES = {
  CheckboxItem: 'menuitemcheckbox',
  Item: 'menuitem',
  LinkItem: 'menuitem',
  RadioItem: 'menuitemradio',
  SubmenuTrigger: 'menuitem',
} as const

type Parts = Readonly<Record<string, ElementType>>

const popupOf = (parts: Parts, ...children: ReactNode[]): ReactNode =>
  h(parts.Portal!, {}, h(parts.Positioner!, {}, h(parts.Popup!, {}, ...children)))

const keptMark = (part: ElementType, state: 'off' | 'on'): ReactNode =>
  h(part, { 'data-mark': state, keepMounted: true }, 'v')

const STATES = ['on', 'off'] as const

const listWithMarks = (parts: Parts): ReactNode => {
  const items = STATES.map((state) =>
    h(parts.Item!, { key: state, value: state }, keptMark(parts.ItemIndicator!, state)),
  )
  return h(parts.Root!, { open: true, value: 'on' }, popupOf(parts, h(parts.List!, {}, ...items)))
}

const openMenu = (parts: Parts, ...items: ReactNode[]): ReactNode =>
  h(parts.Root!, { open: true }, popupOf(parts, ...items))

const checkboxMenu = (parts: Parts): ReactNode => {
  const items = STATES.map((state) => {
    const mark = keptMark(parts.CheckboxItemIndicator!, state)
    return h(parts.CheckboxItem!, { checked: state === 'on', key: state }, mark)
  })
  return openMenu(parts, ...items)
}

const radioMenu = (parts: Parts): ReactNode => {
  const items = STATES.map((state) => {
    const mark = keptMark(parts.RadioItemIndicator!, state)
    return h(parts.RadioItem!, { key: state, value: state }, mark)
  })
  return openMenu(parts, h(parts.RadioGroup!, { value: 'on' }, ...items))
}

describe.each([
  ['Select', 'select', 'data-selected', listWithMarks],
  ['Combobox', 'combobox', 'data-selected', listWithMarks],
  ['Menu checkbox', 'menu', 'data-checked', checkboxMenu],
  ['Menu radio', 'menu', 'data-checked', radioMenu],
  ['Context Menu checkbox', 'context-menu', 'data-checked', checkboxMenu],
  ['Context Menu radio', 'context-menu', 'data-checked', radioMenu],
] as const)('a kept mark of the %s', (_name, subpath, attribute, scene) => {
  it('says it is marked only on the item that is', async () => {
    await render(scene(nave(subpath) as Parts) as never)
    const [on, off] = ['on', 'off'].map((state) =>
      document.querySelector(`[data-mark="${CSS.escape(state)}"]`),
    )

    expect(on?.hasAttribute(attribute)).toBe(true)
    expect(off).not.toBeNull()
    expect(off?.matches('[data-selected], [data-checked]')).toBe(false)
    recordCarried(on ?? undefined, attribute)
  })
})

const INDICATORS = ['CheckboxItemIndicator', 'RadioItemIndicator'] as const

/**
The menu's scene, open, with indicators that hold nothing and are in every item.
 */
const emptyIndicators = (name: string, items: Record<string, Props>): Record<string, Props> => ({
  ...openProps(),
  ...items,
  ...Object.fromEntries(
    INDICATORS.map((part) => [`${name}.${part}`, { children: '', keepMounted: true }]),
  ),
})

describe.each([
  ['Menu', 'menu'],
  ['ContextMenu', 'context-menu'],
] as const)('the items of %s', (name, subpath) => {
  it('have the roles the stylesheet tells them apart by', async () => {
    await render(scenes[subpath]?.render(nave, { props: openProps() }) as never)
    const [popup] = partsNamed(`${name}.Popup`)
    for (const [part, role] of Object.entries(ROLES)) {
      const [item] = partsNamed(`${name}.${part}`)
      expect(item?.getAttribute('role'), part).toBe(role)
      expect(item !== undefined && popup?.contains(item), part).toBe(true)
      recordRelated(popup, item, 'role', role)
    }
  })

  it('say on the indicator whether its item is checked, and leave it empty', async () => {
    await render(scenes[subpath]?.render(nave, { props: emptyIndicators(name, {}) }) as never)
    for (const part of INDICATORS) {
      const [indicator] = partsNamed(`${name}.${part}`)
      expect(indicator?.matches('[data-checked]:empty'), part).toBe(true)
      recordCarried(indicator, 'data-checked')
    }
  })

  it('do not say so on the indicator of an unchecked item', async () => {
    const unchecked = {
      [`${name}.CheckboxItem`]: { defaultChecked: false },
      [`${name}.RadioGroup`]: { defaultValue: 'none' },
    }
    await render(
      scenes[subpath]?.render(nave, { props: emptyIndicators(name, unchecked) }) as never,
    )
    for (const part of INDICATORS) {
      const [indicator] = partsNamed(`${name}.${part}`)
      expect(indicator?.matches(':not([data-checked]):empty'), part).toBe(true)
    }
  })
})

/**
A kept mark whose checkbox item is checked, or not.
 */
const oneItem = (parts: Parts, isChecked: boolean): ReactNode => {
  const mark = keptMark(parts.CheckboxItemIndicator!, 'on')
  return openMenu(parts, h(parts.CheckboxItem!, { checked: isChecked }, mark))
}

/**
jsdom has no `getAnimations`. An animation that never finishes keeps the mark on its way out for as
long as the row needs to read it. Returns the call that takes the stand-in out again.
 */
const withAnimationThatNeverFinishes = (): (() => void) => {
  Object.defineProperty(Element.prototype, 'getAnimations', {
    configurable: true,
    value: () => [{ finished: new Promise<void>(() => {}) }],
  })
  return () => {
    Reflect.deleteProperty(Element.prototype, 'getAnimations')
  }
}

describe.each([
  ['Menu', 'menu'],
  ['Context Menu', 'context-menu'],
] as const)('a kept mark of the %s whose item is unchecked', (_name, subpath) => {
  it('says it is leaving', async () => {
    const parts = nave(subpath) as Parts
    const restore = withAnimationThatNeverFinishes()
    try {
      const { rerender } = await render(oneItem(parts, true) as never)
      await rerender(oneItem(parts, false) as never)
      const mark = document.querySelector<HTMLElement>('[data-mark="on"]')

      expect(mark?.matches('[data-ending-style]:not([data-checked])')).toBe(true)
      recordCarried(mark ?? undefined, 'data-ending-style')
    } finally {
      restore()
    }
  })
})

type Choice = 'checked' | 'indeterminate' | 'unchecked'

const checkbox = (state: Choice): ReactNode => {
  const { Indicator, Root } = nave('checkbox') as Parts
  return h(
    Root!,
    { checked: state === 'checked', indeterminate: state === 'indeterminate' },
    keptMark(Indicator!, 'on'),
  )
}

const radio = (state: Choice): ReactNode => {
  const { Indicator, Root } = nave('radio') as Parts
  return h(
    nave('radio-group') as unknown as ElementType,
    { value: state === 'checked' ? 'a' : 'none' },
    h(Root!, { value: 'a' }, keptMark(Indicator!, 'on')),
  )
}

const keptMarkElement = (): HTMLElement => document.querySelector<HTMLElement>('[data-mark="on"]')!

describe.each([
  ['Checkbox', checkbox],
  ['Radio', radio],
] as const)('a kept mark of the %s', (_name, scene) => {
  it('says its control is unchecked only while it is', async () => {
    await render(scene('unchecked') as never)
    expect(keptMarkElement().matches('[data-unchecked]:not([data-ending-style])')).toBe(true)
    recordCarried(keptMarkElement(), 'data-unchecked')

    await render(scene('checked') as never)
    expect(keptMarkElement().matches('[data-unchecked]')).toBe(false)
  })

  it('says it is leaving when its control is unchecked', async () => {
    const restore = withAnimationThatNeverFinishes()
    try {
      const { rerender } = await render(scene('checked') as never)
      await rerender(scene('unchecked') as never)

      expect(keptMarkElement().matches('[data-ending-style][data-unchecked]')).toBe(true)
      recordCarried(keptMarkElement(), 'data-ending-style')
    } finally {
      restore()
    }
  })
})

it('a kept mark of an indeterminate Checkbox does not say it is unchecked', async () => {
  await render(checkbox('indeterminate') as never)

  expect(keptMarkElement().matches('[data-unchecked]')).toBe(false)
})

it('covers every pair of the marks', () => {
  expect(unrecordedPairs(SELECTION_PAIRS)).toEqual([])
})
