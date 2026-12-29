/**
The Listbox's list: a bordered box like the inputs, which can scroll. Base UI passes its focus on to
an item, so it shows a ring of its own only while it has no item to pass it to.
 */
import type { AtomDefinition } from '@navecss/core/atoms'

import { borderControl, ringRoom, V } from './shared.ts'

export const listboxAtoms: Record<string, AtomDefinition> = {
  baseUiListbox: {
    declarations: {
      'box-sizing': 'border-box',
      border: borderControl,
      'border-radius': V('radius-control'),
      'background-color': 'transparent',
      color: V('color-content-primary'),
      padding: ringRoom(6, 'spacing-control-sm'),
      'font-size': V('font-size-sm'),
      'overflow-y': 'auto',
      'scroll-padding': ringRoom(6, 'spacing-control-sm'),
    },
    pseudos: {
      '[data-orientation="horizontal"]': { display: 'flex', 'white-space': 'nowrap' },
      '[aria-disabled="true"]': { 'border-color': V('color-border-disabled') },
    },
  },
  // `Listbox.Root` renders no element that could hold a gap, so the label has the space a field has.
  baseUiListboxLabel: { declarations: { 'margin-block-end': V('spacing-control-xs') } },
}
