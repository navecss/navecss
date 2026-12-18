/**
 * The used-atoms tests read the plugin's warnings through one helper. Vite prints a plugin's build
 * warning in yellow wherever colour is on (a terminal, or a CI run, where `CI` is set), so the
 * helper reads each warning without its colour: a row that compares a whole message then holds on
 * CI as it does on a machine where colour is off.
 */
import { styleText } from 'node:util'
import { describe, expect, it } from 'vitest'

import { pluginWarnings } from './helpers/used-atoms-app.ts'

const MESSAGE = '[plugin nave:collect] @acme/ui depends on @navecss/core.'

/**
 * `message` in yellow, as Vite's logger prints a warning when colour is on.
 */
const yellow = (message: string): string => styleText('yellow', message, { validateStream: false })

describe('the plugin warnings the used-atoms tests read', () => {
  it('control: the yellow stand-in carries colour codes', () => {
    expect(yellow(MESSAGE)).not.toBe(MESSAGE)
  })

  it('reads a warning printed in colour as the plugin wrote it', () => {
    expect(pluginWarnings([yellow(MESSAGE)])).toEqual([MESSAGE])
  })

  it('leaves out a warning another plugin printed, in colour or not', () => {
    const other = '[plugin vite:css] a warning of its own'

    expect(pluginWarnings([yellow(other), other])).toEqual([])
  })
})
