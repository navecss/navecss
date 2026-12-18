/**
 * A running `next dev`, driven over HTTP and stopped by its process group's id.
 */
import { type ChildProcess, spawn } from 'node:child_process'
import { createServer } from 'node:net'

import { forgetGroup, isGroupRunning, signalGroup, trackGroup } from './leftovers.ts'
import { nextCommand, nextEnvironment, pause } from './next-process.ts'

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
   * What the server printed so far.
   */
  readonly output: () => string
  /**
   * Requests `route` and returns the response's text, waiting until the server answers.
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
 * A free TCP port on the loopback interface.
 */
function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      server.close(() => {
        if (typeof address === 'object' && address !== null) resolve(address.port)
        else reject(new Error('no port'))
      })
    })
  })
}

/**
 * Whether the server process has ended, by its own exit or by a signal.
 */
function hasEnded(child: ChildProcess): boolean {
  return child.exitCode !== null || child.signalCode !== null
}

/**
 * Stops the server by its process group's id, waiting for it to exit, then stops what its workers
 * left running.
 */
async function stopGroup(child: ChildProcess, exited: Promise<void>): Promise<void> {
  if (child.pid === undefined) return
  if (!hasEnded(child)) {
    signalGroup(child.pid, 'SIGTERM')
    await exited
  }
  // The workers `next` starts got the same signal and need a moment to finish what they write;
  // what is still running after that is stopped.
  for (let tries = 0; isGroupRunning(child.pid) && tries < 50; tries += 1) await pause(100)
  signalGroup(child.pid, 'SIGKILL')
  forgetGroup(child.pid)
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
 * How many times a server whose port was taken before it bound it starts again on another one.
 */
const PORT_TRIES = 5

/**
 * The error Next.js exits with when the port it was given is taken.
 */
const PORT_TAKEN = 'EADDRINUSE'

interface Started {
  readonly child: ChildProcess
  readonly port: number
  readonly output: () => string
  readonly exited: Promise<void>
  /**
   * Settles once the server's output has all been read, or a second after it exited: a worker it
   * left holding the pipe cannot hold the wait.
   */
  readonly closed: () => Promise<void>
}

/**
 * Spawns `next` with `args` and `--port` set to a free port in `cwd`, in its own process group,
 * tracked so it stops with this process.
 */
async function spawnServer(
  args: readonly string[],
  cwd: string,
  nextRoot: string | undefined,
): Promise<Started> {
  const port = await freePort()
  const child = spawn(process.execPath, nextCommand([...args, '--port', String(port)], nextRoot), {
    cwd,
    env: nextEnvironment(),
    stdio: ['ignore', 'pipe', 'pipe'],
    // Its own process group, so the server and the workers it starts stop together.
    detached: true,
  })
  // Stopped with this process, whatever ends it.
  if (child.pid !== undefined) trackGroup(child.pid)
  let output = ''
  child.stdout.on('data', (chunk: Buffer) => (output += chunk.toString()))
  child.stderr.on('data', (chunk: Buffer) => (output += chunk.toString()))
  const exited = new Promise<void>((resolve) => child.once('exit', () => resolve()))
  const read = new Promise<void>((resolve) => child.once('close', () => resolve()))
  const closed = async (): Promise<void> => {
    await exited
    await Promise.race([read, pause(1000)])
  }
  return { child, port, output: () => output, exited, closed }
}

/**
 * Starts `next dev` (or `next start`, for a built app) with `args` in `cwd`, on a free port, with
 * the `next` installed at `nextRoot` or the workspace's.
 *
 * The port is free when it is picked and can be taken before the server binds it. Next.js moves
 * to another port by itself only when none was given, so a server that exits with EADDRINUSE is
 * started again on another free port, up to `PORT_TRIES` starts in all, when a request finds it
 * gone. Any other exit is reported by that request.
 */
export async function startDev(
  args: readonly string[],
  cwd: string,
  options: { readonly command?: 'dev' | 'start'; readonly nextRoot?: string } = {},
): Promise<DevServer> {
  const { command = 'dev', nextRoot } = options
  let current = await spawnServer([command, ...args], cwd, nextRoot)
  let starts = 1
  let isStopped = false
  let stopping: Promise<void> | undefined
  const output = (): string => current.output()
  // The exit can come before the last of what it printed has been read.
  const isPortTaken = async (): Promise<boolean> => {
    if (!hasEnded(current.child) || starts >= PORT_TRIES) return false
    await current.closed()
    return current.output().includes(PORT_TAKEN)
  }
  const startAgain = async (): Promise<void> => {
    // The exited server's group is stopped first, so nothing it left holds on.
    await stopGroup(current.child, current.exited)
    current = await spawnServer([command, ...args], cwd, nextRoot)
    starts += 1
  }
  const get = async (route: string): Promise<{ status: number; text: string }> => {
    for (;;) {
      if (!isStopped && (await isPortTaken())) await startAgain()
      if (hasEnded(current.child)) throw new Error(`next dev exited:\n${output()}`)
      try {
        const response = await fetch(`http://127.0.0.1:${current.port}${route}`)
        return { status: response.status, text: await response.text() }
      } catch {
        await pause(250)
      }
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
    waitForCss({ css, output, isStopped: () => isStopped }, route, text, options)
  const stop = (): Promise<void> => {
    isStopped = true
    // Once: stopping it again waits for the first stop and signals nothing.
    stopping ??= stopGroup(current.child, current.exited)
    return stopping
  }
  return {
    // Read when it is used: a server started again listens on another port.
    get origin() {
      return `http://127.0.0.1:${current.port}`
    },
    output,
    get,
    css,
    untilCss,
    stop,
  }
}
