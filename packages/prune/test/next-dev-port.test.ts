/**
 * `startDev()` picks a free port and hands it to `next dev --port`. The port is free when it is
 * picked and taken when the server binds it, and another process can take it in between: Next.js
 * then exits with EADDRINUSE, since it moves to another port only when none was given. These rows
 * run a stand-in for `next` that answers the way Next.js does, so each case is certain rather than
 * left to a race.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { makeDirectory } from './helpers/leftovers.ts'
import { startDev } from './helpers/next-dev.ts'
import { pause } from './helpers/next-process.ts'

/**
 * A stand-in for `next`'s bin. It counts its starts in a file beside it, and for as many starts as
 * that directory's `refusals` file says it exits the way Next.js does when its port is taken (or,
 * with `other` in `reason`, the way it does for any other failure). Then it serves one line of text
 * on its port and prints the address line Next.js prints once it listens.
 */
const STAND_IN = `const fs = require('node:fs')
const http = require('node:http')
const path = require('node:path')
const here = path.join(__dirname, '../..')
const port = Number(process.argv[process.argv.indexOf('--port') + 1])
const started = path.join(here, 'started')
const count = fs.existsSync(started) ? Number(fs.readFileSync(started, 'utf8')) + 1 : 1
fs.writeFileSync(started, String(count))
const refusals = Number(fs.readFileSync(path.join(here, 'refusals'), 'utf8'))
const reason = fs.readFileSync(path.join(here, 'reason'), 'utf8')
if (count <= refusals) {
  console.error(' ⨯ Failed to start server')
  if (reason === 'other') console.error('Error: something else went wrong')
  else console.error('Error: listen EADDRINUSE: address already in use :::' + port)
  process.exit(1)
}
http.createServer((request, response) => response.end('stand-in')).listen(port, () => {
  console.log('   - Local:        http://localhost:' + port)
})
`

/**
 * A directory holding the stand-in `next`, refusing to start `refusals` times for `reason`.
 */
function standIn(refusals: number, reason: 'port' | 'other' = 'port'): string {
  const root = makeDirectory(tmpdir(), 'nave-next-stand-in-')
  mkdirSync(path.join(root, 'dist/bin'), { recursive: true })
  writeFileSync(path.join(root, 'dist/bin/next'), STAND_IN)
  writeFileSync(path.join(root, 'refusals'), String(refusals))
  writeFileSync(path.join(root, 'reason'), reason)
  return root
}

/**
 * How many times the stand-in at `root` has started.
 */
function starts(root: string): number {
  const file = path.join(root, 'started')
  return existsSync(file) ? Number(readFileSync(file, 'utf8')) : 0
}

/**
 * Waits until the server has printed `text`.
 */
async function printed(server: { output: () => string }, text: string): Promise<void> {
  while (!server.output().includes(text)) await pause(25)
}

describe('startDev() when the port it picked is taken before the server binds it', () => {
  it('starts the server again on another port', async () => {
    const root = standIn(1)
    const server = await startDev([], root, { nextRoot: root })
    try {
      expect(await server.get('/')).toEqual({ status: 200, text: 'stand-in' })
    } finally {
      await server.stop()
    }
  })

  it('starts it again on each of several takes in a row', async () => {
    const root = standIn(3)
    const server = await startDev([], root, { nextRoot: root })
    try {
      expect(await server.get('/')).toEqual({ status: 200, text: 'stand-in' })
    } finally {
      await server.stop()
    }
  })

  it('stops trying after five takes, leaving the last exit to report', async () => {
    const root = standIn(Infinity)
    const server = await startDev([], root, { nextRoot: root })
    try {
      await expect(server.get('/')).rejects.toThrow(/next dev exited:[\s\S]*EADDRINUSE/)
      expect(starts(root)).toBe(5)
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
      await printed(server, 'EADDRINUSE')
      // Both requests then find the server already gone, at the same moment.
      await pause(500)
      const pages = await Promise.all([server.get('/'), server.get('/')])
      expect(pages.map((page) => page.text)).toEqual(['stand-in', 'stand-in'])
      expect(starts(root)).toBe(2)
    } finally {
      await server.stop()
    }
  })

  it('starts nothing once it has been stopped, even when a request was deciding to', async () => {
    const root = standIn(1)
    const server = await startDev([], root, { nextRoot: root })
    await printed(server, 'EADDRINUSE')
    await pause(500)
    const page = server.get('/')
    await server.stop()
    await expect(page).rejects.toThrow(/next dev exited:[\s\S]*EADDRINUSE/)
    expect(starts(root)).toBe(1)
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
    } finally {
      await server.stop()
    }
  })
})
