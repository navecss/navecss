import path from 'node:path'
import { defineConfig } from 'vitest/config'

/**
 * The rows that hold a stylesheet's `@nave` problems. Next.js sets `TURBOPACK` in the process that
 * runs PostCSS on its default bundler, and core's PostCSS plugin reports a problem differently
 * there, so these rows run a second time with it set.
 */
const DIRECTIVE_ROWS = [
  'test/directive-turbopack.test.ts',
  'test/nave-beside-tailwind.test.ts',
  'test/plugin-directive-problems.test.ts',
  'test/plugin-layer-sheet.test.ts',
  'test/plugin-never-throws.test.ts',
  'test/plugin-stylesheet-records.test.ts',
  'test/plugin-without-wrapper.test.ts',
]

export default defineConfig({
  test: {
    // Vitest's own default is one directory at the workspace root that every package deletes at
    // once when the lockfile changes, which fails a package with ENOTEMPTY. Each config keeps its own.
    fsModuleCachePath: path.resolve(import.meta.dirname, 'node_modules/.vitest-cache/default'),
    environment: 'node',
    // A V8 garbage-collector crash in Node 24's baseline compiler (nodejs/node#62393) can kill a
    // test worker with SIGSEGV. Remove this once the pinned Node carries the fix.
    execArgv: ['--no-sparkplug'],
    // A row here builds or reads a whole app: 24.4 s in a forced `ci:check` at a load of 10 to 20,
    // against the 20 s it had. No row asserts how long it takes, so the budget only has to outlast a
    // loaded machine; a hang is still bounded by the job's own timeout.
    testTimeout: 240_000,
    // The same budget for a hook, which has Vitest's own 10 s otherwise: some files load every edited
    // copy of the check in one `beforeAll`, which went past 10 s on a loaded machine.
    hookTimeout: 240_000,
    // Stops what a row left running and removes what a file left on disk, as each ends.
    setupFiles: ['test/helpers/leftovers-hooks.ts'],
    coverage: {
      // Measure and report only — no thresholds are configured, and none should be added here.
      enabled: true,
      provider: 'v8',
      reporter: ['text', 'html', 'lcov'],
      reportsDirectory: './coverage',
    },
    projects: [
      // A shell that exports TURBOPACK would otherwise decide which way every row runs.
      {
        extends: true,
        test: {
          name: 'node',
          include: ['test/**/*.test.ts'],
          exclude: ['test/chromium/**', 'test/build/**'],
          env: { TURBOPACK: '' },
        },
      },
      {
        extends: true,
        test: { name: 'turbopack', include: DIRECTIVE_ROWS, env: { TURBOPACK: '1' } },
      },
      // The rows that run a real `next build`, `next dev` or `next start`, run by `test:build` on
      // their own: each starts Next.js workers, and beside the other suites they slow those
      // past their timeouts.
      {
        extends: true,
        test: { name: 'build', include: ['test/build/**/*.test.ts'], env: { TURBOPACK: '' } },
      },
      // The rows that read what a browser computes, run by `test:browser` where Chromium is installed.
      {
        extends: true,
        test: { name: 'chromium', include: ['test/chromium/**/*.test.ts'], env: { TURBOPACK: '' } },
      },
    ],
  },
})
