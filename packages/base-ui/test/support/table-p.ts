/**
 * Table P: every styled part of a component and the class(es) it takes, for a signature state. The
 * one place the part-to-class mapping is written down for the instruments; the stylesheet's own
 * class set and the roles' atom names are both checked against it. `tableP`, `tablePClasses` and
 * `focusRingClasses` are the shipping state (every draft signed, the scrim at scope (i)).
 */
import type { AnyDraft, BackdropScope, Row } from './table-p-rows.ts'

import { feedbackRows } from './table-p-feedback-rows.ts'
import {
  always,
  BASE,
  CHECKBOX_ITEM_INDICATORS,
  PLAIN_ITEMS,
  RADIO_ITEM_INDICATORS,
  row,
  rowWith,
  SELECTABLE_ITEMS,
  signedWith,
} from './table-p-rows.ts'

export { FEEDBACK_DRAFTS } from './table-p-rows.ts'
export type { AnyDraft, BackdropScope, FeedbackDraft } from './table-p-rows.ts'

const LIST_INDICATOR = [always('item-indicator'), always('selected-item-indicator')]

const rows: readonly Row[] = [
  row(
    ['Menu.Popup', 'ContextMenu.Popup'],
    always('list-popup'),
    signedWith('popup-fade', 'popup-motion'),
    always('menu-popup'),
  ),
  row(['Select.Popup'], always('list-popup'), signedWith('popup-fade', 'popup-motion')),
  row(['Popover.Popup'], always('popover-popup'), signedWith('popup-fade', 'popup-motion')),
  row(['Dialog.Popup'], always('dialog-popup'), signedWith('popup-fade', 'popup-fade')),
  row(['Tooltip.Popup'], always('tooltip-popup'), signedWith('tooltip-fade', 'tooltip-motion')),
  row(
    [
      'Popover.Arrow',
      'Menu.Arrow',
      'Select.Arrow',
      'Tooltip.Arrow',
      'Toast.Arrow',
      'NavigationMenu.Arrow',
    ],
    always('arrow'),
    always('arrow-inline'),
  ),
  row(['Dialog.Title', 'Popover.Title'], always('title')),
  row(['Dialog.Description', 'Popover.Description'], always('description')),
  row(PLAIN_ITEMS, always('item'), signedWith('highlight-fill', 'item-highlight')),
  row(
    SELECTABLE_ITEMS,
    always('item'),
    signedWith('highlight-fill', 'item-highlight'),
    always('selectable-item'),
  ),
  row(CHECKBOX_ITEM_INDICATORS, always('item-indicator'), always('checkbox-item-indicator')),
  row(RADIO_ITEM_INDICATORS, always('item-indicator'), always('radio-item-indicator')),
  row(['Select.ItemIndicator'], ...LIST_INDICATOR),
  row(['Menu.Separator', 'Select.Separator'], always('separator')),
  row(['Menu.GroupLabel', 'Select.GroupLabel'], always('group-label')),
  row(
    ['Accordion.Trigger', 'Collapsible.Trigger'],
    always('disclosure-trigger'),
    always('disclosure-icon'),
  ),
  row(['Accordion.Header'], always('accordion-header')),
  row(['Accordion.Item'], always('accordion-item')),
  row(['Accordion.Panel'], always('accordion-panel')),
  row(['Collapsible.Panel'], always('collapsible-panel')),
  row(['Tabs.List'], always('tab-list')),
  row(['Tabs.Tab'], always('tab')),
  row(['Tabs.Indicator'], always('tab-indicator'), always('tab-indicator-motion')),
  row(
    [
      'Button',
      'Toolbar.Button',
      'Dialog.Trigger',
      'Dialog.Close',
      'Popover.Trigger',
      'Popover.Close',
      'Menu.Trigger',
      'Tooltip.Trigger',
      'Toast.Action',
      'Toast.Close',
    ],
    always('button'),
  ),
  row(['Toggle'], always('toggle')),
  row(['ToggleGroup'], always('toggle-group')),
  row(['Input', 'Field.Control', 'Toolbar.Input'], always('input')),
  row(['Select.Trigger'], always('select-trigger')),
  row(['Select.Value'], always('select-value')),
  row(['Select.Icon'], always('select-icon')),
  row(['Field.Root'], always('field')),
  row(['Field.Label', 'Select.Label', 'Meter.Label', 'Progress.Label'], always('label')),
  row(['Field.Description'], always('field-description')),
  row(['Field.Error'], always('field-error')),
  row(['Fieldset.Root'], always('fieldset')),
  row(['Fieldset.Legend'], always('legend')),
  row(['Checkbox.Root'], always('checkbox')),
  row(['Checkbox.Indicator'], always('checkbox-indicator')),
  row(['Radio.Root'], always('radio')),
  row(['Radio.Indicator'], always('radio-indicator')),
  row(['CheckboxGroup', 'RadioGroup'], always('choice-group')),
  row(['Switch.Root'], always('switch')),
  row(['Switch.Thumb'], always('switch-thumb')),
  row(['NumberField.Group'], always('number-field-group')),
  row(['NumberField.Input'], always('number-field-input')),
  row(['NumberField.Increment', 'NumberField.Decrement'], always('number-field-stepper')),
  row(['NumberField.ScrubArea'], always('number-field-scrub-area')),
  row(['Toolbar.Root'], always('toolbar')),
  row(['Toolbar.Group'], always('toolbar-group')),
  row(['Toolbar.Separator', 'Separator'], always('toolbar-separator')),
  row(['Toolbar.Link'], always('toolbar-link')),
  row(['NavigationMenu.Link'], always('toolbar-link'), always('current-link')),
  row(['Slider.Control'], always('slider-control')),
  row(['Slider.Track'], always('slider-track')),
  row(['Slider.Thumb'], always('slider-thumb')),
  row(['Slider.Value', 'Meter.Value', 'Progress.Value'], always('slider-value')),
  // The scrim: `Dialog.Backdrop` takes it only at scope (ii); `AlertDialog.Backdrop` at either.
  { parts: ['Dialog.Backdrop'], classes: [always('backdrop')], draft: 'scrim', scope: 'ii' },
  rowWith('scrim', ['AlertDialog.Backdrop'], always('backdrop')),
  // Alert Dialog.
  row(['AlertDialog.Trigger', 'AlertDialog.Close'], always('button')),
  row(['AlertDialog.Popup'], always('dialog-popup'), signedWith('popup-fade', 'popup-fade')),
  row(['AlertDialog.Title'], always('title')),
  row(['AlertDialog.Description'], always('description')),
  // Context Menu.
  row(['ContextMenu.Arrow'], always('arrow'), always('arrow-inline')),
  row(['ContextMenu.GroupLabel'], always('group-label')),
  row(['ContextMenu.Separator'], always('separator')),
  // Menubar.
  row(['Menubar'], always('toolbar')),
  // Preview Card.
  row(['PreviewCard.Popup'], always('popover-popup'), signedWith('popup-fade', 'popup-motion')),
  row(['PreviewCard.Arrow'], always('arrow'), always('arrow-inline')),
  // Combobox and Autocomplete: they ship with `combobox`.
  rowWith('combobox', ['Combobox.InputGroup', 'Autocomplete.InputGroup'], always('input-group')),
  rowWith('combobox', ['Combobox.Input', 'Autocomplete.Input'], always('number-field-input')),
  rowWith('combobox', ['Combobox.Trigger', 'Autocomplete.Trigger'], always('combobox-trigger')),
  rowWith('combobox', ['Combobox.Clear', 'Autocomplete.Clear'], always('number-field-stepper')),
  rowWith('combobox', ['Combobox.Icon', 'Autocomplete.Icon'], always('select-icon')),
  rowWith('combobox', ['Combobox.Label'], always('label')),
  rowWith('combobox', ['Combobox.Chips'], always('chips')),
  rowWith('combobox', ['Combobox.Chip'], always('chip')),
  rowWith('combobox', ['Combobox.ChipRemove'], always('chip-remove')),
  rowWith(
    'combobox',
    ['Combobox.Popup', 'Autocomplete.Popup'],
    always('list-popup'),
    signedWith('popup-fade', 'popup-motion'),
  ),
  rowWith(
    'combobox',
    ['Combobox.Arrow', 'Autocomplete.Arrow'],
    always('arrow'),
    always('arrow-inline'),
  ),
  rowWith(
    'combobox',
    ['Combobox.Item'],
    always('item'),
    signedWith('highlight-fill', 'item-highlight'),
    always('active-option'),
    always('selectable-option'),
  ),
  rowWith('combobox', ['Combobox.ItemIndicator'], ...LIST_INDICATOR),
  rowWith(
    'combobox',
    ['Autocomplete.Item'],
    always('item'),
    signedWith('highlight-fill', 'item-highlight'),
    always('active-option'),
  ),
  rowWith('combobox', ['Combobox.GroupLabel', 'Autocomplete.GroupLabel'], always('group-label')),
  rowWith('combobox', ['Combobox.Separator', 'Autocomplete.Separator'], always('separator')),
  rowWith('combobox', ['Combobox.Empty', 'Autocomplete.Empty'], always('list-empty')),
  ...feedbackRows,
]

const isSigned = (draft: AnyDraft | undefined, unsigned: readonly AnyDraft[]): boolean =>
  draft === undefined || !unsigned.includes(draft)

/**
 * The part-to-classes map of a signature state: `unsigned` names the drafts not signed (none is
 * the shipping state), `scope` is the scope `scrim` is signed at. The v1 class stays first in a row.
 */
export const tablePFor = (
  unsigned: readonly AnyDraft[] = [],
  scope: BackdropScope = 'i',
): ReadonlyMap<string, readonly string[]> =>
  new Map(
    rows
      .filter((item) => isSigned(item.draft, unsigned) && (item.scope ?? scope) === scope)
      .flatMap((item) => {
        const names = item.classes
          .filter((entry) => isSigned(entry.draft, unsigned))
          .map((entry) => entry.name)
        return item.parts.map((part) => [part, names] as const)
      }),
  )

/**
 * The parts Base UI added after the floor and the classes they take, by the names the README's
 * examples give them. They are not rows of the table: its parts are rendered at the floor too,
 * where these do not exist.
 */
export const laterParts: ReadonlyMap<string, readonly string[]> = new Map(
  Object.entries({
    'Listbox.GroupLabel': ['group-label'],
    'Listbox.Item': ['item', 'item-highlight', 'selectable-item'],
    'Listbox.ItemIndicator': ['item-indicator', 'selected-item-indicator'],
    'Listbox.Label': ['label', 'listbox-label'],
    'Listbox.List': ['listbox'],
    'PasswordField.Group': ['number-field-group'],
    'PasswordField.Input': ['number-field-input'],
    'PasswordField.Toggle': ['combobox-trigger'],
  }).map(([part, names]) => [part, names.map((name) => `${BASE}${name}`)] as const),
)

/**
The classes added after the spec, which no draft owns: the Listbox's, the ones for the mark of a
selected item, and the one that lines up a mixed menu's plain items.
 */
const LATER_CLASSES: readonly string[] = [
  `${BASE}listbox`,
  `${BASE}listbox-label`,
  `${BASE}selectable-item`,
  `${BASE}selectable-option`,
  `${BASE}item-indicator`,
  `${BASE}selected-item-indicator`,
  `${BASE}checkbox-item-indicator`,
  `${BASE}radio-item-indicator`,
  `${BASE}menu-popup`,
]

/**
 * Every class Table P names for a signature state, and the ones of the parts newer than the floor.
 */
export const tablePClassesFor = (
  unsigned: readonly AnyDraft[] = [],
  scope: BackdropScope = 'i',
): ReadonlySet<string> =>
  new Set([...tablePFor(unsigned, scope).values().toArray().flat(), ...LATER_CLASSES])

/**
Part (as `Namespace.Part`, or the bare component) to its class names, in the shipping state:
every draft signed, `scrim` at scope (i).
 */
export const tableP: ReadonlyMap<string, readonly string[]> = tablePFor()

/**
Every class the table names in the shipping state, the Slider's four included (its signature is given).
 */
export const tablePClasses: ReadonlySet<string> = tablePClassesFor()

/**
The classes of the Slider, which ships only because its signature is given.
 */
export const sliderClasses: readonly string[] = [
  'slider-control',
  'slider-track',
  'slider-thumb',
  'slider-value',
].map((name) => `${BASE}${name}`)

/**
 * Table T2: the focusable parts that take `focusRing`, for a signature state. The Slider thumb, the
 * four popups when they take focus themselves and the number field's steppers are excluded by
 * name; the chip and the combobox trigger are in only while `combobox` is signed.
 */
export const focusRingClassesFor = (unsigned: readonly AnyDraft[] = []): readonly string[] =>
  [
    always('button'),
    always('input'),
    always('select-trigger'),
    always('number-field-input'),
    always('checkbox'),
    always('radio'),
    always('switch'),
    always('toggle'),
    always('tab'),
    always('disclosure-trigger'),
    always('item'),
    always('toolbar-link'),
    always('navigation-menu-trigger'),
    always('listbox'),
    signedWith('combobox', 'chip'),
    signedWith('combobox', 'combobox-trigger'),
  ]
    .filter((entry) => isSigned(entry.draft, unsigned))
    .map((entry) => entry.name)

/**
 * Table T2 in the shipping state.
 */
export const focusRingClasses: readonly string[] = focusRingClassesFor()
