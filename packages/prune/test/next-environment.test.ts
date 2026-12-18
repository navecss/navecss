/**
 * The environment the real-build helper runs `next` with: none of the test runner's own
 * variables, and no `TURBOPACK`, which Next.js sets itself for the bundler it runs. An empty
 * `TURBOPACK` left in place would survive `next build --turbopack` and tell the PostCSS worker it
 * is not on Turbopack.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'

import { nextEnvironment } from './helpers/next-process.ts'

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('the environment next runs with in the real-build rows', () => {
  it.each([
    ['empty', ''],
    ['set', '1'],
  ])('holds no TURBOPACK when the test process has it %s', (_case, value) => {
    vi.stubEnv('TURBOPACK', value)
    expect(Object.hasOwn(nextEnvironment(), 'TURBOPACK')).toBe(false)
  })

  it('holds none of the test runner variables, and turns telemetry off', () => {
    vi.stubEnv('VITEST', 'true')
    vi.stubEnv('NODE_ENV', 'test')
    const env = nextEnvironment()
    expect(env.VITEST).toBeUndefined()
    expect(env.NODE_ENV).toBeUndefined()
    expect(env.NEXT_TELEMETRY_DISABLED).toBe('1')
  })

  // Next.js 16.4 asks `@vercel/detect-agent` whether an AI agent started it, and when one did and
  // the installed version has a known advisory, it ends a successful `next build` with a
  // SecurityFatalError and exit 1, and stops `next dev` with it once its advisory check returns.
  // CI sets none of these, so a run from an agent's shell would red every real-build row that CI
  // passes.
  it.each([
    'AI_AGENT',
    'ANTIGRAVITY_AGENT',
    'AUGMENT_AGENT',
    'CLAUDECODE',
    'CLAUDE_CODE',
    'CLAUDE_CODE_IS_COWORK',
    'CODEX_CI',
    'CODEX_SANDBOX',
    'CODEX_THREAD_ID',
    'COPILOT_ALLOW_ALL',
    'COPILOT_GITHUB_TOKEN',
    'COPILOT_MODEL',
    'CURSOR_AGENT',
    'CURSOR_EXTENSION_HOST_ROLE',
    'CURSOR_TRACE_ID',
    'GEMINI_CLI',
    'OPENCODE_CLIENT',
    'REPL_ID',
  ])('holds no %s, which tells Next.js an AI agent started it', (name) => {
    vi.stubEnv(name, '1')
    expect(Object.hasOwn(nextEnvironment(), name)).toBe(false)
  })
})
