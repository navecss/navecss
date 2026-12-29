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
import readme from '../../README.md?raw'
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

/**
The CSS the README gives for drawing something else in an unchecked control, as printed there.
 */
const readmeDrawing = (): string => {
  const css = /### Checkbox and Radio with `keepMounted`\n[\s\S]*?```css\n([\s\S]*?)```/u.exec(
    readme,
  )?.[1]
  if (css === undefined) throw new Error('the README has no CSS for a drawing in a kept indicator')
  return css
}

const drawing = h('svg', {
  className: 'drawing',
  'data-testid': 'drawing',
  height: 16,
  viewBox: '0 0 16 16',
  width: 16,
})

const drawingIn = (id: string): SVGElement => markOf(id).querySelector('svg')!

const isDisplayed = (id: string): boolean => getComputedStyle(drawingIn(id)).display !== 'none'

const centreOf = (element: Element): { x: number; y: number } => {
  const { height, left, top, width } = element.getBoundingClientRect()
  return { x: left + width / 2, y: top + height / 2 }
}

/**
What a mark shows at the moment Base UI takes `data-ending-style` off it, read before another
frame is drawn.
 */
const atEndOfLeaving = (
  mark: HTMLElement,
): Promise<{ readonly isSeen: boolean; readonly opacity: number }> =>
  new Promise((resolve) => {
    const observer = new MutationObserver((records) => {
      const wasLeaving = records.some((record) => record.oldValue !== null)
      if (!wasLeaving || mark.dataset.endingStyle !== undefined) return
      observer.disconnect()
      resolve({
        isSeen: mark.checkVisibility({ visibilityProperty: true }),
        opacity: Number(getComputedStyle(mark).opacity),
      })
    })
    observer.observe(mark, { attributeFilter: ['data-ending-style'], attributeOldValue: true })
  })

describe('AC-base-ui-bridge-59: the kept mark of a Checkbox and a Radio in a browser', () => {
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
    'has room for a drawing of the app while unchecked, centred on the control: $name',
    async ({ scene }) => {
      await open(scene({ children: drawing, className: 'mark' }), readmeDrawing())
      const svg = drawingIn('off')
      const box = svg.getBoundingClientRect()
      const [centre, control] = [centreOf(svg), centreOf(byTestId('off')!)]

      expect(svg.checkVisibility({ opacityProperty: true, visibilityProperty: true })).toBe(true)
      expect([box.width, box.height]).toEqual([16, 16])
      expect(centre.x).toBeCloseTo(control.x, 0)
      expect(centre.y).toBeCloseTo(control.y, 0)
      expect(borderOf('off')).toBe('0px')
      expect(isDisplayed('on')).toBe(false)
      expect(isSeen('on')).toBe(true)
      expect(borderOf('on')).not.toBe('0px')
    },
  )

  it('keeps the dash, and no drawing of the app, while indeterminate', async () => {
    const indicator = { children: drawing, className: 'mark' }
    await open(
      h(
        'div',
        {},
        checkbox('on', { checked: true, indeterminate: true }, indicator),
        checkbox('off', { indeterminate: true }, indicator),
      ),
      readmeDrawing(),
    )

    for (const id of ['on', 'off']) {
      expect(isDisplayed(id), id).toBe(false)
      expect(isSeen(id), id).toBe(true)
      expect(borderOf(id), id).not.toBe('0px')
    }
  })

  it.each(FADES)(
    'keeps its border while it leaves, with room for a drawing and a fade on $on: $name',
    async ({ on, pressed, scene }) => {
      await open(
        scene({ children: drawing, className: 'mark' }),
        `${readmeDrawing()} ${fadeOut(on, '10s')}`,
      )
      await userEvent.click(byTestId(pressed)!)
      await expect.poll(() => markOf('on').dataset.endingStyle).toBe('')

      expect(isDisplayed('on')).toBe(false)
      expect(isSeen('on')).toBe(true)
      expect(borderOf('on')).not.toBe('0px')
    },
  )

  it.each(CONTROLS)(
    'control: without the leaving exception, a fading mark is not seen: $name',
    async ({ pressed, scene }) => {
      await open(
        scene({ className: 'mark' }),
        `${fadeOut('data-ending-style', '10s')} @layer components.consumer { .mark[data-unchecked] { visibility: hidden } }`,
      )
      await userEvent.click(byTestId(pressed)!)
      await expect.poll(() => markOf('on').dataset.endingStyle).toBe('')

      expect(isSeen('on')).toBe(false)
    },
  )

  it.each(CONTROLS)(
    'does not come back after an opacity fade written on data-ending-style: $name',
    async ({ pressed, scene }) => {
      await open(scene({ className: 'mark' }), fadeOut('data-ending-style', '0.1s'))
      const ended = atEndOfLeaving(markOf('on'))
      await userEvent.click(byTestId(pressed)!)
      const { isSeen: isSeenAtEnd, opacity } = await ended

      // The fade ran to its end, and the opacity that returns after it has nothing to show.
      expect(opacity).toBeLessThan(0.5)
      expect(isSeenAtEnd).toBe(false)
    },
  )
})
