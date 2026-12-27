/**
The Listbox's list: a bordered box like the inputs, which can scroll and can take focus itself.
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
      '[data-orientation="horizontal"]': { display: 'flex' },
      '[aria-disabled="true"]': { 'border-color': V('color-border-disabled') },
    },
  },
}
