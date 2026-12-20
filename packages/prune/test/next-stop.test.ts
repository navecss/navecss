/* eslint-disable unicorn/no-null -- a child process reports a missing exit code or signal as null */
/**
 * What counts as a build the layer order check stopped: exit code 1 on every cell, and on
 * Turbopack with Next.js 16.2.0 also any other end once Next.js printed the build error with Nave's
 * stop in it, since it ends that build in its own teardown, by a signal or a code. A run with no
 * Nave line, no build error, exit code 0, or any other end on another cell is not a stop.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'

import type { CellOf, Ended } from './helpers/next-stop.ts'

import { makeDirectory } from './helpers/leftovers.ts'
import { PACKAGE_ROOT } from './helpers/next-process.ts'
import { isStopBuild } from './helpers/next-stop.ts'

const TURBOPACK_FLOOR: CellOf = {
  bundler: 'turbopack',
  name: 'turbopack, 16.2.0',
  version: 'floor',
}
const WEBPACK_FLOOR = { ...TURBOPACK_FLOOR, bundler: 'webpack', name: 'webpack, 16.2.0' } as const
const TURBOPACK_NEWEST = {
  ...TURBOPACK_FLOOR,
  name: 'turbopack, newest',
  version: 'newest',
} as const

const STOPPED =
  '⨯ Failed to run runAfterProductionCompile: Nave stopped the build: 1 problem, listed above.\n\n> Build error occurred\n[Error: Nave stopped the build: 1 problem, listed above.]\n'

const exited = (code: number | null, signal: Ended['signal'], output = STOPPED): Ended => ({
  code,
  signal,
  output,
})

type Predicate = (run: Ended, cell: CellOf) => boolean

/**
 * The runs a stop build is not, each with the cell it ends on.
 */
const REJECTED: readonly (readonly [string, Ended, CellOf])[] = [
  [
    'a signal with no line of Nave',
    exited(null, 'SIGABRT', '> Build error occurred\n'),
    TURBOPACK_FLOOR,
  ],
  [
    'a signal before the build error was printed',
    exited(null, 'SIGABRT', '⨯ Nave stopped the build: 1 problem, listed above.\n'),
    TURBOPACK_FLOOR,
  ],
  ['SIGABRT on webpack', exited(null, 'SIGABRT'), WEBPACK_FLOOR],
  ['SIGSEGV on webpack', exited(null, 'SIGSEGV'), WEBPACK_FLOOR],
  ['exit code 134 on webpack', exited(134, null), WEBPACK_FLOOR],
  ['SIGABRT on the newest Next.js', exited(null, 'SIGABRT'), TURBOPACK_NEWEST],
  ['exit code 2 on the newest Next.js', exited(2, null), TURBOPACK_NEWEST],
  ['exit code 1 with no line of Nave on Turbopack 16.2.0', exited(1, null, 'x\n'), TURBOPACK_FLOOR],
  ['exit code 1 with no line of Nave on webpack', exited(1, null, 'x\n'), WEBPACK_FLOOR],
  [
    'exit code 1 with no line of Nave on the newest Next.js',
    exited(1, null, 'x\n'),
    TURBOPACK_NEWEST,
  ],
  ['exit code 0', exited(0, null), TURBOPACK_FLOOR],
  [
    'exit code 2 with no build error',
    exited(2, null, 'Nave stopped the build: x\n'),
    TURBOPACK_FLOOR,
  ],
]

/**
 * The ends that count on Turbopack with Next.js 16.2.0 once both lines are in the output.
 */
const ACCEPTED: readonly (readonly [string, Ended])[] = [
  ['SIGABRT', exited(null, 'SIGABRT')],
  ['SIGKILL', exited(null, 'SIGKILL')],
  ['SIGSEGV', exited(null, 'SIGSEGV')],
  ['exit code 134', exited(134, null)],
  ['exit code 2', exited(2, null)],
]

/**
 * The predicate's source with one change, as a scratch copy, to run the rows against.
 */
async function variant(find: string, replacement: string): Promise<Predicate> {
  const file = path.join(import.meta.dirname, 'helpers/next-stop.ts')
  const text = readFileSync(file, 'utf8')
  if (text.split(find).length !== 2) throw new Error(`the predicate holds no single ${find}`)
  const directory = makeDirectory(PACKAGE_ROOT, '.nave-stop-mutant-')
  const copy = path.join(directory, 'next-stop.ts')
  writeFileSync(
    copy,
    text.replace(find, () => replacement),
  )
  const loaded = (await import(/* @vite-ignore */ copy)) as { isStopBuild: Predicate }
  return loaded.isStopBuild
}

/**
 * The titles of the controls the predicate gets wrong.
 */
function caughtBy(isStop: Predicate): string[] {
  return REJECTED.filter(([, run, cell]) => isStop(run, cell)).map(([name]) => name)
}

describe('a build the layer order check stops', () => {
  it('is exit code 1 on every cell', () => {
    for (const cell of [TURBOPACK_FLOOR, WEBPACK_FLOOR, TURBOPACK_NEWEST]) {
      expect(isStopBuild(exited(1, null), cell)).toBe(true)
    }
  })

  it.each(ACCEPTED)(
    'is %s after the stop on Turbopack with Next.js 16.2.0, and the output names it',
    (name, run) => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
      try {
        expect(isStopBuild(run, TURBOPACK_FLOOR)).toBe(true)
        expect(warn).toHaveBeenCalledTimes(1)
        const line = String(warn.mock.calls[0]?.[0])
        expect(line).toContain(name === 'SIGABRT' ? 'SIGABRT' : name.replace('exit code ', 'exit '))
        expect(line).toContain('turbopack, 16.2.0')
        expect(line).toContain('not exit 1')
      } finally {
        warn.mockRestore()
      }
    },
  )

  it('does not name an end on a build that exited 1', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      expect(isStopBuild(exited(1, null), TURBOPACK_FLOOR)).toBe(true)
      expect(warn).not.toHaveBeenCalled()
    } finally {
      warn.mockRestore()
    }
  })

  it.each(REJECTED)('is not %s', (_name, run, cell) => {
    expect(isStopBuild(run, cell)).toBe(false)
  })

  it('M-any-cell: a predicate with no cell restriction is caught by the webpack control', async () => {
    const mutant = await variant('!isEndingCell(cell) ||', '')

    expect(caughtBy(mutant)).toContain('SIGABRT on webpack')
  })

  it('M-no-build-error: a predicate that does not need the build error is caught by its control', async () => {
    const mutant = await variant('run.output.includes(BUILD_ERROR) &&', '')

    expect(caughtBy(mutant)).toContain('a signal before the build error was printed')
  })

  it('M-exit-one: a predicate that takes exit 1 with no line of Nave is caught by its controls', async () => {
    const mutant = await variant(
      'if (!run.output.includes(NAVE_STOP)) return false',
      'if (run.code !== 1 && !run.output.includes(NAVE_STOP)) return false',
    )

    expect(caughtBy(mutant)).toEqual([
      'exit code 1 with no line of Nave on Turbopack 16.2.0',
      'exit code 1 with no line of Nave on webpack',
      'exit code 1 with no line of Nave on the newest Next.js',
    ])
  })
})
