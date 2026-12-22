/**
 * AC-layer-order-strict-06: the rows of `uncheckedLayerOrder` live in files of their own, so the
 * layer order check's existing rows run as they were written. Every test file of core and prune
 * that names an `AC-layer-order-strict-` id is named `layer-order-strict-*`, and none of those
 * files is one of the existing rows' files. That those rows pass is the test run itself, where
 * each of them runs unedited.
 */
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { REPO_ROOT } from './support/readme.ts'

const STRICT_ID = 'AC-layer-order-strict-'

/**
 * The tracked and untracked test files of core and prune that hold `needle`, repository-relative.
 */
function filesHolding(needle: string): string[] {
  const output = execFileSync(
    'git',
    ['grep', '--untracked', '-l', '-F', needle, '--', 'packages/core/test', 'packages/prune/test'],
    { cwd: REPO_ROOT, encoding: 'utf8' },
  )
  return output.split('\n').filter((line) => line !== '')
}

describe('AC-layer-order-strict-06: the new rows live in files keyed for them', () => {
  it('AC-layer-order-strict-06: every file naming an AC-layer-order-strict- id is a layer-order-strict file', () => {
    const files = filesHolding(STRICT_ID)
    const elsewhere = files.filter((file) => !path.basename(file).startsWith('layer-order-strict-'))

    expect(files.length).toBeGreaterThan(0)
    expect(elsewhere).toEqual([])
  })
})
