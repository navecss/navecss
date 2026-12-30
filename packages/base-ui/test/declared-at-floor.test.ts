import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'

import { expectedSheet } from './support/feedback-states.ts'
import { RING_PROPERTY } from './support/ring-forms.ts'
import { attributeReads } from './support/selector.ts'
import { flatten, PACKAGE_DIR, readStylesheet } from './support/stylesheet.ts'
import { declaredTokens, workspaceTokensCss } from './support/tokens.ts'
import {
  baseUiRootAt,
  dataAttributeFilesIn,
  installHint,
  isDeclared,
  itemsMissingFrom,
  rowProblems,
} from './support/w3-base-ui-versions.ts'
import {
  namedTokens,
  publishedFloorOf,
  publishedTokens,
  undeclaredIn,
} from './support/w3-tokens-floor.ts'

const FLOOR = path.join(PACKAGE_DIR, 'node_modules/base-ui-react-floor/esm')

/**
 * An item a Base UI file declares through a shared enum: the file assigns the member from the
 * enum the row names (`X["side"] = CommonPopupDataAttributes.side`), and that enum's own file maps
 * the member to the item (`CommonPopupDataAttributes["side"] = "data-side"`).
 */
interface SharedItem {
  readonly enumFile: string
  readonly enumName: string
  readonly item: string
  readonly member: string
}

const POPUP: Pick<SharedItem, 'enumFile' | 'enumName'> = {
  enumFile: 'utils/popupStateMapping.js',
  enumName: 'CommonPopupDataAttributes',
}
const TRANSITION: Pick<SharedItem, 'enumFile' | 'enumName'> = {
  enumFile: 'utils/stateAttributesMapping.js',
  enumName: 'TransitionStatusDataAttributes',
}

const DATA_SIDE: SharedItem = { ...POPUP, item: 'data-side', member: 'side' }
const STARTING_STYLE: SharedItem = {
  ...TRANSITION,
  item: 'data-starting-style',
  member: 'startingStyle',
}
const ENDING_STYLE: SharedItem = {
  ...TRANSITION,
  item: 'data-ending-style',
  member: 'endingStyle',
}

/**
 * Table T1, extended with the form rows: the data attributes and variables the stylesheet keys on,
 * each with the declaration file of the floor package (`@base-ui/react@1.3.0`) that declares it,
 * either by writing the item out or through a shared enum.
 */
const rows: readonly {
  files: readonly string[]
  items: readonly string[]
  shared?: readonly SharedItem[]
}[] = [
  {
    files: [
      'menu/positioner/MenuPositionerCssVars.js',
      'select/positioner/SelectPositionerCssVars.js',
    ],
    items: ['--anchor-width', '--available-height'],
  },
  { files: ['popover/positioner/PopoverPositionerCssVars.js'], items: ['--available-height'] },
  {
    files: [
      'popover/arrow/PopoverArrowDataAttributes.js',
      'menu/arrow/MenuArrowDataAttributes.js',
      'select/arrow/SelectArrowDataAttributes.js',
      'tooltip/arrow/TooltipArrowDataAttributes.js',
    ],
    items: [],
    shared: [DATA_SIDE],
  },
  { files: ['accordion/panel/AccordionPanelCssVars.js'], items: ['--accordion-panel-height'] },
  {
    files: ['collapsible/panel/CollapsiblePanelCssVars.js'],
    items: ['--collapsible-panel-height'],
  },
  {
    files: [
      'accordion/panel/AccordionPanelDataAttributes.js',
      'collapsible/panel/CollapsiblePanelDataAttributes.js',
    ],
    items: [],
    shared: [STARTING_STYLE, ENDING_STYLE],
  },
  {
    files: ['tabs/list/TabsListDataAttributes.js', 'tabs/indicator/TabsIndicatorDataAttributes.js'],
    items: ['data-orientation'],
  },
  {
    files: ['tabs/indicator/TabsIndicatorCssVars.js'],
    items: ['--active-tab-left', '--active-tab-top', '--active-tab-width', '--active-tab-height'],
  },
  { files: ['select/value/SelectValueDataAttributes.js'], items: ['data-placeholder'] },
  {
    files: [
      'number-field/group/NumberFieldGroupDataAttributes.js',
      'slider/thumb/SliderThumbDataAttributes.js',
    ],
    items: ['data-disabled'],
  },
  {
    files: [
      'toggle-group/ToggleGroupDataAttributes.js',
      'toolbar/group/ToolbarGroupDataAttributes.js',
      'slider/control/SliderControlDataAttributes.js',
      'slider/track/SliderTrackDataAttributes.js',
      'slider/thumb/SliderThumbDataAttributes.js',
    ],
    items: ['data-orientation'],
  },
]

/**
 * The rows for the parts and attributes the overlay components add, each read as text from the
 * declaration files (`.d.ts`) of the floor package, the oldest Base UI the package supports.
 */
interface OverlayRow {
  readonly files: readonly string[]
  readonly items: readonly string[]
}

const POPUP_FILES = [
  'menu/popup/MenuPopupDataAttributes.d.ts',
  'popover/popup/PopoverPopupDataAttributes.d.ts',
  'tooltip/popup/TooltipPopupDataAttributes.d.ts',
  'select/popup/SelectPopupDataAttributes.d.ts',
  'dialog/popup/DialogPopupDataAttributes.d.ts',
  'preview-card/popup/PreviewCardPopupDataAttributes.d.ts',
  'combobox/popup/ComboboxPopupDataAttributes.d.ts',
]

const overlayRows: readonly OverlayRow[] = [
  {
    files: ['combobox/item/ComboboxtemDataAttributes.d.ts'],
    items: ['data-highlighted'],
  },
  {
    files: [
      'menu/item/MenuItemDataAttributes.d.ts',
      'menu/checkbox-item/MenuCheckboxItemDataAttributes.d.ts',
      'menu/radio-item/MenuRadioItemDataAttributes.d.ts',
      'menu/submenu-trigger/MenuSubmenuTriggerDataAttributes.d.ts',
    ],
    items: ['data-highlighted'],
  },
  {
    files: [
      'menu/checkbox-item-indicator/MenuCheckboxItemIndicatorDataAttributes.d.ts',
      'menu/radio-item-indicator/MenuRadioItemIndicatorDataAttributes.d.ts',
    ],
    items: ['data-checked'],
  },
  {
    files: ['menu/link-item/MenuLinkItemDataAttributes.d.ts'],
    items: ['data-highlighted'],
  },
  {
    files: ['select/item/SelectItemDataAttributes.d.ts'],
    items: ['data-highlighted'],
  },
  {
    files: [
      'menu/popup/MenuPopupDataAttributes.d.ts',
      'popover/popup/PopoverPopupDataAttributes.d.ts',
      'tooltip/popup/TooltipPopupDataAttributes.d.ts',
      'combobox/popup/ComboboxPopupDataAttributes.d.ts',
    ],
    items: ['data-instant'],
  },
  {
    files: [...POPUP_FILES, 'dialog/backdrop/DialogBackdropDataAttributes.d.ts'],
    items: ['data-starting-style', 'data-ending-style'],
  },
  {
    files: [
      'menu/arrow/MenuArrowDataAttributes.d.ts',
      'popover/arrow/PopoverArrowDataAttributes.d.ts',
      'select/arrow/SelectArrowDataAttributes.d.ts',
      'tooltip/arrow/TooltipArrowDataAttributes.d.ts',
      'preview-card/arrow/PreviewCardArrowDataAttributes.d.ts',
      'combobox/arrow/ComboboxArrowDataAttributes.d.ts',
    ],
    items: ['data-side', 'inline-start', 'inline-end'],
  },
  {
    files: ['combobox/popup/ComboboxPopupDataAttributes.d.ts'],
    items: ['data-empty'],
  },
  {
    files: ['combobox/input-group/ComboboxInputGroupDataAttributes.d.ts'],
    items: ['data-invalid', 'data-disabled'],
  },
  // The states a mark's rule reads. The Select's and the Combobox's indicator files name neither:
  // Base UI sets `data-selected` on them from the item's state, which
  // `test/render/selection-marks.test.ts` reads off the rendered indicator at the floor.
  {
    files: [
      'select/item/SelectItemDataAttributes.d.ts',
      'combobox/item/ComboboxtemDataAttributes.d.ts',
    ],
    items: ['data-selected'],
  },
  // A mark that is leaving, which the same rule keeps in view.
  {
    files: [
      'select/item-indicator/SelectItemIndicatorDataAttributes.d.ts',
      'combobox/item-indicator/ComboboxItemIndicatorDataAttributes.d.ts',
      'menu/checkbox-item-indicator/MenuCheckboxItemIndicatorDataAttributes.d.ts',
      'menu/radio-item-indicator/MenuRadioItemIndicatorDataAttributes.d.ts',
    ],
    items: ['data-ending-style'],
  },
  // The way a Select scroll arrow points, and whether there is anything to scroll to.
  {
    files: [
      'select/scroll-up-arrow/SelectScrollUpArrowDataAttributes.d.ts',
      'select/scroll-down-arrow/SelectScrollDownArrowDataAttributes.d.ts',
    ],
    items: ['data-direction', 'data-ending-style', 'data-visible'],
  },
  // A Checkbox's and a Radio's own mark: unchecked, and leaving.
  {
    files: [
      'checkbox/indicator/CheckboxIndicatorDataAttributes.d.ts',
      'radio/indicator/RadioIndicatorDataAttributes.d.ts',
    ],
    items: ['data-unchecked', 'data-ending-style'],
  },
]

/**
 * The rows the feedback and navigation spec adds (AC-38), read as text at the floor from the
 * declaration file each names: the data attributes the new classes key on, with the parts they
 * cover. `Meter.Indicator` has no row: it declares `data-indeterminate` in no file at any minor.
 */
const feedbackRows: readonly OverlayRow[] = [
  {
    files: ['toast/root/ToastRootDataAttributes.d.ts'],
    items: ['data-limited', 'data-swipe-direction', 'data-starting-style', 'data-ending-style'],
  },
  {
    files: ['navigation-menu/popup/NavigationMenuPopupDataAttributes.d.ts'],
    items: ['data-starting-style', 'data-ending-style'],
  },
  {
    files: ['scroll-area/viewport/ScrollAreaViewportDataAttributes.d.ts'],
    items: ['data-has-overflow-x', 'data-has-overflow-y'],
  },
  {
    files: [
      'scroll-area/scrollbar/ScrollAreaScrollbarDataAttributes.d.ts',
      'scroll-area/thumb/ScrollAreaThumbDataAttributes.d.ts',
    ],
    items: ['data-orientation'],
  },
  {
    files: ['progress/indicator/ProgressIndicatorDataAttributes.d.ts'],
    items: ['data-indeterminate'],
  },
  {
    files: [
      'toast/arrow/ToastArrowDataAttributes.d.ts',
      'navigation-menu/arrow/NavigationMenuArrowDataAttributes.d.ts',
    ],
    items: ['data-side', 'inline-start', 'inline-end'],
  },
]

/**
 * The package's peer floor, read from the installed floor alias.
 */
const FLOOR_VERSION = (
  JSON.parse(readFileSync(path.join(FLOOR, '../package.json'), 'utf8')) as { version: string }
).version

/**
 * The package's modules at a minor, or an error that names the alias to install.
 */
const rootAtOrThrow = (version: string): string => {
  const root = baseUiRootAt(version)
  if (root === undefined) {
    throw new Error(installHint(version))
  }
  return root
}

const isMissingFrom = (file: string, item: string, root: string = FLOOR): boolean =>
  !readFileSync(path.join(root, file), 'utf8').includes(item)

const escapeRegExp = (value: string): string =>
  value.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)

/**
 * Whether a file declares the item through its shared enum. Both must hold: the file assigns the
 * member from the enum the row names (`["side"] = CommonPopupDataAttributes.side]`, not the same
 * member of another enum), and the enum's own file maps the member to the item. A member name that
 * only occurs elsewhere in the file (a doc comment says "side" too) does not count.
 */
const isSharedItemDeclared = (file: string, shared: SharedItem, root: string = FLOOR): boolean => {
  const { enumFile, enumName, item, member } = shared
  const isAssigned = new RegExp(String.raw`\["${member}"\]\s*=\s*${enumName}\.${member}\]`).test(
    readFileSync(path.join(root, file), 'utf8'),
  )
  const isMapped = new RegExp(String.raw`\["${member}"\]\s*=\s*"${escapeRegExp(item)}"`).test(
    readFileSync(path.join(root, enumFile), 'utf8'),
  )
  return isAssigned && isMapped
}

/**
 * Attributes Base UI's own files do not declare: ARIA's, `role` among them, HTML's `tabindex`, and
 * Nave's. The render tests hold `tabindex` on the parts.
 */
const NOT_BASE_UIS = /^(?:aria-|data-nave-|role$|tabindex$)/

// An element's own attribute, not one Base UI defines, so it has no declaration to read. The
// stylesheet reads it for the height Base UI writes inline on a Select's popup over its trigger.
const ELEMENT_ATTRIBUTES: readonly string[] = ['style']

const keyedAttributes = (css: string): string[] =>
  flatten(css)
    .flatMap(({ selectors }) =>
      selectors.flatMap((selector) => attributeReads(selector).map(({ name }) => name)),
    )
    .filter((name) => !NOT_BASE_UIS.test(name))

const keyedVariables = (css: string): string[] =>
  flatten(css)
    .flatMap(({ value }) =>
      value
        .matchAll(/var\((--[\w-]+)/g)
        .map((match) => match[1] ?? '')
        .toArray(),
    )
    .filter((name) => !name.startsWith('--nave-') && name !== RING_PROPERTY)

const COPIES = mkdtempSync(path.join(os.tmpdir(), 'nave-declared-at-floor-'))

afterAll(() => {
  rmSync(COPIES, { force: true, recursive: true })
})

/**
 * A copy of the files of the floor package a control damages, so the floor itself is never
 * touched. Returns the copy's root, inside a directory made for this run and removed after it.
 */
const copyOfFloor = (name: string, files: readonly string[]): string => {
  const root = path.join(COPIES, name)
  for (const file of files) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    cpSync(path.join(FLOOR, file), path.join(root, file))
  }
  return root
}

const ARROW = 'popover/arrow/PopoverArrowDataAttributes.js'

describe('AC-base-ui-feedback-navigation-38 and AC-base-ui-overlay-completion-28: every attribute and variable the stylesheet keys on is declared at the floor, and at the first minor of a part younger than it', () => {
  it('finds the floor package installed through its alias', () => {
    expect(existsSync(FLOOR)).toBe(true)
  })

  for (const { files, items, shared = [] } of rows) {
    for (const file of files) {
      const names = [...items, ...shared.map(({ item }) => item)]
      it(`${file} declares ${names.join(', ')}`, () => {
        expect(items.filter((item) => isMissingFrom(file, item))).toEqual([])
        expect(shared.filter((entry) => !isSharedItemDeclared(file, entry))).toEqual([])
      })
    }
  }

  it('control: an item a file does not declare is reported', () => {
    expect(isMissingFrom('menu/arrow/MenuArrowDataAttributes.js', 'data-nope')).toBe(true)
  })

  it('control: a shared-enum member whose assignment is deleted from the file is reported', () => {
    const root = copyOfFloor('no-assignment', [ARROW, DATA_SIDE.enumFile])
    const file = path.join(root, ARROW)
    writeFileSync(
      file,
      readFileSync(file, 'utf8')
        .split('\n')
        .filter((line) => !line.includes('CommonPopupDataAttributes.side'))
        .join('\n'),
    )
    expect(isSharedItemDeclared(ARROW, DATA_SIDE)).toBe(true)
    expect(isSharedItemDeclared(ARROW, DATA_SIDE, root)).toBe(false)
  })

  it('control: a member assigned from another enum than the row names is reported', () => {
    const root = copyOfFloor('other-enum', [ARROW, DATA_SIDE.enumFile])
    const file = path.join(root, ARROW)
    writeFileSync(
      file,
      readFileSync(file, 'utf8').replace(
        'CommonPopupDataAttributes.side]',
        'CommonTriggerDataAttributes.side]',
      ),
    )
    expect(isSharedItemDeclared(ARROW, DATA_SIDE, root)).toBe(false)
  })

  it('control: a shared enum whose member maps to another attribute is reported', () => {
    const root = copyOfFloor('other-value', [ARROW, DATA_SIDE.enumFile])
    const enumFile = path.join(root, DATA_SIDE.enumFile)
    writeFileSync(
      enumFile,
      readFileSync(enumFile, 'utf8').replace(
        '["side"] = "data-side"',
        '["side"] = "data-placement"',
      ),
    )
    expect(isSharedItemDeclared(ARROW, DATA_SIDE, root)).toBe(false)
  })

  it(`finds @base-ui/react@${FLOOR_VERSION} installed through its alias`, () => {
    expect(baseUiRootAt(FLOOR_VERSION), installHint(FLOOR_VERSION)).toBeDefined()
  })

  for (const { files, items } of overlayRows) {
    for (const file of files) {
      it(`${file} declares ${items.join(', ')} at ${FLOOR_VERSION}`, () => {
        const root = rootAtOrThrow(FLOOR_VERSION)
        expect(itemsMissingFrom(root, file, items)).toEqual([])
      })
    }
  }

  for (const { files, items } of feedbackRows) {
    for (const file of files) {
      it(`${file} declares ${items.join(', ')} at ${FLOOR_VERSION}`, () => {
        const root = rootAtOrThrow(FLOOR_VERSION)
        expect(rowProblems(root, file, items)).toEqual([])
      })
    }
  }

  it('has no *DataAttributes.d.ts in meter/indicator at the floor or at the devDependency version, so data-indeterminate on Meter.Indicator is the one exempt (class, part) pair', () => {
    const roots = [
      rootAtOrThrow(FLOOR_VERSION),
      path.join(PACKAGE_DIR, 'node_modules/@base-ui/react'),
    ]

    expect(roots.map((root) => dataAttributeFilesIn(root, 'meter/indicator'))).toEqual([[], []])
    expect(dataAttributeFilesIn(roots[0] ?? '', 'progress/indicator')).toEqual([
      'ProgressIndicatorDataAttributes.d.ts',
    ])
    expect(dataAttributeFilesIn(roots[1] ?? '', 'progress/indicator')).toEqual([
      'ProgressIndicatorDataAttributes.d.ts',
    ])
  })

  it('control: a planted row (data-indeterminate, meter/indicator/MeterIndicatorDataAttributes.d.ts, read at the floor) is reported missing', () => {
    expect(
      rowProblems(
        rootAtOrThrow(FLOOR_VERSION),
        'meter/indicator/MeterIndicatorDataAttributes.d.ts',
        ['data-indeterminate'],
      ),
    ).toEqual(['meter/indicator/MeterIndicatorDataAttributes.d.ts is not in the package'])
  })

  it('control: an item the new rows name but the file does not declare is reported (data-limited in the Navigation Menu popup file)', () => {
    expect(
      rowProblems(
        rootAtOrThrow(FLOOR_VERSION),
        'navigation-menu/popup/NavigationMenuPopupDataAttributes.d.ts',
        ['data-limited'],
      ),
    ).toEqual(['data-limited'])
  })

  it('control: a planted row (data-instant, select/popup/SelectPopupDataAttributes.d.ts, read at the floor) is reported missing', () => {
    expect(
      itemsMissingFrom(
        rootAtOrThrow(FLOOR_VERSION),
        'select/popup/SelectPopupDataAttributes.d.ts',
        ['data-instant'],
      ),
    ).toEqual(['data-instant'])
  })

  it('control: an item named only in a doc comment does not count as declared', () => {
    const commentOnly = ['/**', ' * Present with data-highlighted.', ' */', 'enum E {}'].join('\n')
    expect(isDeclared(commentOnly, 'data-highlighted')).toBe(false)
    expect(isDeclared('highlighted = "data-highlighted",', 'data-highlighted')).toBe(true)
  })

  it('has a row for every Base UI attribute and variable the stylesheet uses', () => {
    const css = readStylesheet()
    const keyed = new Set([...keyedAttributes(css), ...keyedVariables(css)])
    const covered = new Set([
      ...rows.flatMap(({ items, shared = [] }) => [...items, ...shared.map(({ item }) => item)]),
      ...overlayRows.flatMap(({ items }) => items),
      ...feedbackRows.flatMap(({ items }) => items),
      ...ELEMENT_ATTRIBUTES,
    ])
    expect([...keyed].filter((name) => !covered.has(name))).toEqual([])
  })

  it('has a row for every attribute the expected sheet keys on (positive control for the check above)', () => {
    const css = expectedSheet()
    const keyed = new Set([...keyedAttributes(css), ...keyedVariables(css)])
    const covered = new Set([
      ...rows.flatMap(({ items, shared = [] }) => [...items, ...shared.map(({ item }) => item)]),
      ...overlayRows.flatMap(({ items }) => items),
      ...feedbackRows.flatMap(({ items }) => items),
      ...ELEMENT_ATTRIBUTES,
    ])

    expect(
      [
        'data-limited',
        'data-swipe-direction',
        'data-has-overflow-x',
        'data-has-overflow-y',
        'data-indeterminate',
      ].filter((name) => !keyed.has(name)),
    ).toEqual([])
    expect([...keyed].filter((name) => !covered.has(name))).toEqual([])
  })
})

const withdrawn = (name: string): string => `.x { color: var(${name}) }`

const tokensDeclaredByWorkspace = (): Set<string> =>
  new Set(declaredTokens(workspaceTokensCss()).keys())

const NEW_TOKENS = [
  '--nave-color-action-highlight',
  '--nave-color-backdrop-modal',
  '--nave-motion-duration-instant',
  '--nave-motion-easing-decelerate',
  '--nave-motion-easing-accelerate',
]

// The eight names the feedback and navigation block brings to the package (AC-48): the stylesheet
// names 69 distinct tokens with every draft signed.
const FEEDBACK_TOKENS = [
  '--nave-color-surface-sunken',
  '--nave-font-size-xl',
  '--nave-layer-toast',
  '--nave-line-height-none',
  '--nave-radius-card',
  '--nave-size-avatar-sm',
  '--nave-size-avatar-md',
  '--nave-size-avatar-lg',
]

describe('AC-base-ui-overlay-completion-31: every Nave token the stylesheet names exists in the workspace and at the new tokens floor', () => {
  it('names 69 distinct tokens, among them the five this work adds and the eight of the feedback and navigation block', () => {
    const named = namedTokens(readStylesheet())
    expect(named.size).toBe(69)
    expect(NEW_TOKENS.filter((name) => !named.has(name))).toEqual([])
    expect(FEEDBACK_TOKENS.filter((name) => !named.has(name))).toEqual([])
  })

  it('names the same 69 in the expected sheet, and the eight are the ones the 61 of the overlay sheet lack (positive control)', () => {
    const oracle = namedTokens(expectedSheet())

    expect(oracle.size).toBe(69)
    expect(FEEDBACK_TOKENS.filter((name) => !oracle.has(name))).toEqual([])
  })

  it('control: active keys naming --nave-color-action-secondary-pressed still count 69, and the workspace check names it (AC-secondary-action-states-17)', () => {
    const planted = readStylesheet().replaceAll(
      'var(--nave-color-action-secondary-active)',
      () => 'var(--nave-color-action-secondary-pressed)',
    )

    expect(planted).not.toContain('--nave-color-action-secondary-active')
    expect(namedTokens(planted).size).toBe(69)
    expect(undeclaredIn(planted, tokensDeclaredByWorkspace())).toEqual([
      '--nave-color-action-secondary-pressed',
    ])
  })

  it('names only tokens the workspace declares', () => {
    expect(undeclaredIn(readStylesheet(), tokensDeclaredByWorkspace())).toEqual([])
  })

  it('names only tokens the published tokens release declares', () => {
    const published = publishedTokens()
    expect(published.version).toBe(publishedFloorOf(readStylesheet(), published))
    expect(undeclaredIn(readStylesheet(), published.declared)).toEqual([])
  })

  it('control: a planted var(--nave-color-surface-scrim) and var(--nave-color-surface-highlight) are each reported against the workspace', () => {
    const declared = tokensDeclaredByWorkspace()
    expect(undeclaredIn(withdrawn('--nave-color-surface-scrim'), declared)).toEqual([
      '--nave-color-surface-scrim',
    ])
    expect(undeclaredIn(withdrawn('--nave-color-surface-highlight'), declared)).toEqual([
      '--nave-color-surface-highlight',
    ])
  })

  it('control: the same two planted names are each reported against the published release', () => {
    const published = publishedTokens()
    expect(undeclaredIn(withdrawn('--nave-color-surface-scrim'), published.declared)).toEqual([
      '--nave-color-surface-scrim',
    ])
    expect(undeclaredIn(withdrawn('--nave-color-surface-highlight'), published.declared)).toEqual([
      '--nave-color-surface-highlight',
    ])
  })
})
