import type { BrowserConfigOptions } from 'vitest/node'

import { playwright, type PlaywrightProviderOptions } from '@vitest/browser-playwright'
import path from 'node:path'
import { defineConfig } from 'vitest/config'

const ENGINES = ['chromium', 'firefox', 'webkit'] as const

const SETTING_FILE = 'test/browser/engines/font-size-setting.engines.test.ts'
const INVALID_FILE = 'test/browser/engines/invalid-state.engines.test.ts'

const browser = (
  engines: readonly (typeof ENGINES)[number][],
  options: PlaywrightProviderOptions = {},
): BrowserConfigOptions => ({
  enabled: true,
  headless: true,
  provider: playwright(options),
  instances: engines.map((engine) => ({ browser: engine })),
})

/**
 * The rows that run in all three engines Playwright ships: Chromium, Firefox and WebKit
 * (`test/browser/engines/`). They read the lengths the built sheets give at several root font
 * sizes, which each engine rounds and resolves on its own. They are in their own configuration so
 * that the rest of the browser suite, which names Chromium alone in `vitest.browser.config.ts`,
 * does not start running in two more engines.
 *
 * - `ratio-1` runs every file at one device pixel per CSS pixel.
 * - `ratio-2` runs the invalid state again at two, where a border can fall on half a CSS pixel.
 * - The last two read a page that sets no root size of its own, in a browser whose user asked for
 *   24px text. Firefox takes that as a preference at launch; Chromium takes it from the test, over
 *   the DevTools protocol. WebKit offers Playwright neither.
 */
export default defineConfig({
  test: {
    // Each config keeps its own cache directory: see `vitest.browser.config.ts`.
    fsModuleCachePath: path.resolve(import.meta.dirname, 'node_modules/.vitest-cache/engines'),
    // The focus belongs to the page, so two files never run at once in it.
    fileParallelism: false,
    projects: [
      {
        extends: true,
        test: {
          name: 'ratio-1',
          include: ['test/browser/engines/**/*.engines.test.ts'],
          exclude: [SETTING_FILE],
          provide: { pixelRatio: 1 },
          browser: browser(ENGINES),
        },
      },
      {
        extends: true,
        test: {
          name: 'ratio-2',
          include: [INVALID_FILE],
          provide: { pixelRatio: 2 },
          browser: browser(ENGINES, { contextOptions: { deviceScaleFactor: 2 } }),
        },
      },
      {
        extends: true,
        test: {
          name: 'large-text-chromium',
          include: [SETTING_FILE],
          provide: { pixelRatio: 1 },
          browser: browser(['chromium']),
        },
      },
      {
        extends: true,
        test: {
          name: 'large-text-firefox',
          include: [SETTING_FILE],
          provide: { pixelRatio: 1 },
          browser: browser(['firefox'], {
            launchOptions: { firefoxUserPrefs: { 'font.size.variable.x-western': 24 } },
          }),
        },
      },
    ],
  },
})
