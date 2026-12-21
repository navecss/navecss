/**
 * `startDev()` picks a free port and hands it to `next dev --port`. The port is free when it is
 * picked and taken when the server binds it, and another process can take it in between: Next.js
 * then exits with EADDRINUSE, since it moves to another port only when none was given. These rows
 * run a stand-in for `next` that answers the way Next.js does, so each case is certain rather than
 * left to a race.
 */
import type * as ChildProcessModule from 'node:child_process'
import type { ChildProcess } from 'node:child_process'

import { mkdirSync, writeFileSync } from 'node:fs'
import { createServer as createHttpServer } from 'node:http'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as Leftovers from './helpers/leftovers.ts'

import { makeDirectory } from './helpers/leftovers.ts'
import { hasEnded } from './helpers/next-dev-process.ts'
import { startDev } from './helpers/next-dev.ts'
import { pause } from './helpers/next-process.ts'

/**
 * Every process the helpers started in this row, in order. They are counted here, in this process,
 * so a count is exact when a row asserts it: a process that has not yet booted has already counted.
 */
const spawned = vi.hoisted((): ChildProcess[] => [])
/**
 * Runs right after each start, while the call that made it is still under way.
 */
const afterSpawn = vi.hoisted(() => ({ run: (): void => {} }))
/**
 * Every signal the server helpers send to a process group in this row, in order, as a pair of the
 * group's id and the signal. What `leftovers.ts` sends itself, as a row or a file ends, is not
 * among them.
 */
const signalled = vi.hoisted((): [number, string][] => [])

vi.mock('node:child_process', async (importOriginal) => {
  const original = await importOriginal<typeof ChildProcessModule>()
  const spawn = ((...args: Parameters<typeof original.spawn>) => {
    const child = original.spawn(...args)
    spawned.push(child)
    afterSpawn.run()
    return child
  }) as typeof original.spawn
  return { ...original, spawn }
})

vi.mock('./helpers/leftovers.ts', async (importOriginal) => {
  const original = await importOriginal<typeof Leftovers>()
  const signalGroup = (pid: number, signal: NodeJS.Signals): void => {
    signalled.push([pid, signal])
    original.signalGroup(pid, signal)
  }
  return { ...original, signalGroup }
})

beforeEach(() => {
  spawned.length = 0
  signalled.length = 0
  afterSpawn.run = () => {}
})

/**
 * A stand-in for `next`'s bin. It counts its starts in a file beside it, and for as many starts as
 * that directory's `refusals` file says it exits the way Next.js does when its port is taken (or,
 * with `other` in `reason`, the way it does for any other failure; with `slow-port`, it binds its port
 * a second after it started, as a real server still booting does, and exits that way only if the
 * port is taken by then). Then it serves one line of text on its port, on the address `--hostname`
 * names or every address without it, and prints the address line Next.js prints once it listens.
 */
const STAND_IN = `const fs = require('node:fs')
const http = require('node:http')
const path = require('node:path')
const here = path.join(__dirname, '../..')
const port = Number(process.argv[process.argv.indexOf('--port') + 1])
const at = process.argv.indexOf('--hostname')
const host = at === -1 ? undefined : process.argv[at + 1]
const started = path.join(here, 'started')
const count = fs.existsSync(started) ? Number(fs.readFileSync(started, 'utf8')) + 1 : 1
fs.writeFileSync(started, String(count))
const refusals = Number(fs.readFileSync(path.join(here, 'refusals'), 'utf8'))
const reason = fs.readFileSync(path.join(here, 'reason'), 'utf8')
const refuse = () => {
  console.error(' ⨯ Failed to start server')
  if (reason === 'other') console.error('Error: something else went wrong')
  else console.error('Error: listen EADDRINUSE: address already in use :::' + port)
  process.exit(1)
}
const serve = () => {
  const server = http.createServer((request, response) => response.end('stand-in'))
  server.once('error', refuse)
  server.listen(port, host, () => {
    console.log('   - Local:        http://' + (host ?? 'localhost') + ':' + port)
  })
}
if (count > refusals) serve()
else if (reason === 'slow-port') setTimeout(serve, 1000)
else refuse()
`

/**
 * A directory holding the stand-in `next`, refusing to start `refusals` times for `reason`.
 */
function standIn(refusals: number, reason: 'port' | 'other' | 'slow-port' = 'port'): string {
  const root = makeDirectory(tmpdir(), 'nave-next-stand-in-')
  mkdirSync(path.join(root, 'dist/bin'), { recursive: true })
  writeFileSync(path.join(root, 'dist/bin/next'), STAND_IN)
  writeFileSync(path.join(root, 'refusals'), String(refusals))
  writeFileSync(path.join(root, 'reason'), reason)
  return root
}

/**
 * Waits until `isDone` holds.
 */
async function untilTrue(isDone: () => boolean): Promise<void> {
  while (!isDone()) await pause(25)
}

/**
 * The port `child` was given with `--port`.
 */
function portOf(child: ChildProcess): number {
  return Number(child.spawnargs[child.spawnargs.indexOf('--port') + 1])
}

describe('startDev() when the port it picked is taken before the server binds it', () => {
  it('starts the server again on another port', async () => {
    const root = standIn(1)
    const server = await startDev([], root, { nextRoot: root })
    try {
      await untilTrue(() => hasEnded(spawned[0]!))
      // The port the first server lost stays taken, so the free port the next start is given is
      // another one.
      const lost = portOf(spawned[0]!)
      const holder = createServer()
      await new Promise<void>((resolve) => holder.listen(lost, '127.0.0.1', resolve))
      try {
        // Settled whatever the checks below find, so a failed check leaves nothing unhandled.
        const page = Promise.allSettled([server.get('/')])
        await untilTrue(() => spawned.length === 2)
        expect(portOf(spawned[1]!)).not.toBe(lost)
        expect(await page).toEqual([
          { status: 'fulfilled', value: { status: 200, text: 'stand-in' } },
        ])
        expect(spawned).toHaveLength(2)
        expect(server.origin).toBe(`http://127.0.0.1:${portOf(spawned[1]!)}`)
      } finally {
        holder.close()
      }
    } finally {
      await server.stop()
    }
  })

  it('never answers with what another process serves on the port it lost', async () => {
    const root = standIn(1, 'slow-port')
    const server = await startDev([], root, { nextRoot: root })
    // Another process takes the port while the server is still starting, and answers on it.
    const foreign = createHttpServer((_request, response) => response.end('foreign'))
    await new Promise<void>((resolve, reject) => {
      foreign.once('error', reject)
      foreign.listen(Number(new URL(server.origin).port), '127.0.0.1', resolve)
    })
    try {
      expect(await server.get('/')).toEqual({ status: 200, text: 'stand-in' })
      expect(spawned).toHaveLength(2)
    } finally {
      await server.stop()
      await new Promise<void>((resolve) => foreign.close(() => resolve()))
    }
  })

  it('starts it again on each of several takes in a row', async () => {
    const root = standIn(3)
    const server = await startDev([], root, { nextRoot: root })
    try {
      expect(await server.get('/')).toEqual({ status: 200, text: 'stand-in' })
      expect(spawned).toHaveLength(4)
    } finally {
      await server.stop()
    }
  })

  it('stops trying after five takes, leaving the last exit to report', async () => {
    const root = standIn(Infinity)
    const server = await startDev([], root, { nextRoot: root })
    try {
      await expect(server.get('/')).rejects.toThrow(/next dev exited:[\s\S]*EADDRINUSE/)
      expect(spawned).toHaveLength(5)
    } finally {
      await server.stop()
    }
  })
})

describe('startDev() starting a server again while other calls are under way', () => {
  it('starts one server, not one per request, when two requests find the port taken', async () => {
    const root = standIn(1)
    const server = await startDev([], root, { nextRoot: root })
    try {
      await untilTrue(() => hasEnded(spawned[0]!))
      // Both requests then find the server already gone, at the same moment.
      const pages = await Promise.all([server.get('/'), server.get('/')])
      expect(pages.map((page) => page.text)).toEqual(['stand-in', 'stand-in'])
      expect(spawned).toHaveLength(2)
    } finally {
      await server.stop()
    }
  })

  it('starts nothing once it has been stopped, even when a request was deciding to', async () => {
    const root = standIn(1)
    const server = await startDev([], root, { nextRoot: root })
    await untilTrue(() => hasEnded(spawned[0]!))
    const page = server.get('/')
    await server.stop()
    await expect(page).rejects.toThrow(/next dev exited:[\s\S]*EADDRINUSE/)
    expect(spawned).toHaveLength(1)
  })

  it('stops the server a start under way starts, when the stop comes while it starts', async () => {
    const root = standIn(1)
    const server = await startDev([], root, { nextRoot: root })
    await untilTrue(() => hasEnded(spawned[0]!))
    let stopped: Promise<void> | undefined
    afterSpawn.run = () => {
      stopped = server.stop()
    }
    const page = Promise.allSettled([server.get('/')])
    await untilTrue(() => stopped !== undefined)
    await stopped
    await page
    expect(spawned).toHaveLength(2)
    expect(hasEnded(spawned[1]!)).toBe(true)
  })

  it('kills each process group once, when a stop interrupts a start', async () => {
    const root = standIn(1)
    const server = await startDev([], root, { nextRoot: root })
    await untilTrue(() => hasEnded(spawned[0]!))
    const page = server.get('/')
    await server.stop()
    await expect(page).rejects.toThrow(/next dev exited:/)
    const kills = signalled.filter(([, signal]) => signal === 'SIGKILL').map(([pid]) => pid)
    expect(kills).toEqual([...new Set(kills)])
    expect(kills).toEqual(spawned.map((child) => child.pid))
  })
})

describe('control: a server that fails to start for another reason', () => {
  it('is not started again, and its exit is reported', async () => {
    const root = standIn(1, 'other')
    const server = await startDev([], root, { nextRoot: root })
    try {
      await expect(server.get('/')).rejects.toThrow(/next dev exited:[\s\S]*something else/)
    } finally {
      await server.stop()
    }
  })

  it('control: a server whose port stays free starts once', async () => {
    const root = standIn(0)
    const server = await startDev([], root, { nextRoot: root })
    try {
      expect(await server.get('/')).toEqual({ status: 200, text: 'stand-in' })
      expect(spawned).toHaveLength(1)
    } finally {
      await server.stop()
    }
  })
})
