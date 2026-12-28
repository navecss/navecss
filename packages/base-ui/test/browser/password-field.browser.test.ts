/**
 * The Password Field's states as an engine paints them: the group's invalid and disabled borders,
 * the toggle's keyboard focus ring and disabled look, and the caret staying in the input when the
 * toggle is pressed with a pointer.
 */
/* eslint-disable unicorn/max-nested-calls -- a scene is a tree, written as the nested calls it renders */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'

import { NumberField } from '../../dist/number-field/index.js'
import { PasswordFieldPreview as PasswordField } from '../../dist/password-field/index.js'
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

const found = async (id: string): Promise<HTMLElement> =>
  (await settled(() => byTestId(id))) as HTMLElement

const styleOf = (element: Element, names: readonly string[]): Record<string, string> => {
  const style = getComputedStyle(element)
  return Object.fromEntries(names.map((name) => [name, style.getPropertyValue(name)]))
}

const px = (length: string | undefined): number => Number((length ?? '').replace('px', ''))

const BORDER = ['border-top-color', 'border-top-width'] as const

describe('the Password Field in a browser', () => {
  let removeSheets: (() => void) | undefined
  let page: Page | undefined

  beforeEach(() => {
    removeSheets = useSheets(tokens, stylesheet)
  })

  afterEach(() => {
    page?.dispose()
    page = undefined
    removeSheets?.()
  })

  const show = async (
    root: Readonly<Record<string, unknown>> = {},
    input: Readonly<Record<string, unknown>> = {},
  ): Promise<{ group: HTMLElement; input: HTMLElement; toggle: HTMLElement }> => {
    page?.dispose()
    page = mount(
      h(
        PasswordField.Root,
        root,
        h(
          PasswordField.Group,
          { 'data-testid': 'group' },
          h(PasswordField.Input, { 'aria-label': 'Password', 'data-testid': 'input', ...input }),
          h(
            PasswordField.Toggle,
            { 'aria-label': 'Show password', 'data-testid': 'toggle' },
            h(PasswordField.ToggleIndicator, {}, 'o'),
          ),
        ),
      ),
    )
    return {
      group: await found('group'),
      input: await found('input'),
      toggle: await found('toggle'),
    }
  }

  it('has the same field box as the Number Field: border, corners and height', async () => {
    const names = [...BORDER, 'border-top-left-radius', 'height', 'background-color', 'color']
    const { group } = await show()
    const password = styleOf(group, names)
    page?.dispose()
    page = mount(
      h(
        NumberField.Root,
        {},
        h(
          NumberField.Group,
          { 'data-testid': 'number' },
          h(NumberField.Input, { 'aria-label': 'Count' }),
        ),
      ),
    )
    expect(password).toEqual(styleOf(await found('number'), names))
  })

  it('marks an invalid field on its border and keeps its size', async () => {
    const valid = await show()
    const [border, size] = [styleOf(valid.group, BORDER), valid.group.getBoundingClientRect()]
    const invalid = await show({}, { 'aria-invalid': true })
    const marked = styleOf(invalid.group, BORDER)
    expect(marked['border-top-color']).not.toBe(border['border-top-color'])
    expect(px(marked['border-top-width'])).toBeGreaterThan(px(border['border-top-width']))
    const { height, width } = invalid.group.getBoundingClientRect()
    expect({ height, width }).toEqual({ height: size.height, width: size.width })
  })

  it('dims the group and the toggle while disabled', async () => {
    const enabled = await show()
    const colours = [enabled.group, enabled.toggle].map((part) => getComputedStyle(part).color)
    const disabled = await show({ disabled: true })
    expect(getComputedStyle(disabled.group).color).not.toBe(colours[0])
    expect(getComputedStyle(disabled.toggle).color).not.toBe(colours[1])
    expect(getComputedStyle(disabled.toggle).cursor).toBe('not-allowed')
  })

  it('reaches the toggle with Tab after the input, and shows a focus ring on it', async () => {
    const { input, toggle } = await show()
    expect(getComputedStyle(toggle).outlineStyle).toBe('none')
    await userEvent.tab()
    expect(document.activeElement).toBe(input)
    await userEvent.tab()
    expect(document.activeElement).toBe(toggle)
    expect(toggle.matches(':focus-visible')).toBe(true)
    const { outlineStyle, outlineWidth } = getComputedStyle(toggle)
    expect(outlineStyle).toBe('solid')
    expect(px(outlineWidth)).toBeGreaterThanOrEqual(2)
  })

  it('keeps the caret in the input when the toggle is clicked', async () => {
    const { input, toggle } = await show()
    input.focus()
    await userEvent.click(toggle)
    expect(input.getAttribute('type')).toBe('text')
    expect(document.activeElement).toBe(input)
  })
})
