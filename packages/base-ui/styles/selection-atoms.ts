/**
The column for the mark of a selected or checked item, before the text. Base UI renders the mark in
those items only, so every item keeps room for it and the text of all of them lines up.
 */
import type { AtomDefinition } from '@navecss/core/atoms'

import { type Declarations, dot, tick, V } from './shared.ts'

const markRoom: Declarations = {
  content: '""',
  flex: 'none',
  'inline-size': V('size-icon-sm'),
}

export const selectionAtoms: Record<string, AtomDefinition> = {
  baseUiSelectableItem: {
    declarations: { position: 'relative' },
    pseudos: { '&::before': markRoom },
  },
  // For an item with `baseUiActiveOption`, which sets the position and draws its ring on `::before`.
  baseUiSelectableOption: {
    declarations: {},
    pseudos: { '&::after': { ...markRoom, order: '-1' } },
  },
  // With no inset, the item's flex layout places it: over that room, wherever it is written.
  baseUiItemIndicator: {
    declarations: {
      position: 'absolute',
      display: 'flex',
      'justify-content': 'center',
      'inline-size': V('size-icon-sm'),
    },
    // `keepMounted` renders the mark in items that are not selected too. A mark that is leaving
    // carries `data-ending-style` and stays in view, so an app's fade-out can be seen.
    pseudos: {
      '&:not([data-selected], [data-checked], [data-ending-style])': { visibility: 'hidden' },
    },
  },
  // Nave draws the mark in an empty indicator. Base UI leaves a menu's blank; the wrapper of the
  // other lists' keeps Base UI's own character out. Items that are not selected or checked have an
  // indicator too when it is kept mounted.
  baseUiSelectedItemIndicator: {
    declarations: {},
    pseudos: { '&[data-selected]:empty::before': { content: '""', ...tick } },
  },
  baseUiCheckboxItemIndicator: {
    declarations: {},
    pseudos: { '&[data-checked]:empty::before': { content: '""', ...tick } },
  },
  baseUiRadioItemIndicator: {
    declarations: {},
    pseudos: { '&[data-checked]:empty::before': { content: '""', ...dot } },
  },
  // The other items of a menu keep the room only beside items that can have a mark.
  baseUiMenuPopup: {
    declarations: {},
    pseudos: {
      '&:has([role="menuitemcheckbox"], [role="menuitemradio"]) [role="menuitem"]::before':
        markRoom,
    },
  },
}
