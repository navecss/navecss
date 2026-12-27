/**
 * AC-scaling-lengths-21: each run of these files is in the engine its instance names, so the three
 * instances are three different engines.
 */
import { describe, expect, it } from 'vitest'
import { server } from 'vitest/browser'

/**
The engine a page is in, from what each one alone says about itself.
 */
const engineOf = (agent: string): string => {
  if (agent.includes('Firefox/')) return 'firefox'
  return agent.includes('Chrome/') ? 'chromium' : 'webkit'
}

describe('AC-scaling-lengths-21 covers: R13 (the rows run in three engines)', () => {
  it('runs in the engine the instance names', () => {
    expect(engineOf(navigator.userAgent)).toBe(server.browser)
  })
})
