/**
 * The Password Field, which Base UI added in 1.10.0 as a preview: rendered through the wrapper and
 * bare at the runs whose Base UI has it. At the floor it does not exist, and only the wrapper of
 * this one component fails to load there.
 */
import { createElement, createRef, type ReactElement } from 'react'
import { afterAll, afterEach, describe, expect, it } from 'vitest'

import type { Props, Source } from '../support/scenes.ts'

import { describeDocument, parityViolations, partsNamed } from '../support/dom.ts'
import { describeAtRest, naveClassesOf } from '../support/feedback-render.ts'
import { cleanup, render, user } from '../support/react.ts'
import { copyParityViolations } from '../support/registry/render-parity.ts'
import { prepareCopies, removeScratchDirectories } from '../support/registry/render-prepare.ts'
import { partOf, scenes } from '../support/scenes.ts'
import { loadBare, loadNave } from '../support/sources.ts'
import { runMinor } from '../support/w6-minors.ts'

const bare = await loadBare()
const nave = await loadNave()

const isAtFloor = runMinor().version === '1.3.0'

afterEach(cleanup)
afterAll(removeScratchDirectories)

const TOP = 'PasswordFieldPreview'

const CLASSES: Readonly<Record<string, string>> = {
  [`${TOP}.Group`]: 'nave-base-ui-number-field-group',
  [`${TOP}.Input`]: 'nave-base-ui-number-field-input',
  [`${TOP}.Toggle`]: 'nave-base-ui-combobox-trigger',
}
const STYLED = Object.keys(CLASSES)

const fieldOf = (source: Source, props: Record<string, Props> = {}): ReactElement => {
  const scene = scenes['password-field']
  if (scene === undefined) throw new Error('no scene for password-field')
  return scene.render(source, { props })
}

const invalidFieldOf = (source: Source): ReactElement =>
  createElement(partOf(source, 'field', 'Root'), { invalid: true }, fieldOf(source))

const STATES: Readonly<Record<string, (source: Source) => ReactElement>> = {
  'at rest': (source) => fieldOf(source),
  revealed: (source) => fieldOf(source, { [`${TOP}.Root`]: { defaultRevealed: true } }),
  disabled: (source) => fieldOf(source, { [`${TOP}.Root`]: { disabled: true } }),
  'with only the toggle disabled': (source) =>
    fieldOf(source, { [`${TOP}.Toggle`]: { disabled: true } }),
  'in an invalid Field': (source) => invalidFieldOf(source),
}

const only = (part: string): HTMLElement => {
  const [element, ...rest] = partsNamed(part)
  if (element === undefined || rest.length > 0) {
    throw new Error(`${part} renders ${element === undefined ? 'nothing' : 'more than once'}`)
  }
  return element
}

const classesByPart = (): Record<string, string[]> =>
  Object.fromEntries(STYLED.map((part) => [part, naveClassesOf(only(part))]))

/**
The classes Base UI itself puts on the input.
 */
const ofBaseUi = (): string[] =>
  [...only(`${TOP}.Input`).classList].filter((name) => name.startsWith('base-ui-'))

const classOfState = ({ revealed }: { revealed: boolean }): string =>
  revealed ? 'shown' : 'hidden'

describe.runIf(isAtFloor)('at the floor, which has no Password Field', () => {
  it('fails for this component alone', () => {
    expect(() => nave('password-field')).toThrow(
      /no component for the subpath password-field: "\.\/password-field" is not exported/,
    )
    expect(nave('number-field')).toBeDefined()
  })
})

/**
The registry's copies, written and loaded once for the file.
 */
const prepared = (() => {
  let made: ReturnType<typeof prepareCopies> | undefined
  return () => (made ??= prepareCopies(['field', 'password-field'], bare))
})()

describe.skipIf(isAtFloor)('the Password Field through the wrapper', () => {
  for (const [state, build] of Object.entries(STATES)) {
    it(`${state}: renders Base UI's document, with Nave's class on the group, the input and the toggle`, async () => {
      await render(build(bare))
      const expected = describeDocument()
      await render(build(nave))
      expect(parityViolations(expected, describeDocument())).toEqual([])
      expect(expected.length).toBeGreaterThan(3)
      expect(classesByPart()).toEqual(
        Object.fromEntries(Object.entries(CLASSES).map(([part, name]) => [part, [name]])),
      )
      expect(naveClassesOf(only(`${TOP}.ToggleIndicator`))).toEqual([])
    })
  }

  it("keeps the class Base UI puts on the input, which hides the browser's own reveal button", async () => {
    await render(fieldOf(bare))
    const expected = ofBaseUi()
    expect(expected).toHaveLength(1)
    await render(fieldOf(nave))
    expect(ofBaseUi()).toEqual(expected)
  })

  it.each(STYLED)(
    '%s keeps a className, as a string and as a function of the state',
    async (part) => {
      await render(fieldOf(nave, { [part]: { className: 'mine' } }))
      expect([...only(part).classList]).toEqual(expect.arrayContaining(['mine', CLASSES[part]]))
      await render(
        fieldOf(nave, {
          [`${TOP}.Root`]: { defaultRevealed: true },
          [part]: { className: classOfState },
        }),
      )
      expect([...only(part).classList]).toEqual(expect.arrayContaining(['shown', CLASSES[part]]))
    },
  )

  it.each([...STYLED, `${TOP}.ToggleIndicator`])('%s forwards its ref', async (part) => {
    const ref = createRef<HTMLElement>()
    await render(fieldOf(nave, { [part]: { ref } }))
    expect(ref.current).toBe(only(part))
  })

  it('shows and hides the password from the toggle, whose classes do not change', async () => {
    await render(fieldOf(nave))
    const before = classesByPart()
    expect(only(`${TOP}.Input`).getAttribute('type')).toBe('password')
    await user().click(only(`${TOP}.Toggle`))
    expect(only(`${TOP}.Input`).getAttribute('type')).toBe('text')
    expect(only(`${TOP}.Toggle`).getAttribute('aria-pressed')).toBe('true')
    expect(classesByPart()).toEqual(before)
  })

  it('carries what the stylesheet keys its invalid and disabled states on', async () => {
    const isInvalid = (): boolean => only(`${TOP}.Group`).matches(':has(> [aria-invalid="true"])')
    await render(fieldOf(nave))
    expect(isInvalid()).toBe(false)
    expect(only(`${TOP}.Group`).dataset).not.toHaveProperty('disabled')
    await render(invalidFieldOf(nave))
    expect(isInvalid()).toBe(true)
    await render(fieldOf(nave, { [`${TOP}.Input`]: { 'aria-invalid': true } }))
    expect(isInvalid()).toBe(true)
    await render(fieldOf(nave, { [`${TOP}.Root`]: { disabled: true } }))
    expect(only(`${TOP}.Group`).dataset).toHaveProperty('disabled')
    expect(only(`${TOP}.Toggle`).matches(':disabled')).toBe(true)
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

  it.each([...STYLED, `${TOP}.ToggleIndicator`])(
    "%s forwards its ref through the registry's copy",
    async (part) => {
      const { copies } = await prepared()
      const ofPackage = createRef<HTMLElement>()
      await render(fieldOf(nave, { [part]: { ref: ofPackage } }))
      const tag = ofPackage.current?.tagName
      const ref = createRef<HTMLElement>()
      await render(fieldOf(copies, { [part]: { ref } }))
      expect(ref.current).toBe(only(part))
      expect(ref.current?.tagName).toBe(tag)
    },
  )
})
