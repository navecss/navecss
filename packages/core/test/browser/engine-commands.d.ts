/**
 * The browser command `vitest.browser.engines.config.ts` adds: it sets the media the page is
 * rendered under, so a row can be read under print emulation. Runs in Node, through Playwright.
 */
import 'vitest/browser'

declare module 'vitest/browser' {
  interface BrowserCommands {
    emulateMedia: (media: 'print' | 'screen') => Promise<void>
  }
}
