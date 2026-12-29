/**
 * The four components that put `-number-field-input` in a box of Nave's, each as a tree whose
 * box holds the children it is given, inside a Field that carries the invalid state.
 */
/* eslint-disable unicorn/max-nested-calls -- a scene is a tree, written as the nested calls it renders */
import type { ReactNode } from 'react'

import { Autocomplete } from '../../../dist/autocomplete/index.js'
import { Combobox } from '../../../dist/combobox/index.js'
import { Field } from '../../../dist/field/index.js'
import { NumberField } from '../../../dist/number-field/index.js'
import { PasswordFieldPreview as PasswordField } from '../../../dist/password-field/index.js'
import { el as h, mount, type Page, stylesheet, tokens, useSheets } from './page.ts'

type Parts = Readonly<Record<string, unknown>>

const FRUITS = ['apple', 'banana', 'cherry']

const LIST_ROOT = { defaultValue: 'apple', items: FRUITS }

/**
Each component's parts, the name of its box, and what its Root needs to hold a value.
 */
export const FIELD_BOXES = {
  Autocomplete: { box: 'InputGroup', parts: Autocomplete, root: LIST_ROOT },
  Combobox: { box: 'InputGroup', parts: Combobox, root: LIST_ROOT },
  'Number Field': { box: 'Group', parts: NumberField, root: { defaultValue: 5 } },
  'Password Field': { box: 'Group', parts: PasswordField, root: {} },
} as const

export type FieldBox = keyof typeof FIELD_BOXES

export const FIELD_BOX_NAMES = Object.keys(FIELD_BOXES) as FieldBox[]

export interface BoxState {
  readonly isInvalid?: boolean
  readonly isOpen?: boolean
}

const popup = (parts: Parts): ReactNode =>
  h(
    parts.Portal,
    {},
    h(parts.Positioner, {}, h(parts.Popup, { 'data-testid': 'popup' }, h(parts.List, {}))),
  )

/**
 * A field box around the children given, by the names of its parts. `parts` takes another build of
 * the component, as a registry copy is.
 */
export const fieldBox = (
  name: FieldBox,
  { isInvalid = false, isOpen = false }: BoxState,
  children: (parts: Parts) => readonly ReactNode[],
  parts: Parts = FIELD_BOXES[name].parts,
): ReactNode => {
  const { box, root } = FIELD_BOXES[name]
  return h(
    'div',
    { 'data-testid': 'host', style: { background: 'white', padding: 16, width: 280 } },
    h(
      Field.Root,
      { invalid: isInvalid },
      h(
        parts.Root,
        { ...root, ...(isOpen && { open: true }) },
        h(parts[box], { 'data-testid': 'box' }, ...children(parts)),
        ...(isOpen ? [popup(parts)] : []),
      ),
    ),
  )
}

/**
The input of a field box.
 */
export const fieldInput = (parts: Parts): ReactNode =>
  h(parts.Input, { 'aria-label': 'Field', 'data-testid': 'input', key: 'input' })

export interface MountedBox {
  readonly box: HTMLElement
  readonly input: HTMLElement
}

const partsIn = (container: HTMLElement): MountedBox => {
  const box = container.querySelector<HTMLElement>('[data-testid="box"]')
  const input = container.querySelector<HTMLElement>('[data-testid="input"]')
  if (!box || !input) throw new Error('the field box is not rendered')
  return { box, input }
}

export interface Stage {
  readonly addSheet: (css: string) => void
  readonly close: () => void
  readonly show: (scene: ReactNode, sheets: readonly string[]) => MountedBox
}

/**
 * Where a test shows one field box at a time, on the built sheets and the ones it adds. Showing a
 * box takes the one before it away, with its sheets.
 */
export const createStage = (): Stage => {
  let page: Page | undefined
  let removers: (() => void)[] = []
  const close = (): void => {
    page?.dispose()
    page = undefined
    for (const remove of removers) remove()
    removers = []
  }
  return {
    addSheet: (css) => {
      removers.push(useSheets(css))
    },
    close,
    show: (scene, sheets) => {
      close()
      removers.push(useSheets(tokens, stylesheet, ...sheets))
      page = mount(scene)
      return partsIn(page.container)
    },
  }
}

const CORNERS = ['top-left', 'top-right', 'bottom-right', 'bottom-left'] as const

/**
A computed length of an element, in px.
 */
export const lengthOf = (element: HTMLElement, property: string): number =>
  Number(getComputedStyle(element).getPropertyValue(property).replace('px', ''))

/**
An element's four computed corner radii, in px.
 */
export const cornersOf = (element: HTMLElement): number[] =>
  CORNERS.map((corner) => lengthOf(element, `border-${corner}-radius`))

/**
How far the inside of a box is from its outer edge: its border and its padding together, in px.
 */
export const insetOf = (box: HTMLElement): number =>
  lengthOf(box, 'border-top-width') + lengthOf(box, 'padding-top')
