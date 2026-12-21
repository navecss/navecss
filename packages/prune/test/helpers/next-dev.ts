/**
 * A running `next dev`, driven over HTTP and stopped by its process group's id.
 */
import { hasEnded, runOnFreePort } from './next-dev-process.ts'
import { pause } from './next-process.ts'

const STYLESHEET_LINK = /<link[^>]+href="([^"]+\.css[^"]*)"/g

interface UntilCssOptions {
  /**
   * How long to wait for the text, 240 seconds when omitted.
   */
  readonly deadlineMs?: number
  /**
   * How long to pause between two requests, one second when omitted.
   */
  readonly intervalMs?: number
  /**
   * Writes the watched file again. A dev server on a busy machine can lose the watcher event of
   * an edit, and then nothing it serves changes: this runs after every tenth check.
   */
  readonly rewrite?: () => void
}

export interface DevServer {
  /**
   * The server's origin, such as `http://127.0.0.1:3000`.
   */
  readonly origin: string
  /**
   * What the server printed so far. After a start on another port, that is what the server started
   * last printed.
   */
  readonly output: () => string
  /**
   * Requests `route` and returns the response's text, waiting until the server answers. It asks
   * only once the server has printed the address line naming its port, so a page another process
   * serves on that port is never taken for the server's own. Fails with what the server printed
   * when it has not answered within 240 seconds.
   */
  readonly get: (route: string) => Promise<{ readonly status: number; readonly text: string }>
  /**
   * The CSS the page at `route` links, concatenated.
   */
  readonly css: (route: string) => Promise<string>
  /**
   * Requests `route` again until the CSS it links holds `text`, or until the server is stopped.
   * Fails with what the server printed once `deadlineMs` has passed.
   */
  readonly untilCss: (route: string, text: string, options?: UntilCssOptions) => Promise<void>
  /**
   * Stops the server by its process group's id. Stopping it again does nothing.
   */
  readonly stop: () => Promise<void>
}

/**
 * The result of `request`, or a rejection with `failure` once `deadline` has passed: a server that
 * accepts a request and never answers it cannot hold the wait past its deadline.
 */
export async function before<Value>(
  request: Promise<Value>,
  deadline: number,
  failure: () => Error,
): Promise<Value> {
  let timer: NodeJS.Timeout | undefined
  const late = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(failure()), Math.max(0, deadline - Date.now()))
  })
  try {
    return await Promise.race([request, late])
  } finally {
    clearTimeout(timer)
  }
}

/**
 * How long a request waits for the server to print its address line and answer, the same as
 * `untilCss` waits by default: past it, the request fails with what the server printed.
 */
const ANSWER_DEADLINE_MS = 240_000

/**
 * Whether `output` holds the address line Next.js prints once it listens (`- Local:` and a URL)
 * naming `port`. Until it does, whatever answers on the port is another process: one that took the
 * port after it was picked and before the server bound it.
 */
function hasNamedPort(output: string, port: number): boolean {
  return new RegExp(String.raw`- Local:\s+\S+:${port}(?!\d)`, 'u').test(output)
}

/**
 * Requests `route` until the CSS it links holds `text`: the body of `DevServer.untilCss`.
 */
async function waitForCss(
  server: {
    readonly css: (route: string) => Promise<string>
    readonly isStopped: () => boolean
    readonly output: () => string
  },
  route: string,
  text: string,
  options: UntilCssOptions = {},
): Promise<void> {
  const { deadlineMs = 240_000, intervalMs = 1000, rewrite } = options
  const deadline = Date.now() + deadlineMs
  const failure = (): Error =>
    new Error(
      `${route} did not serve CSS holding ${text} within ${deadlineMs} ms:\n${server.output()}`,
    )
  for (let check = 1; !server.isStopped(); check += 1) {
    const served = await before(server.css(route), deadline, failure)
    if (served.includes(text)) return
    if (Date.now() >= deadline) throw failure()
    if (check % 10 === 0) rewrite?.()
    await pause(intervalMs)
  }
}

/**
 * Starts `next dev` (or `next start`, for a built app) with `args` in `cwd`, on a free port, with
 * the `next` installed at `nextRoot` or the workspace's.
 *
 * The port is free when it is picked and can be taken before the server binds it. Next.js moves
 * to another port by itself only when none was given, so a server that exits with EADDRINUSE is
 * started again on another free port when a request finds it gone. Any other exit is reported by
 * that request. A process that takes the port and answers on it is never taken for the server: a
 * request waits for the server's own address line naming the port. The wait is in the request and
 * not here, so a stand-in for `next` that never prints that line can still be started and stopped.
 */
export async function startDev(
  args: readonly string[],
  cwd: string,
  options: { readonly command?: 'dev' | 'start'; readonly nextRoot?: string } = {},
): Promise<DevServer> {
  const { command = 'dev', nextRoot } = options
  const server = await runOnFreePort([command, ...args], cwd, nextRoot)
  const output = (): string => server.current().output()
  const get = async (route: string): Promise<{ status: number; text: string }> => {
    const deadline = Date.now() + ANSWER_DEADLINE_MS
    for (;;) {
      if (!server.isStopped()) await server.startAgain()
      const { child, port, output: printed } = server.current()
      if (hasEnded(child)) throw new Error(`next dev exited:\n${output()}`)
      if (Date.now() >= deadline) {
        throw new Error(
          `next dev did not answer ${route} on port ${port}, or print an address line naming it, within ${ANSWER_DEADLINE_MS} ms:\n${output()}`,
        )
      }
      if (hasNamedPort(printed(), port)) {
        try {
          const response = await fetch(`http://127.0.0.1:${port}${route}`)
          return { status: response.status, text: await response.text() }
        } catch {
          // Not answering yet, or not any more: the next turn finds out which.
        }
      }
      await pause(250)
    }
  }
  const css = async (route: string): Promise<string> => {
    const page = await get(route)
    const hrefs = page.text
      .matchAll(STYLESHEET_LINK)
      .map((match) => match[1]!)
      .toArray()
    const sheets = await Promise.all(hrefs.map((href) => get(href)))
    return sheets.map((sheet) => sheet.text).join('\n')
  }
  const untilCss = (route: string, text: string, options?: UntilCssOptions): Promise<void> =>
    waitForCss({ css, output, isStopped: server.isStopped }, route, text, options)
  return {
    // Read when it is used: a server started again listens on another port.
    get origin() {
      return `http://127.0.0.1:${server.current().port}`
    },
    output,
    get,
    css,
    untilCss,
    stop: server.stop,
  }
}
