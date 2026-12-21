/**
 * The `next` process behind a dev server: started on a free port, started again on another one
 * when that port was taken before it bound it, and stopped by its process group's id.
 */
import { type ChildProcess, spawn } from 'node:child_process'
import { createServer } from 'node:net'

import { forgetGroup, isGroupRunning, signalGroup, trackGroup } from './leftovers.ts'
import { nextCommand, nextEnvironment, pause } from './next-process.ts'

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
export function hasEnded(child: ChildProcess): boolean {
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
 * How many starts a server gets in all, the first included, when each one finds its port taken
 * before it binds it.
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
  /**
   * Stops the server and what it left running. Stopping it again waits for the first stop and sends
   * no signal of its own, since the process group's id may be another process's by then.
   */
  readonly stop: () => Promise<void>
}

/**
 * Spawns `next` with `args` and `--port` set to a free port in `cwd`, in its own process group,
 * tracked so it stops with this process. It listens on `127.0.0.1`, the address requests go to:
 * left to listen on every address, it would share the port on macOS with a process that took
 * `127.0.0.1` alone, and that process would answer the requests.
 */
async function spawnServer(
  args: readonly string[],
  cwd: string,
  nextRoot: string | undefined,
): Promise<Started> {
  const port = await freePort()
  const flags = [...args, '--hostname', '127.0.0.1', '--port', String(port)]
  const child = spawn(process.execPath, nextCommand(flags, nextRoot), {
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
  let stopping: Promise<void> | undefined
  const stop = (): Promise<void> => (stopping ??= stopGroup(child, exited))
  return { child, port, output: () => output, exited, closed, stop }
}

interface Running {
  /**
   * The server that is running now, or the last one that ran.
   */
  readonly current: () => Started
  readonly isStopped: () => boolean
  /**
   * Starts the server again on another free port when it exited because its port was taken, up to
   * `PORT_TRIES` starts in all. Calls that overlap share one start.
   */
  readonly startAgain: () => Promise<void>
  /**
   * Stops the server, after any start under way. Stopping it again waits for the first stop.
   */
  readonly stop: () => Promise<void>
}

/**
 * Runs `next` with `args` in `cwd` on a free port, ready to start it again on another one.
 */
export async function runOnFreePort(
  args: readonly string[],
  cwd: string,
  nextRoot: string | undefined,
): Promise<Running> {
  let current = await spawnServer(args, cwd, nextRoot)
  let starts = 1
  let isStopped = false
  let restarting: Promise<void> | undefined
  let stopping: Promise<void> | undefined
  // The exit can come before the last of what it printed has been read.
  const isPortTaken = async (): Promise<boolean> => {
    if (!hasEnded(current.child) || starts >= PORT_TRIES) return false
    await current.closed()
    return current.output().includes(PORT_TAKEN)
  }
  const startAgainIfPortTaken = async (): Promise<void> => {
    if (!(await isPortTaken())) return
    // The exited server's group is stopped first, so nothing it left holds on.
    await current.stop()
    // A stop that came in meanwhile leaves the server stopped.
    if (isStopped) return
    current = await spawnServer(args, cwd, nextRoot)
    starts += 1
  }
  const startAgain = async (): Promise<void> => {
    const start = (restarting ??= startAgainIfPortTaken())
    try {
      await start
    } finally {
      if (restarting === start) restarting = undefined
    }
  }
  const stop = (): Promise<void> => {
    isStopped = true
    stopping ??= (async () => {
      // A start under way finishes first, so the server it starts is the one stopped.
      await restarting
      await current.stop()
    })()
    return stopping
  }
  return { current: () => current, isStopped: () => isStopped, startAgain, stop }
}
