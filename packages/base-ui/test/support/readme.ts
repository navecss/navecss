/**
 * Reading the package's README the way its instruments need it: the prose apart from the fences,
 * the fences with their language, and the sentences the README must carry byte for byte.
 */
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import path from 'node:path'

import { PACKAGE_DIR } from './stylesheet.ts'

export const README_PATH = path.join(PACKAGE_DIR, 'README.md')

export const readReadme = (): string => readFileSync(README_PATH, 'utf8')

export interface Fence {
  readonly body: string
  readonly language: string
}

const FENCE = /^```([\w-]*)\n([\s\S]*?)\n```$/gm

/**
Every fenced block of a markdown text, in order.
 */
export const fencesOf = (markdown: string): Fence[] =>
  markdown
    .matchAll(FENCE)
    .map((match) => ({ body: match[2] ?? '', language: match[1] ?? '' }))
    .toArray()

/**
The text with every fenced block removed.
 */
export const proseOf = (markdown: string): string => markdown.replaceAll(FENCE, '')

export interface FixedSentence {
  /**
  The sentence's UTF-8 length in bytes.
   */
  readonly bytes: number
  readonly name: string
  /**
  The first sixteen hex digits of the sentence's sha256.
   */
  readonly prefix: string
  readonly text: string
}

/**
The sentences the README carries as written, markdown source and no trailing newline: those of the
first release, the one on focus inside the filtering parts of the Menu and the Select, the two
paragraphs on lengths that follow the root font size, the two on what else a Select's popup holds,
the two on naming the Password Field's toggle, and the Listbox's on what shows its selection and on `Field` and forms. The reduced-motion sentence
is not among them: the combined package's README carries the one that lists its own transitions too
(`w9-sentences.ts`).
 */
export const FIXED_SENTENCES: readonly FixedSentence[] = [
  {
    bytes: 552,
    name: 'disclosure panel',
    prefix: '7a49152ecef249a0',
    text: "The Accordion and Collapsible panels set `overflow: hidden` so their height can animate, which also clips anything drawn outside the panel's box, focus rings included. Each panel insets its content by enough for Nave's focus ring: at both sides, above its first element and below its last. That inset reaches elements only, so a panel that starts or ends with bare text gets none there, and your own margins on those elements replace it. Keep at least the width plus the offset of your focus ring clear around any focusable element at the panel's edge.",
  },
  {
    bytes: 289,
    name: 'bare popup focus',
    prefix: '5132acedc194bdf5',
    text: "When nothing inside a popup can take focus, Base UI focuses the popup itself and the browser draws its focus ring around the panel. This package leaves that ring alone. Removing it with `outline: 0`, as Base UI's own demos do, leaves a keyboard user with no visible sign of where focus is.",
  },
  {
    bytes: 92,
    name: 'non-affiliation',
    prefix: 'a313971c2b1f3356',
    text: 'This package is not affiliated with, endorsed by or sponsored by MUI or the Base UI project.',
  },
  {
    bytes: 232,
    name: 'Menu.LinkItem',
    prefix: '619502370e20f8f3',
    text: 'In Base UI 1.8.0, 1.9.0 and 1.10.0, `Menu.LinkItem` has no disabled state: a `disabled` prop reaches the `<a>` as a plain attribute, the link still activates, and it does not take the disabled colour Nave gives the other menu items.',
  },
  {
    bytes: 244,
    name: 'filtering parts focus',
    prefix: '5075387e562cfb8c',
    text: 'With them, keyboard focus does not move to the items, so Nave draws no ring on the item that Enter will choose, only a faint background that disappears in forced colours. Give that item an outline or border of your own, on `[data-highlighted]`.',
  },
  {
    bytes: 1049,
    name: 'spacing limits',
    prefix: '89de0aa1e9cf234d',
    text: "Two of Nave's rules put a limit on a spacing token. Where a focus ring needs room beside a control, the gap or padding is at least 4px, and at least 6px inside a list popup, however low you set `--nave-spacing-control-xs` or `--nave-spacing-control-sm`. On a narrow window, a dialog's padding and its distance from the window's edge stop at 24px, or at 6% of the window's width if that is more, however high you set `--nave-spacing-content-lg`. To go past either limit, use a `className`. Both limits need a length with a unit: a bare `0` or `20` removes the gaps and padding, and a dialog's maximum width, so write `0px` or `20px`. In a Select with only a `Select.List` and its scroll arrows in the popup, the popup's padding is on the list: set `padding: 0` on the `Select.Popup` and your own padding on the `Select.List`, and make it `max(6px, 0.375rem)` or more, or the focus ring can be cut off. In a [copy from the registry](#copy-a-component-into-your-project), change both in the copy's `.module.css`: a class of your own does not win there.",
  },
  {
    bytes: 220,
    name: 'select popup header',
    prefix: 'f7d903a7d41622c9',
    text: 'Put nothing else in that popup, such as a header or a search field: it would go under an arrow. With a header, the scroll arrow can cover the item the keyboard moves to. If you need a header, leave out the scroll arrows.',
  },
  {
    bytes: 101,
    name: 'select list room',
    prefix: 'a73d50811bb18cbb',
    text: "Nave does not make the room that an item's focus ring needs, and part of the ring can be cut off, if:",
  },
  {
    bytes: 426,
    name: 'sizes follow the root',
    prefix: 'f1134e82a7c8cc44',
    text: "Sizes follow the page's root font size: text, controls, spacing, corners, borders, the focus ring and a popup's arrow. A `sideOffset` you pass is in pixels and does not, so at a large root an arrow needs a larger one to stay clear of its trigger. If your page sets `html { font-size: 62.5% }`, see [Sizes follow the root font size](https://github.com/navecss/navecss/tree/main/packages/tokens#sizes-follow-the-root-font-size).",
  },
  {
    bytes: 531,
    name: 'mark icon',
    prefix: 'fb63f0a4b7e8aaa6',
    text: "You can leave the indicator empty: Nave draws a tick, or a dot for a radio item, in the text's colour. In the Select, the Combobox and the [Listbox](#listbox) this takes the place of the character ✔️ that Base UI puts there, which many systems draw as an emoji. What you put in the indicator replaces Nave's mark. Draw an icon of your own in `currentColor`, so that it follows the text too. The room is as wide as `--nave-size-icon-sm`, 1rem, plus the gap after it, `--nave-spacing-control-sm`; make your mark fit in that 1rem.",
  },
  {
    bytes: 282,
    name: 'item background ring',
    prefix: 'c8655d94b41e4ac4',
    text: 'That background can cover the edge of the focus ring on the item before it. Give the focused item `position: relative` and `z-index: 1` with a class of your own: on `:focus-visible`, or on `[data-highlighted]` for a `Combobox.Item`. In a menu, put that class on the plain items too.',
  },
  {
    bytes: 388,
    name: 'items without an indicator',
    prefix: '1bd4ddf7f9b15ccd',
    text: "If your items have no indicator, or you place it yourself (in a Combobox grid, say, where the room pushes each cell's content off centre), take the room out with a class of your own on the items. Without an indicator, show what is selected in another way, and not by colour alone. On a `Combobox.Item`, hide `::after` only: its `::before` is the ring on the option that Enter will choose:",
  },
  {
    bytes: 210,
    name: 'password toggle name',
    prefix: '4bd6e48526448862',
    text: "The toggle is as wide as an icon, so give it an icon and put its name in `aria-label`, in the user's language. Base UI marks the toggle as pressed while the password shows, so keep the same name in both states.",
  },
  {
    bytes: 126,
    name: 'listbox selection mark',
    prefix: 'ef81e84124a9f32e',
    text: 'Nave gives a selected item no look of its own, so put a `Listbox.ItemIndicator` in every item: it is what shows the selection.',
  },
  {
    bytes: 373,
    name: 'listbox and Field',
    prefix: 'e1d299bbbc147687',
    text: "Base UI's Listbox does not work with `Field`, and a form does not send its value. Inside a `Field.Root`, the field's label does not name the list, and the field's disabled and invalid states do not reach it. Name the list with `Listbox.Label`, or with `aria-label` on `Listbox.List`, and disable it with `disabled` on `Listbox.Root`. For a choice in a form, use the Select.",
  },
]

/**
A sentence once in the README and since withdrawn: it described a wrapper element this package does not
have, and it must not come back.
 */
export const WITHDRAWN = {
  bytes: 427,
  prefix: 'c9916c5d1e6d6aab',
  text: "`baseUiAccordionPanel` and `baseUiCollapsiblePanel` set `overflow: hidden` so the panel's height can animate, which also clips anything drawn outside the panel's box, focus rings included. Put `baseUiDisclosureContent` on a wrapper inside the panel: its padding keeps the ring `focusRing` draws inside the clipped area. If you use a wrapper of your own, give it at least the width plus the offset of your focus ring as padding.",
} as const

/**
The one fixed sentence that is not a sentence about this package.
 */
export const PROMISE_SENTENCE = 'Nave promises its values, not their semantics.'

export const sha256 = (text: string): string => createHash('sha256').update(text).digest('hex')
