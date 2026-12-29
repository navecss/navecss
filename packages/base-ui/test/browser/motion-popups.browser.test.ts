/**
 * AC-base-ui-overlay-completion-17, second scenario: each of the ten popups that take a motion class
 * fades out over `motion.duration.fast` on the accelerate easing and unmounts when that transition
 * finishes, and at rest carries no opacity, transform, scale or translate. A `-popup-motion` popup
 * runs no transition for a change Base UI marks `data-instant`: an Escape close, an opening from the
 * keyboard or by focus, a pick with Enter, and a click outside or a Tab away from a Preview Card
 * that focus opened. A Select popup opened by a click, and a Combobox or Autocomplete popup opened
 * by a click or by typing, fades in. All three fade out on a pick with a pointer and on Tab. A
 * Preview Card opened by hover fades in too. A Context Menu opened by a right click is marked, so
 * it does not. The control is the fading close with the `-popup-motion` and `-popup-fade` rules
 * taken out of the stylesheet, as a build without the signature would have it: nothing animates and
 * the popup is gone within a few frames.
 *
 * Read in a real engine, since only one runs a transition and reports it through `getAnimations()`.
 */
import { type ReactNode, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'

import type { Scene } from './support/w8-scenes.ts'

import { FEW_FRAMES, isReachedWithin, MAX_FRAMES } from './support/frames.ts'
import {
  emulateReducedMotion,
  el as h,
  mount,
  type Page,
  stylesheet,
  tokens,
  useSheets,
} from './support/page.ts'
import { closeBy, open, parkPointer, required } from './support/w8-actions.ts'
import { popupCases } from './support/w8-popups.ts'
import { tokenEasing, tokenMilliseconds } from './support/w8-tokens.ts'
import {
  appears,
  atRest,
  framesAfterFinish,
  type Moment,
  type Tracked,
  type Watch,
  watchPopup,
} from './support/w8-watch.ts'

/**
 * A scene whose Root is controlled by a button that is not its trigger, so the popup opens from
 * state and not from a click on its trigger.
 */
const Controlled = ({ scene }: { readonly scene: Scene }): ReactNode => {
  const [isOpen, setIsOpen] = useState(false)
  return h(
    'div',
    {},
    h(
      'button',
      {
        'data-testid': 'toggle',
        onClick: () => {
          setIsOpen((current) => !current)
        },
      },
      'Toggle',
    ),
    scene({ onOpenChange: setIsOpen, open: isOpen }),
  )
}

/**
The one transition a fade runs: opacity, for the fast duration, on the easing named.
 */
const opacityFade = (easing: 'accelerate' | 'decelerate'): Moment['animations'] => [
  {
    duration: tokenMilliseconds('--nave-motion-duration-fast'),
    easing: tokenEasing(`--nave-motion-easing-${easing}`),
    kind: 'CSSTransition',
    property: 'opacity',
  },
]

/**
Reads the mark and the transitions a popup had when it started to fade in.
 */
const openingOf = (seen: Watch): Pick<Moment, 'animations' | 'instant'> | undefined => {
  const [starting] = seen.of('data-starting-style', false)
  return starting && { animations: starting.animations, instant: starting.instant }
}

/**
Picks the last option of the open popup with a pointer click.
 */
const clickLastOption = async (): Promise<void> => {
  const last = [...document.querySelectorAll<HTMLElement>('[role="option"]')].at(-1)
  expect(last, 'the popup has an option').toBeDefined()
  await userEvent.click(last!)
}

const FADE_CLASSES = ['.nave-base-ui-popup-motion', '.nave-base-ui-popup-fade']

/**
 * The stylesheet of a build without the signature: the two selectors name nothing any more, so no
 * popup class sets a transition. Each selector is checked to have been there to remove.
 */
const withoutPopupFade = (): string => {
  let sheet = stylesheet
  for (const selector of FADE_CLASSES) {
    expect(sheet.split(selector).length - 1, `${selector} in the built stylesheet`).toBeGreaterThan(
      0,
    )
    sheet = sheet.split(selector).join(`${selector}-removed`)
  }
  return sheet
}

interface Closing {
  readonly animations: Moment['animations']
  readonly duration: string
  /**
  How many frames after it started to close the popup left the page.
   */
  readonly framesToLeave: number
  readonly instant: string | undefined
}

/**
Reads the popup at the moment it starts to close, then waits for it to leave the page.
 */
const closingOf = async (seen: Watch, followed: Tracked): Promise<Closing> => {
  const [ending] = seen.of('data-ending-style', true)
  await isReachedWithin(() => followed.goneFrame() !== undefined, MAX_FRAMES)
  const goneFrame = followed.goneFrame()
  if (ending === undefined || goneFrame === undefined) {
    throw new Error(`the popup never ${ending === undefined ? 'started closing' : 'left the page'}`)
  }
  const { animations, duration, frame, instant } = ending
  return { animations, duration, framesToLeave: goneFrame - frame, instant }
}

describe.each(popupCases)('AC-base-ui-overlay-completion-17: the $name popup', (popupCase) => {
  let page: Page | undefined
  let removeSheets: (() => void) | undefined
  let watch: Watch | undefined

  // A scene mounted under a pointer the last test left there is already hovered.
  beforeEach(async () => {
    await parkPointer()
  })

  afterEach(async () => {
    watch?.stop()
    page?.dispose()
    removeSheets?.()
    page = undefined
    removeSheets = undefined
    watch = undefined
    await emulateReducedMotion('no-preference')
  })

  const start = (sheet: string, scene = popupCase.scene()): Watch => {
    removeSheets = useSheets(tokens, sheet)
    watch = watchPopup()
    page = mount(scene)
    return watch
  }

  it('AC-base-ui-overlay-completion-17: it carries its motion class', async () => {
    start(stylesheet)
    const popup = await open(popupCase.opening)
    expect(popup.classList.contains(`nave-base-ui-${popupCase.motion}`)).toBe(true)
  })

  it('AC-base-ui-overlay-completion-17: it opens on the decelerate easing, and fades out in one opacity transition of the fast duration on the accelerate easing', async () => {
    const seen = start(stylesheet)
    await open(popupCase.opening)
    const popup = await atRest()
    const followed = seen.track(popup)
    await closeBy(popupCase.closes)
    const [ending] = seen.of('data-ending-style', true)
    expect(ending, 'data-ending-style was set').toBeDefined()
    expect(ending?.animations).toEqual(opacityFade('accelerate'))
    const [starting] = seen.of('data-starting-style', false)
    expect(starting, 'data-starting-style was removed').toBeDefined()
    expect(starting?.easing, 'the easing while opening').toBe(
      tokenEasing('--nave-motion-easing-decelerate'),
    )
    const isOpensInstantly = popupCase.motion === 'popup-motion' && starting?.instant !== undefined
    expect(starting?.animations, 'the transitions that open runs').toEqual(
      isOpensInstantly ? [] : opacityFade('decelerate'),
    )
    await isReachedWithin(() => followed.goneFrame() !== undefined, MAX_FRAMES)
    const after = framesAfterFinish(ending!, followed)
    expect(after, 'the transition finished and the popup left the page').toBeDefined()
    expect(after, 'not before the transition ended').toBeGreaterThanOrEqual(0)
    expect(after, 'within a few frames of the transition ending').toBeLessThanOrEqual(FEW_FRAMES)
  })

  it.runIf(popupCase.motion === 'popup-motion')(
    'AC-base-ui-overlay-completion-17: opened without a click it fades in on the decelerate easing, in one opacity transition of the fast duration',
    async () => {
      const seen = start(stylesheet, h(Controlled, { scene: popupCase.scene }))
      await userEvent.click(required('toggle'))
      await appears()
      await atRest()
      expect(openingOf(seen)).toEqual({
        animations: opacityFade('decelerate'),
        instant: undefined,
      })
    },
  )

  it.runIf(popupCase.dismissesInstantly)(
    'AC-base-ui-overlay-completion-17: an Escape close has data-instant "dismiss" and computes a transition-duration of 0s',
    async () => {
      const seen = start(stylesheet)
      await open(popupCase.opening)
      const popup = await atRest()
      const followed = seen.track(popup)
      await userEvent.keyboard('{Escape}')
      const dismissed = seen.moments.find((moment) => moment.instant === 'dismiss')
      expect(dismissed, 'data-instant was set to dismiss').toBeDefined()
      expect(dismissed?.duration).toBe('0s')
      expect(dismissed?.animations, 'the close runs no transition').toEqual([])
      await isReachedWithin(() => followed.goneFrame() !== undefined, MAX_FRAMES)
      expect(followed.goneFrame(), 'the popup left the page').toBeDefined()
      expect(
        followed.goneFrame()! - dismissed!.frame,
        'within a few frames of the dismiss',
      ).toBeLessThanOrEqual(FEW_FRAMES)
    },
  )

  it.runIf(popupCase.marked !== undefined)(
    'AC-base-ui-overlay-completion-17: opened from the keyboard or by focus it carries the mark and runs no transition when data-starting-style is removed',
    async () => {
      const { instant, opening } = popupCase.marked!
      const seen = start(stylesheet)
      await open(opening)
      await atRest()
      const [starting] = seen.of('data-starting-style', false)
      expect(starting, 'data-starting-style was removed').toBeDefined()
      expect(starting?.instant).toBe(instant)
      expect(starting?.duration).toBe('0s')
      expect(starting?.animations, 'the opening runs no transition').toEqual([])
    },
  )

  it.runIf(popupCase.pointed !== undefined)(
    'AC-base-ui-overlay-completion-17: opened by a pointer it has no data-instant and fades in on the decelerate easing',
    async () => {
      const { opening, root } = popupCase.pointed!
      const seen = start(stylesheet, popupCase.scene(root))
      await open(opening)
      await atRest()
      expect(openingOf(seen)).toEqual({
        animations: opacityFade('decelerate'),
        instant: undefined,
      })
    },
  )

  it.runIf(popupCase.typed !== undefined)(
    'AC-base-ui-overlay-completion-17: opened by typing it has no data-instant and fades in on the decelerate easing',
    async () => {
      const seen = start(stylesheet)
      required('trigger').focus()
      await userEvent.keyboard(popupCase.typed!)
      await atRest()
      expect(openingOf(seen)).toEqual({
        animations: opacityFade('decelerate'),
        instant: undefined,
      })
    },
  )

  it.runIf(popupCase.picks !== undefined)(
    'AC-base-ui-overlay-completion-17: picking an option with Enter closes it with data-instant "click" and no transition',
    async () => {
      const seen = start(stylesheet)
      await open(popupCase.opening)
      const followed = seen.track(await atRest())
      await userEvent.keyboard(popupCase.picks!)
      const { framesToLeave, ...closing } = await closingOf(seen, followed)
      expect(closing).toEqual({ animations: [], duration: '0s', instant: 'click' })
      expect(framesToLeave, 'within a few frames').toBeLessThanOrEqual(FEW_FRAMES)
    },
  )

  it.runIf(popupCase.picks !== undefined).each([
    { close: clickLastOption, how: 'picking an option with a pointer' },
    { close: () => userEvent.tab(), how: 'Tab' },
  ])(
    'AC-base-ui-overlay-completion-17: $how closes it with no data-instant, fading out on the accelerate easing',
    async ({ close }) => {
      const seen = start(stylesheet)
      await open(popupCase.opening)
      const followed = seen.track(await atRest())
      await close()
      const { animations, instant } = await closingOf(seen, followed)
      expect(instant).toBeUndefined()
      expect(animations).toEqual(opacityFade('accelerate'))
    },
  )

  it.runIf(popupCase.marked?.instant === 'focus').each([
    { close: () => closeBy('outside'), how: 'a click outside' },
    { close: () => userEvent.tab(), how: 'Tab' },
  ])(
    'AC-base-ui-overlay-completion-17: opened by focus, $how closes it with data-instant "focus" and no transition',
    async ({ close }) => {
      const seen = start(stylesheet)
      await open(popupCase.marked!.opening)
      const followed = seen.track(await atRest())
      await close()
      const { framesToLeave, ...closing } = await closingOf(seen, followed)
      expect(closing).toEqual({ animations: [], duration: '0s', instant: 'focus' })
      expect(framesToLeave, 'within a few frames').toBeLessThanOrEqual(FEW_FRAMES)
    },
  )

  it('AC-base-ui-overlay-completion-17: at rest it computes opacity 1 and no transform, scale or translate', async () => {
    start(stylesheet)
    await open(popupCase.opening)
    const popup = await atRest()
    const style = getComputedStyle(popup)
    expect({
      opacity: style.opacity,
      scale: style.scale,
      transform: style.transform,
      translate: style.translate,
    }).toEqual({ opacity: '1', scale: 'none', transform: 'none', translate: 'none' })
  })

  it('AC-base-ui-overlay-completion-17: without the signature the same close runs no animation and unmounts within a few frames (control)', async () => {
    const seen = start(withoutPopupFade())
    await open(popupCase.opening)
    const popup = await atRest()
    const followed = seen.track(popup)
    await closeBy(popupCase.closes)
    const [ending] = seen.of('data-ending-style', true)
    expect(ending, 'data-ending-style was set').toBeDefined()
    expect(ending?.animations, 'no animation runs').toEqual([])
    expect(ending?.duration).toBe('0s')
    const isGone = await isReachedWithin(() => followed.goneFrame() !== undefined, MAX_FRAMES)
    expect(isGone, 'the popup left the page').toBe(true)
    // Counted in frames: how long a frame takes is the machine's, how many pass is the page's.
    expect(followed.goneFrame()! - ending!.frame, 'within a few frames').toBeLessThanOrEqual(
      FEW_FRAMES,
    )
  })
})
