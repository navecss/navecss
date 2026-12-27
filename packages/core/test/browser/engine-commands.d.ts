/**
 * The browser commands `vitest.browser.engines.config.ts` adds: one sets the media the page is
 * rendered under, so a row can be read under print emulation, and one sets what the page is told
 * the visitor prefers, `null` for the browser's own. Both run in Node, through Playwright.
 */
import 'vitest/browser'

declare module 'vitest/browser' {
  interface BrowserCommands {
    emulateMedia: (media: 'print' | 'screen') => Promise<void>
    emulatePreferences: (preferences: {
      colorScheme?: 'dark' | 'light' | null
      reducedMotion?: 'reduce' | null
    }) => Promise<void>
  }
}
