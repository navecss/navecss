/**
 * A record is the same whatever the locale of the machine that wrote it, so a cache restored on
 * another machine, or a build run from a terminal in another language, is not taken for a change.
 */
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { makeProject, pageCalling, registerIsolation } from './helpers/plugin-fixtures.ts'

registerIsolation()

const SCRIPT = path.join(import.meta.dirname, 'helpers/locale-run.ts')

interface LocaleRun {
  readonly locale: string
  /**
   * The record as JSON text, so a comparison sees the order of its keys.
   */
  readonly record: string
  readonly stale?: string
}

/**
 * Runs `locale-run.ts` on the project at `dir` in a process whose locale is `locale`.
 */
function runIn(locale: string, mode: 'check' | 'write', dir: string): LocaleRun {
  const run = spawnSync(process.execPath, [SCRIPT, mode, dir], {
    encoding: 'utf8',
    env: { ...process.env, LC_ALL: `${locale}.UTF-8` },
  })
  expect(run.status, run.stderr).toBe(0)
  const read = JSON.parse(run.stdout) as LocaleRun
  expect(read.locale, 'LC_ALL took effect in the spawned process').toBe(locale.replace('_', '-'))
  return read
}

describe('a project with folders named chip and hover', () => {
  // Czech sorts "ch" as a letter after "h", so `chip` follows `hover` there and precedes it in
  // English, unless the order is by code unit. The import of `card` has the record keep a digest
  // of the files beside it whose names start with `card.`.
  const files = {
    'app/chip/page.tsx': `import '../../components/card'\n${pageCalling('process.env.A')}`,
    'app/hover/page.tsx': pageCalling('process.env.A'),
    'components/card.chip.tsx': '',
    'components/card.hover.tsx': '',
    'components/card.tsx': '',
  }

  it('leaves the same record in English and in Czech', () => {
    const { dir } = makeProject(files)
    const english = runIn('en_US', 'write', dir)
    const czech = runIn('cs_CZ', 'write', dir)
    expect(czech.record).toBe(english.record)
  })

  it.each([
    ['en_US', 'cs_CZ'],
    ['cs_CZ', 'en_US'],
  ])('is not stale when built in %s and checked in %s', (built, checked) => {
    const { dir } = makeProject(files)
    expect(runIn(built, 'write', dir).stale).toBeUndefined()
    expect(runIn(checked, 'check', dir).stale).toBeUndefined()
  })
})
