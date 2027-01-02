/**
 * `next dev` on a project whose links loop: what a page shows after a change, and whether its rule
 * follows. The page is read first. Where it does not show the change, the server lost the event of
 * the write, and the step says nothing of the package: it is void. Not a test file and registers no
 * tests.
 */
import type { DevServer } from './next-dev.ts'

import { sentFor } from './dev-sent.ts'
import { before } from './next-dev.ts'
import { pause } from './next-process.ts'

const VOID = 'void: the page does not show the change'

/**
 * A void row runs again on a fresh server, three times in all.
 */
export const RETRY_ON_VOID = { count: 2, condition: new RegExp(VOID, 'u') }

const CLASS_MS = 60_000
const RULE_MS = 30_000

/**
 * Whether CSS, or a script that holds CSS as text, has a rule for the class.
 */
function hasRule(sent: string, className: string): boolean {
  return new RegExp(String.raw`\.${className}(?:\\n|\s)*\{`, 'u').test(sent)
}

/**
 * Whether `isDone` comes to hold within `ms`. A request that fails, or is not answered in that time,
 * does not hold.
 */
async function didHold(isDone: () => Promise<boolean>, ms: number): Promise<boolean> {
  const deadline = Date.now() + ms
  while (Date.now() < deadline) {
    try {
      if (await before(isDone(), deadline, () => new Error('no answer'))) return true
    } catch {
      // The page is being built, or answers with an error: the next turn finds out.
    }
    await pause(500)
  }
  return false
}

/**
 * Expects the page at `route` to show the class of an atom, and what is sent with it to hold the
 * atom's rule within 30 seconds of that.
 */
export async function expectShown(
  server: DevServer,
  route: string,
  className: string,
): Promise<void> {
  const isShown = async (): Promise<boolean> => {
    const { text } = await server.get(route)
    return new RegExp(`class="(?:[^"]* )?${className}[ "]`, 'u').test(text)
  }
  const printed = (): string => server.output().slice(-2000)
  if (!(await didHold(isShown, CLASS_MS))) {
    throw new Error(`${VOID}: ${route} without ${className}\n${printed()}`)
  }
  const isRuleSent = async (): Promise<boolean> => hasRule(await sentFor(server, route), className)
  if (!(await didHold(isRuleSent, RULE_MS))) {
    throw new Error(`${route} shows ${className} and its rule does not follow\n${printed()}`)
  }
}

/**
 * Waits for the first answer, which builds the page: its status, and the classes and rules of
 * `classNames`.
 */
export async function expectServed(
  server: DevServer,
  route: string,
  classNames: readonly string[],
): Promise<void> {
  const { status, text } = await server.get(route)
  if (status !== 200) throw new Error(`${route} answers ${status}\n${text.slice(0, 2000)}`)
  for (const className of classNames) await expectShown(server, route, className)
}

/**
 * Expects what is sent with the page at `route` to hold no rule for the class, before anything uses
 * it. A rule that is there from the start would pass `expectShown` without the change.
 */
export async function expectNoRule(
  server: DevServer,
  route: string,
  className: string,
): Promise<void> {
  if (hasRule(await sentFor(server, route), className)) {
    throw new Error(`${route} has the rule of ${className} before anything uses it`)
  }
}
