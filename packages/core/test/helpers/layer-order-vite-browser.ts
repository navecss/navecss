/* eslint-disable unicorn/isolated-functions -- the callbacks of page.evaluate run in the browser, where the DOM globals exist */
/**
 * The browser that says what a built page of the layer order criteria computes. It serves the
 * bundle a build kept, the app's `public/` files, and the other site's stylesheets a row names, so
 * a page is loaded whether or not its build failed. Not a test file.
 */
import type { Browser, Page } from 'playwright'

import path from 'node:path'

import type { PageApp, PageBuild } from './layer-order-vite.ts'

import { launchChromium } from './vite-browser.ts'

/**
 * What a page computes: `HOLDS` when both probes compute `block`, `INVERTED` when one computes
 * `none` (a layer of the page fell below Nave's atomic layer), and how many times each other
 * site's URL was fetched.
 */
export interface Computed {
  readonly verdict: 'HOLDS' | 'INVERTED'
  readonly fetched: Readonly<Record<string, number>>
}

const ORIGIN = 'https://nave.test'

const TYPES: Readonly<Record<string, string>> = {
  '.css': 'text/css',
  '.html': 'text/html',
  '.js': 'text/javascript',
}

/**
 * The text of `name` from the bundle, or from the app's `public/` directory.
 */
function servedText(
  build: PageBuild,
  publicFiles: Readonly<Record<string, string>>,
  name: string,
): string | undefined {
  return build.files[name] ?? publicFiles[`public/${name}`]
}

/**
 * Serves the bundle and the other site's stylesheets to `page`, counting each other-site fetch.
 */
async function serve(
  page: Page,
  build: PageBuild,
  app: PageApp,
  fetched: Record<string, number>,
): Promise<void> {
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.origin === ORIGIN) {
      const name = decodeURIComponent(url.pathname.slice(1))
      const text = servedText(build, app.files, name)
      if (text === undefined) return route.fulfill({ status: 404 })
      return route.fulfill({ body: text, contentType: TYPES[path.extname(name)] ?? 'text/plain' })
    }
    fetched[url.href] = (fetched[url.href] ?? 0) + 1
    const css = app.external?.[url.href]
    if (css === undefined) return route.fulfill({ status: 404 })
    return route.fulfill({ body: css, contentType: 'text/css' })
  })
}

/**
 * Loads `page` of the build (by default `index.html`) and reads both probes, after the page sets
 * `globalThis.lazyDone` when `isLazy`, and under the `media` it names.
 */
export async function computedOf(
  browser: Browser,
  build: PageBuild,
  app: PageApp,
  options: {
    readonly isLazy?: boolean
    readonly media?: 'print' | 'screen'
    readonly page?: string
    /**
     * A script expression the page must make true before the probes are read.
     */
    readonly waitFor?: string
  } = {},
): Promise<Computed> {
  const page = await browser.newPage()
  try {
    const fetched: Record<string, number> = {}
    await serve(page, build, app, fetched)
    if (options.media) await page.emulateMedia({ media: options.media })
    await page.goto(`${ORIGIN}/${options.page ?? 'index.html'}`, { waitUntil: 'load' })
    if (options.isLazy === true) await page.waitForFunction(() => 'lazyDone' in globalThis)
    if (options.waitFor !== undefined) await page.waitForFunction(options.waitFor)
    const displays = await page.evaluate(() =>
      ['probe-o', 'probe-c'].map((id) => {
        const element = document.querySelector(`#${id}`)
        if (element === null) throw new Error(`the page has no #${id} to read`)
        return getComputedStyle(element).display
      }),
    )
    return { verdict: displays.includes('none') ? 'INVERTED' : 'HOLDS', fetched }
  } finally {
    await page.close()
  }
}

/**
 * Starts Chromium for a file of rows.
 */
export async function startBrowser(): Promise<Browser> {
  return launchChromium()
}

/**
 * What `page` of the build computes, as `computedOf` loads it.
 */
export async function verdictOf(
  browser: Browser,
  build: PageBuild,
  app: PageApp,
  options: Parameters<typeof computedOf>[3] = {},
): Promise<Computed['verdict']> {
  const { verdict } = await computedOf(browser, build, app, options)
  return verdict
}
