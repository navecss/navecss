/**
 * AC-base-ui-overlay-completion-53: where keyboard focus is once a Select, Combobox, Autocomplete or
 * Preview Card popup has closed, at the Base UI the package is developed against and at the 1.3.0
 * floor. A close Base UI marks `data-instant` runs no transition and one it does not mark fades, and
 * focus ends in the same place either way: on the Select's trigger, on the input when it is outside
 * the popup, on the trigger when the input is inside the popup, and on the Preview Card's link.
 *
 * Read in a real engine, since only one runs the transition the popup waits for before it leaves.
 */
/* eslint-disable unicorn/max-nested-calls -- a scene is a tree, written as the nested calls it renders */
import type { ReactNode } from 'react'

import { afterEach, describe, expect, inject, it } from 'vitest'
import { userEvent } from 'vitest/browser'

import { Autocomplete } from '../../dist/autocomplete/index.js'
import { Combobox } from '../../dist/combobox/index.js'
import { Select } from '../../dist/select/index.js'
import { FEW_FRAMES, framesLater, isReachedWithin, MAX_FRAMES } from './support/frames.ts'
import { el as h, mount, type Page, stylesheet, tokens, useSheets } from './support/page.ts'
import { open, type Opening, parkPointer, required } from './support/w8-actions.ts'
import { popupCases } from './support/w8-popups.ts'
import { popup, trigger } from './support/w8-scenes.ts'
import { atRest, type Seen, type Watch, watchPopup } from './support/w8-watch.ts'

const BASE_UI = inject('baseUi')

/**
The Base UI from which the Select, Combobox and Autocomplete popups are marked `data-instant`.
 */
const isMarkingLists = BASE_UI !== '1.3.0'

/**
The scene of a popup whose control, the element focus comes back to, is `trigger`.
 */
const sceneOf = (name: string): ReactNode => {
  const popupCase = popupCases.find((candidate) => candidate.name === name)
  if (popupCase === undefined) {
    throw new Error(`no popup case named ${name}`)
  }
  return popupCase.scene()
}

/**
The input inside the popup, behind a trigger that opens it.
 */
const inputInside = (Namespace: typeof Autocomplete | typeof Combobox): ReactNode =>
  h(
    Namespace.Root,
    {},
    h(Namespace.Trigger, { ...trigger, 'aria-label': 'Open' }, 'v'),
    h(
      Namespace.Portal,
      {},
      h(
        Namespace.Positioner,
        {},
        h(
          Namespace.Popup,
          { ...popup, 'aria-label': 'Fruits' },
          h(Namespace.Input, { 'aria-label': 'Fruit' }),
          h(
            Namespace.List,
            {},
            h(Namespace.Item, { value: 'apple' }, 'Apple'),
            h(Namespace.Item, { value: 'banana' }, 'Banana'),
          ),
        ),
      ),
    ),
  )

const selectWithoutFinalFocus = (): ReactNode =>
  h(
    Select.Root,
    { defaultValue: 'a' },
    h(Select.Trigger, trigger, h(Select.Value)),
    h(
      Select.Portal,
      {},
      h(
        Select.Positioner,
        {},
        h(
          Select.Popup,
          { ...popup, finalFocus: false },
          h(Select.List, {}, h(Select.Item, { value: 'a' }, h(Select.ItemText, {}, 'A'))),
        ),
      ),
    ),
  )

const ESCAPE = { keys: '{Escape}', name: 'Escape' }
const PICK = { keys: '{ArrowDown}{Enter}', name: 'picking an option with Enter' }

interface Row {
  readonly closes: readonly { readonly keys: string; readonly name: string }[]
  /**
  Whether the run's Base UI marks these closes instant.
   */
  readonly isInstant: boolean
  readonly name: string
  readonly opening: Opening
  readonly scene: () => ReactNode
}

const rows: readonly Row[] = [
  {
    closes: [ESCAPE, PICK],
    isInstant: isMarkingLists,
    name: 'Select',
    opening: 'Enter',
    scene: () => sceneOf('Select'),
  },
  {
    closes: [ESCAPE, PICK],
    isInstant: isMarkingLists,
    name: 'Combobox (input outside)',
    opening: 'ArrowDown',
    scene: () => sceneOf('Combobox'),
  },
  {
    closes: [ESCAPE, PICK],
    isInstant: isMarkingLists,
    name: 'Autocomplete (input outside)',
    opening: 'ArrowDown',
    scene: () => sceneOf('Autocomplete'),
  },
  {
    closes: [ESCAPE, PICK],
    isInstant: isMarkingLists,
    name: 'Combobox (input inside)',
    opening: 'Enter',
    scene: () => inputInside(Combobox),
  },
  {
    closes: [ESCAPE, PICK],
    isInstant: isMarkingLists,
    name: 'Autocomplete (input inside)',
    opening: 'Enter',
    scene: () => inputInside(Autocomplete),
  },
  {
    closes: [ESCAPE],
    isInstant: true,
    name: 'Preview Card',
    opening: 'Tab',
    scene: () => sceneOf('Preview Card'),
  },
]

const cases = rows.flatMap(({ closes, ...row }) => closes.map((close) => ({ ...row, close })))

describe(`AC-base-ui-overlay-completion-53: focus after a popup closes, at Base UI ${BASE_UI}`, () => {
  let page: Page | undefined
  let removeSheets: (() => void) | undefined
  let watch: Watch | undefined

  afterEach(() => {
    watch?.stop()
    page?.dispose()
    removeSheets?.()
    page = undefined
    removeSheets = undefined
    watch = undefined
  })

  /**
   * Opens the scene's popup, presses the keys that close it, waits for it to be gone, and returns the
   * transitions the close ran. A few more frames pass first, so focus that moves late has moved.
   */
  const closeWith = async (
    scene: ReactNode,
    opening: Opening,
    keys: string,
  ): Promise<readonly Seen[]> => {
    await parkPointer()
    removeSheets = useSheets(tokens, stylesheet)
    const seen = watchPopup()
    watch = seen
    page = mount(scene)
    await open(opening)
    const followed = seen.track(await atRest())
    await userEvent.keyboard(keys)
    const isGone = await isReachedWithin(() => followed.goneFrame() !== undefined, MAX_FRAMES)
    expect(isGone, 'the popup left the page').toBe(true)
    await framesLater(FEW_FRAMES)
    const [ending] = seen.of('data-ending-style', true)
    expect(ending, 'data-ending-style was set').toBeDefined()
    return ending!.animations
  }

  it.each(cases)(
    'AC-base-ui-overlay-completion-53: $name, closed by $close.name, leaves focus on its control',
    async ({ close, isInstant, opening, scene }) => {
      const transitions = await closeWith(scene(), opening, close.keys)
      expect(document.activeElement).toBe(required('trigger'))
      expect(transitions.map(({ kind, property }) => [kind, property])).toEqual(
        isInstant ? [] : [['CSSTransition', 'opacity']],
      )
    },
  )

  it('AC-base-ui-overlay-completion-53: a Select popup given finalFocus={false} leaves focus off the trigger (control)', async () => {
    await closeWith(selectWithoutFinalFocus(), 'Enter', ESCAPE.keys)
    expect(document.activeElement).not.toBe(required('trigger'))
  })
})
