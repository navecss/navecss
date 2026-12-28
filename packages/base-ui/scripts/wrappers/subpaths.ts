/**
 * "The first release's subpaths": the 22 components it lists, plus the Slider because its signature is
 * given. Each is also a subpath of `@base-ui/react`.
 */
export const FIRST_RELEASE_SUBPATHS = [
  'dialog',
  'popover',
  'menu',
  'select',
  'tooltip',
  'accordion',
  'collapsible',
  'tabs',
  'button',
  'input',
  'number-field',
  'field',
  'fieldset',
  'form',
  'checkbox',
  'checkbox-group',
  'radio',
  'radio-group',
  'switch',
  'slider',
  'toggle',
  'toggle-group',
  'toolbar',
] as const

/**
The six components the overlay completion adds.
 */
export const COMPLETION_SUBPATHS = [
  'alert-dialog',
  'context-menu',
  'menubar',
  'preview-card',
  'combobox',
  'autocomplete',
] as const

/**
The seven components the feedback and navigation release adds.
 */
const FEEDBACK_SUBPATHS = [
  'toast',
  'navigation-menu',
  'scroll-area',
  'meter',
  'progress',
  'avatar',
  'separator',
] as const

/**
Every subpath the package ships that Base UI has at the floor. The package root re-exports these.
 */
export const SUBPATHS = [
  ...FIRST_RELEASE_SUBPATHS,
  ...COMPLETION_SUBPATHS,
  ...FEEDBACK_SUBPATHS,
] as const

export type Subpath = (typeof SUBPATHS)[number]

/**
 * The subpaths Base UI added after the floor, with the version each came in. An app on an older
 * Base UI does not have the module such a wrapper imports, so the package root does not re-export
 * it: only an app that imports the subpath needs that version.
 */
export const LATER_SUBPATHS = { listbox: '1.10.0', 'password-field': '1.10.0' } as const

export type LaterSubpath = keyof typeof LATER_SUBPATHS

export const LATER_SUBPATH_NAMES = Object.keys(LATER_SUBPATHS) as LaterSubpath[]

/**
The version of Base UI a subpath came in, or `undefined` for one the floor has.
 */
export const addedIn = (subpath: string): string | undefined =>
  Object.hasOwn(LATER_SUBPATHS, subpath) ? LATER_SUBPATHS[subpath as LaterSubpath] : undefined

/**
 * The exports that do not follow from the subpath's name. Base UI marks a component as a preview in
 * its name, and the wrapper keeps that name, so changing the import's prefix stays the whole change.
 */
const PREVIEW_NAMES: Readonly<Record<string, string>> = {
  listbox: 'ListboxPreview',
  'password-field': 'PasswordFieldPreview',
}

/**
The one runtime export of a subpath: `dialog` exports `Dialog`, `number-field` exports `NumberField`.
 */
export const topName = (subpath: string): string =>
  PREVIEW_NAMES[subpath] ??
  subpath
    .split('-')
    .map((word) => `${word.slice(0, 1).toUpperCase()}${word.slice(1)}`)
    .join('')

/**
The subpaths whose export is a single component rather than a namespace of parts.
 */
export const SINGLE_COMPONENT: ReadonlySet<string> = new Set([
  'button',
  'checkbox-group',
  'form',
  'input',
  'menubar',
  'radio-group',
  'separator',
  'toggle',
  'toggle-group',
])
