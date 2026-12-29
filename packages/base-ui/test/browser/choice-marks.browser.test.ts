/**
 * The mark of a Checkbox and a Radio whose indicator is kept mounted: seen while the control is
 * checked or indeterminate, and while it leaves, and not otherwise.
 */
import type { ReactNode } from 'react'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'

import { Checkbox } from '../../dist/checkbox/index.js'
import { RadioGroup } from '../../dist/radio-group/index.js'
import { Radio } from '../../dist/radio/index.js'
import {
  byTestId,
  el as h,
  mount,
  type Page,
  settled,
  stylesheet,
  tokens,
  useSheets,
} from './support/page.ts'

type Props = Readonly<Record<string, unknown>>

const checkbox = (id: string, root: Props, indicator: Props = {}): ReactNode =>
  h(
    Checkbox.Root,
    { 'aria-label': id, 'data-testid': id, key: id, ...root },
    h(Checkbox.Indicator, { 'data-testid': `mark-${id}`, keepMounted: true, ...indicator }),
  )

/**
A group of two, `on` chosen and `off` not.
 */
const radios = (indicator: Props = {}): ReactNode =>
  h(
    RadioGroup,
    { 'aria-label': 'Fruit', defaultValue: 'on' },
    ...['on', 'off'].map((id) =>
      h(
        Radio.Root,
        { 'aria-label': id, 'data-testid': id, key: id, value: id },
        h(Radio.Indicator, { 'data-testid': `mark-${id}`, keepMounted: true, ...indicator }),
      ),
    ),
  )

const checkboxes = (indicator: Props = {}): ReactNode =>
  h('div', {}, checkbox('on', { defaultChecked: true }, indicator), checkbox('off', {}, indicator))

/**
What takes the mark off `on`: a press on the Checkbox itself, or on the other Radio.
 */
const CONTROLS = [
  { name: 'Checkbox', pressed: 'on', scene: checkboxes },
  { name: 'Radio', pressed: 'off', scene: radios },
] as const

const markOf = (id: string): HTMLElement => byTestId(`mark-${id}`)!

const isSeen = (id: string): boolean => markOf(id).checkVisibility({ visibilityProperty: true })

const borderOf = (id: string): string => getComputedStyle(markOf(id)).borderBottomWidth

/**
An app's own fade, written on either attribute Base UI gives a mark that is leaving.
 */
const fadeOut = (on: string, time: string): string =>
  `@layer components.consumer { .mark { transition: opacity ${time} } .mark[${on}] { opacity: 0 } }`

const FADES = CONTROLS.flatMap((control) =>
  ['data-ending-style', 'data-unchecked'].map((on) => ({ ...control, on })),
)

describe('the kept mark of a Checkbox and a Radio in a browser', () => {
  let undoSheets: (() => void)[] = []
  let page: Page | undefined

  beforeEach(() => {
    undoSheets = [useSheets(tokens, stylesheet)]
  })

  afterEach(() => {
    page?.dispose()
    page = undefined
    for (const remove of undoSheets) remove()
  })

  const open = async (scene: ReactNode, consumer = ''): Promise<void> => {
    undoSheets.push(useSheets(consumer))
    page = mount(scene)
    await settled(() => byTestId('on'))
  }

  it.each(CONTROLS)('is seen only while the control is checked: $name', async ({ scene }) => {
    await open(scene())

    expect(isSeen('on')).toBe(true)
    expect(isSeen('off')).toBe(false)
  })

  it.each(CONTROLS)('follows a press: $name', async ({ pressed, scene }) => {
    await open(scene())
    await userEvent.click(byTestId('off')!)
    await expect.poll(() => isSeen('off')).toBe(true)

    if (pressed === 'on') await userEvent.click(byTestId('on')!)
    await expect.poll(() => isSeen('on')).toBe(false)
  })

  it('is seen in an indeterminate Checkbox, checked or not', async () => {
    await open(
      h(
        'div',
        {},
        checkbox('on', { checked: true, indeterminate: true }),
        checkbox('off', { indeterminate: true }),
      ),
    )

    expect(isSeen('on')).toBe(true)
    expect(isSeen('off')).toBe(true)
  })

  it.each(FADES)(
    'stays in view while it fades out on $on: $name',
    async ({ on, pressed, scene }) => {
      await open(scene({ className: 'mark' }), fadeOut(on, '10s'))
      await userEvent.click(byTestId(pressed)!)
      await expect.poll(() => markOf('on').dataset.endingStyle).toBe('')

      expect(isSeen('on')).toBe(true)
    },
  )

  it.each(FADES)('is gone once it has faded out on $on: $name', async ({ on, pressed, scene }) => {
    await open(scene({ className: 'mark' }), fadeOut(on, '0.1s'))
    await userEvent.click(byTestId(pressed)!)

    await expect.poll(() => isSeen('on')).toBe(false)
  })

  it.each(CONTROLS)('can be shown unchecked by a rule of the app: $name', async ({ scene }) => {
    await open(
      scene({ className: 'mark' }),
      '@layer components.consumer { .mark { visibility: visible } }',
    )

    expect(isSeen('off')).toBe(true)
  })

  it.each(CONTROLS)(
    'leaves room for a drawing of the app while unchecked, without the border: $name',
    async ({ scene }) => {
      await open(
        scene({ className: 'mark' }),
        '@layer components.consumer { .mark[data-unchecked] { visibility: visible; border: 0 } }',
      )

      expect(isSeen('off')).toBe(true)
      expect(borderOf('off')).toBe('0px')
      expect(borderOf('on')).not.toBe('0px')
    },
  )
})
