/**
 * The roles that decide which items of a menu keep room for a mark, on the items Base UI renders.
 */
import { afterEach, describe, expect, it } from 'vitest'

import { partsNamed } from '../support/dom.ts'
import { cleanup, render } from '../support/react.ts'
import { recordRelated, unrecordedPairs } from '../support/row-pairs.ts'
import { scenes } from '../support/scenes.ts'
import { loadNave } from '../support/sources.ts'
import { openProps } from '../support/states.ts'
import { SELECTION_PAIRS } from '../support/vocabulary-pairs.ts'

const nave = await loadNave()

afterEach(cleanup)

const ROLES = {
  CheckboxItem: 'menuitemcheckbox',
  Item: 'menuitem',
  LinkItem: 'menuitem',
  RadioItem: 'menuitemradio',
  SubmenuTrigger: 'menuitem',
} as const

describe.each([
  ['Menu', 'menu'],
  ['ContextMenu', 'context-menu'],
] as const)('the items of %s', (name, subpath) => {
  it('have the roles the stylesheet tells them apart by', async () => {
    await render(scenes[subpath]?.render(nave, { props: openProps() }) as never)
    const [popup] = partsNamed(`${name}.Popup`)
    for (const [part, role] of Object.entries(ROLES)) {
      const [item] = partsNamed(`${name}.${part}`)
      expect(item?.getAttribute('role'), part).toBe(role)
      expect(item !== undefined && popup?.contains(item), part).toBe(true)
      recordRelated(popup, item, 'role', role)
    }
    expect(unrecordedPairs(SELECTION_PAIRS)).toEqual([])
  })
})
