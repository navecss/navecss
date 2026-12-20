/* eslint-disable unicorn/no-null -- a child process reports a missing exit code or signal as null */
/**
 * What counts as a build the layer order check stopped: exit code 1 on every cell, and on
 * Turbopack with Next.js 16.2.0 also the abort Next.js dies by now and then after it printed the
 * stop. Every other signal, code and cell is not a stop, and a predicate that took any signal is
 * caught.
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
    'SIGABRT with no line of Nave',
    exited(null, 'SIGABRT', '> Build error occurred\n'),
    TURBOPACK_FLOOR,
  ],
  [
    'SIGABRT before the build error was printed',
    exited(null, 'SIGABRT', '⨯ Nave stopped the build: 1 problem, listed above.\n'),
    TURBOPACK_FLOOR,
  ],
  ['SIGKILL', exited(null, 'SIGKILL'), TURBOPACK_FLOOR],
  ['SIGSEGV', exited(null, 'SIGSEGV'), TURBOPACK_FLOOR],
  ['SIGABRT on webpack', exited(null, 'SIGABRT'), WEBPACK_FLOOR],
  ['SIGABRT on the newest Next.js', exited(null, 'SIGABRT'), TURBOPACK_NEWEST],
  ['exit code 0', exited(0, null), TURBOPACK_FLOOR],
  ['exit code 2', exited(2, null), TURBOPACK_FLOOR],
  ['exit code 134 (the abort as a shell reports it)', exited(134, null), TURBOPACK_FLOOR],
]

/**
 * The predicate's source with every signal taken, as a scratch copy, to run the rows against.
 */
async function anySignalVariant(): Promise<Predicate> {
  const file = path.join(import.meta.dirname, 'helpers/next-stop.ts')
  const text = readFileSync(file, 'utf8')
  const find = "run.signal === 'SIGABRT' &&"
  if (text.split(find).length !== 2)
    throw new Error('the predicate no longer holds its signal test')
  const directory = makeDirectory(PACKAGE_ROOT, '.nave-stop-mutant-')
  const copy = path.join(directory, 'next-stop.ts')
  writeFileSync(copy, text.replace(find, 'run.signal !== null &&'))
  const loaded = (await import(/* @vite-ignore */ copy)) as { isStopBuild: Predicate }
  return loaded.isStopBuild
}

describe('a build the layer order check stops', () => {
  it('is exit code 1 on every cell', () => {
    for (const cell of [TURBOPACK_FLOOR, WEBPACK_FLOOR, TURBOPACK_NEWEST]) {
      expect(isStopBuild(exited(1, null), cell)).toBe(true)
    }
  })

  it('is the abort after the stop on Turbopack with Next.js 16.2.0, and the output names it', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      expect(isStopBuild(exited(null, 'SIGABRT'), TURBOPACK_FLOOR)).toBe(true)
      expect(warn).toHaveBeenCalledTimes(1)
      expect(String(warn.mock.calls[0]?.[0])).toContain('SIGABRT')
      expect(String(warn.mock.calls[0]?.[0])).toContain('turbopack, 16.2.0')
    } finally {
      warn.mockRestore()
    }
  })

  it('does not name the abort on a build that exited 1', () => {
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

  it('M-any-signal: a predicate that takes any signal is caught by the SIGKILL control', async () => {
    const mutant = await anySignalVariant()
    const caught = REJECTED.filter(([, run, cell]) => mutant(run, cell)).map(([name]) => name)

    expect(caught).toContain('SIGKILL')
    expect(caught).toContain('SIGSEGV')
  })
})
