/**
 * The Listbox, which Base UI added in 1.10.0 as a preview: rendered through the wrapper and bare at
 * the runs whose Base UI has it. At the floor it does not exist, and only the wrapper of this one
 * component fails to load there.
 */
import { createRef, type ReactElement } from 'react'
import { afterAll, afterEach, describe, expect, it } from 'vitest'

import type { Props, Source } from '../support/scenes.ts'

import { describeDocument, parityViolations, partsNamed } from '../support/dom.ts'
import { describeAtRest, naveClassesOf } from '../support/feedback-render.ts'
import { cleanup, render, user } from '../support/react.ts'
import { copyParityViolations } from '../support/registry/render-parity.ts'
import { preparedOnce, removeScratchDirectories } from '../support/registry/render-prepare.ts'
import { recordCarried, unrecordedPairs } from '../support/row-pairs.ts'
import { scenes } from '../support/scenes.ts'
import { loadBare, loadNave } from '../support/sources.ts'
import { LISTBOX_PAIRS } from '../support/vocabulary-pairs.ts'
import { runMinor } from '../support/w6-minors.ts'

const bare = await loadBare()
const nave = await loadNave()

const isAtFloor = runMinor().version === '1.3.0'

afterEach(cleanup)
afterAll(removeScratchDirectories)

const TOP = 'ListboxPreview'

const CLASSES: Readonly<Record<string, readonly string[]>> = {
  [`${TOP}.GroupLabel`]: ['nave-base-ui-group-label'],
  [`${TOP}.Item`]: [
    'nave-base-ui-item',
    'nave-base-ui-item-highlight',
    'nave-base-ui-selectable-item',
  ],
  [`${TOP}.ItemIndicator`]: ['nave-base-ui-item-indicator', 'nave-base-ui-selected-item-indicator'],
  [`${TOP}.Label`]: ['nave-base-ui-label', 'nave-base-ui-listbox-label'],
  [`${TOP}.List`]: ['nave-base-ui-listbox'],
}
const STYLED = Object.keys(CLASSES)
// Every part that renders an element: Root renders none.
const WITH_ELEMENT = [...STYLED, `${TOP}.Group`]
const prepared = preparedOnce(['listbox'], bare)

const NOTHING_SELECTED = 'with nothing selected'
/**
The parts a state renders: an item that is not selected has no indicator.
 */
const styledIn = (state: string): string[] =>
  STYLED.filter((part) => state !== NOTHING_SELECTED || part !== `${TOP}.ItemIndicator`)

const listOf = (source: Source, props: Record<string, Props> = {}): ReactElement => {
  const scene = scenes.listbox
  if (scene === undefined) throw new Error('no scene for listbox')
  return scene.render(source, { props })
}

const STATES: Readonly<Record<string, (source: Source) => ReactElement>> = {
  'at rest': (source) => listOf(source),
  [NOTHING_SELECTED]: (source) => listOf(source, { [`${TOP}.Root`]: { defaultValue: undefined } }),
  disabled: (source) => listOf(source, { [`${TOP}.Root`]: { disabled: true } }),
  'with its items disabled': (source) => listOf(source, { [`${TOP}.Item`]: { disabled: true } }),
  horizontal: (source) => listOf(source, { [`${TOP}.Root`]: { orientation: 'horizontal' } }),
  'taking more than one': (source) =>
    listOf(source, { [`${TOP}.Root`]: { defaultValue: ['one'], multiple: true } }),
}

const only = (part: string): HTMLElement => {
  const [element, ...rest] = partsNamed(part)
  if (element === undefined || rest.length > 0) {
    throw new Error(`${part} renders ${element === undefined ? 'nothing' : 'more than once'}`)
  }
  return element
}

const classesOf = (parts: readonly string[]): Record<string, string[]> =>
  Object.fromEntries(parts.map((part) => [part, naveClassesOf(only(part))]))

const classOfState = ({ disabled }: { disabled?: boolean }): string =>
  disabled === true ? 'off' : 'on'

describe.runIf(isAtFloor)('at the floor, which has no Listbox', () => {
  it('fails for this component alone', () => {
    expect(() => nave('listbox')).toThrow('no component for the subpath listbox')
    expect(nave('select')).toBeDefined()
  })
})

describe.skipIf(isAtFloor)('the Listbox through the wrapper', () => {
  for (const [state, build] of Object.entries(STATES)) {
    it(`${state}: renders Base UI's document, with Nave's classes on the parts it styles`, async () => {
      await render(build(bare))
      const expected = describeDocument()
      await render(build(nave))
      expect(parityViolations(expected, describeDocument())).toEqual([])
      expect(expected.length).toBeGreaterThan(4)
      const styled = styledIn(state)
      expect(classesOf(styled)).toEqual(
        Object.fromEntries(styled.map((part) => [part, CLASSES[part]])),
      )
      expect(naveClassesOf(only(`${TOP}.Group`))).toEqual([])
    })
  }

  it.each(STYLED)(
    '%s keeps a className, as a string and as a function of the state',
    async (part) => {
      await render(listOf(nave, { [part]: { className: 'mine' } }))
      expect([...only(part).classList]).toEqual(
        expect.arrayContaining(['mine', ...(CLASSES[part] ?? [])]),
      )
      await render(listOf(nave, { [part]: { className: classOfState } }))
      expect([...only(part).classList]).toEqual(
        expect.arrayContaining(['on', ...(CLASSES[part] ?? [])]),
      )
    },
  )

  it.each(WITH_ELEMENT)('%s forwards its ref', async (part) => {
    const ref = createRef<HTMLElement>()
    await render(listOf(nave, { [part]: { ref } }))
    expect(ref.current).toBe(only(part))
  })

  it('selects the item that is clicked, and shows its indicator', async () => {
    await render(listOf(nave, { [`${TOP}.Root`]: { defaultValue: undefined } }))
    expect(partsNamed(`${TOP}.ItemIndicator`)).toEqual([])
    await user().click(only(`${TOP}.Item`))
    expect(only(`${TOP}.Item`).getAttribute('aria-selected')).toBe('true')
    expect(only(`${TOP}.ItemIndicator`)).toBeDefined()
  })

  it('carries what the stylesheet keys its states on', async () => {
    await render(listOf(nave))
    expect(only(`${TOP}.List`).dataset.orientation).toBe('vertical')
    expect(only(`${TOP}.List`).getAttribute('aria-disabled')).toBeNull()
    await user().tab()
    expect(document.activeElement).toBe(only(`${TOP}.Item`))
    expect(only(`${TOP}.Item`).dataset).toHaveProperty('highlighted')
    await render(listOf(nave, { [`${TOP}.Root`]: { disabled: true, orientation: 'horizontal' } }))
    expect(only(`${TOP}.List`).dataset.orientation).toBe('horizontal')
    expect(only(`${TOP}.List`).getAttribute('aria-disabled')).toBe('true')
    recordCarried(only(`${TOP}.List`), 'data-orientation', 'horizontal')
    recordCarried(only(`${TOP}.List`), 'aria-disabled', 'true')
    expect(only(`${TOP}.Item`).getAttribute('aria-disabled')).toBe('true')
  })

  it("renders the package's document from the registry's copy", async () => {
    const { atomOfToken, copies } = await prepared()
    for (const build of Object.values(STATES)) {
      await render(build(nave))
      const expected = await describeAtRest()
      await render(build(copies))
      expect(copyParityViolations(expected, await describeAtRest(), atomOfToken)).toEqual([])
    }
  })

  it.each(WITH_ELEMENT)("%s forwards its ref through the registry's copy", async (part) => {
    const { copies } = await prepared()
    const ofPackage = createRef<HTMLElement>()
    await render(listOf(nave, { [part]: { ref: ofPackage } }))
    const tag = ofPackage.current?.tagName
    const ref = createRef<HTMLElement>()
    await render(listOf(copies, { [part]: { ref } }))
    expect(ref.current).toBe(only(part))
    expect(ref.current?.tagName).toBe(tag)
  })

  it('has a row for every attribute the stylesheet reads off the list', () => {
    expect(unrecordedPairs(LISTBOX_PAIRS)).toEqual([])
  })
})
