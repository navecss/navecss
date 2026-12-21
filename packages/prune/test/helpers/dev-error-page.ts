import type { Page } from 'playwright'

import { expect } from 'vitest'

import { pause } from './next-process.ts'

/**
 * Next.js on webpack (seen on 16.2.0 and 16.4.1) sometimes answers the browser's first request for
 * `/` with a 500 after finding one of its own manifests empty, such as
 * `.next/dev/server/next-font-manifest.json` while its compiler rewrites it, and printing either
 * `SyntaxError: Unexpected end of JSON input` or `Error: Manifest file is empty`. The test's own
 * request for the same route, made just before, got 200. The 500 page has no stylesheet, so a row
 * that waits for a rule in the open document could only wait out its deadline. When the server
 * printed one of those two while it answered, the page is loaded again, since the manifest is
 * whole a moment later. Any other server error, or one of those after every load, ends the
 * attempt at once with the server's output; the row runs again, once and from a fresh app, only
 * after the second.
 */

const MANIFEST_READS = [
  { printed: 'SyntaxError: Unexpected end of JSON input', named: 'Unexpected end of JSON input' },
  { printed: 'Error: Manifest file is empty', named: 'Manifest file is empty' },
] as const

/**
 * The retry of such a row: a failed attempt runs again only when its message holds the sentence
 * that names one of those reads after a 500. The server's own output, which follows the sentence,
 * can never trigger a retry.
 */
export const RETRY_ON_MANIFEST_READ = {
  count: 1,
  condition: /answered 500 and Next\.js printed "/u,
}

/**
 * How many times the page is loaded in all while each load answers 500 after a manifest read.
 */
const LOADS_ON_MANIFEST_READ = 3

/**
 * How long to wait before loading the page again, so the compiler can finish writing the manifest.
 */
const RELOAD_PAUSE_MS = 500

/**
 * How long the server's output must stay unchanged before an error answer's output is read, and
 * how many such checks to make at most: what it printed while it answered can still be in the pipe
 * when the page has loaded.
 */
const SETTLE_CHECK_MS = 100
const SETTLE_CHECKS = 10

const earlier = new Set<string>()

/**
 * Prints a note when an earlier attempt of `row` ended on a manifest read, since vitest drops what
 * a failed attempt printed.
 */
function noteEarlierAttempt(row: string): void {
  if (!earlier.delete(row)) return
  // eslint-disable-next-line no-console -- the output of a run that retried is where the 500 is named
  console.warn('An earlier attempt of this row ended with Next.js answering 500 (a manifest read)')
}

/**
 * Waits until `output` stops growing, for at most `SETTLE_CHECKS` checks.
 */
async function settle(output: () => string): Promise<void> {
  for (let check = 0; check < SETTLE_CHECKS; check += 1) {
    const length = output().length
    await pause(SETTLE_CHECK_MS)
    if (output().length === length) return
  }
}

/**
 * Loads `url` in `page` once. Resolves to the status, the manifest read the server printed while it
 * answered this load (only then), and all the server printed so far.
 */
async function loadOnce(
  page: Pick<Page, 'goto'>,
  url: string,
  output: () => string,
): Promise<{
  readonly printed: string
  readonly read: (typeof MANIFEST_READS)[number] | undefined
  readonly status: number
}> {
  const logged = output().length
  const response = await page.goto(url, { waitUntil: 'load' })
  const status = response?.status() ?? 0
  if (status >= 500) await settle(output)
  const printed = output()
  const during = printed.slice(logged)
  const read = MANIFEST_READS.find(({ printed: text }) => during.includes(text))
  return { status, read, printed }
}

/**
 * Opens `url` in `page`, once the dev server has answered it. A 500 after one of the manifest
 * reads loads the page again after a short pause, up to `LOADS_ON_MANIFEST_READ` loads, with a
 * note each time. Any other server error, or that one on every load, ends the attempt: the failure
 * says which address answered and what the server printed. When the server printed one of the
 * manifest reads, the attempt that follows prints a note, since vitest drops what a failed attempt
 * printed.
 */
export async function openPage(
  page: Pick<Page, 'goto'>,
  url: string,
  output: () => string,
): Promise<void> {
  const row = expect.getState().currentTestName ?? ''
  noteEarlierAttempt(row)
  for (let load = 1; ; load += 1) {
    const { status, read, printed } = await loadOnce(page, url, output)
    if (status < 500) return
    if (read && status === 500 && load < LOADS_ON_MANIFEST_READ) {
      // eslint-disable-next-line no-console -- the one trace a passing run keeps of the 500
      console.warn(
        `${url} answered 500 after Next.js found one of its manifests empty ("${read.named}"), and was loaded again`,
      )
      await pause(RELOAD_PAUSE_MS)
      continue
    }
    if (read && status === 500) earlier.add(row)
    throw new Error(
      `${url} ${read ? `answered ${status} and Next.js printed "${read.named}"` : `answered ${status}`}, so the browser got an error page with no stylesheet:\n${printed.slice(-2000)}`,
    )
  }
}
