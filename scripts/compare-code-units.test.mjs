import assert from 'node:assert/strict'
import { test } from 'node:test'

import { compareCodeUnits } from './compare-code-units.mjs'

test('compareCodeUnits orders two strings, and calls equal ones equal', () => {
  assert.ok(compareCodeUnits('a', 'b') < 0)
  assert.ok(compareCodeUnits('b', 'a') > 0)
  assert.equal(compareCodeUnits('a', 'a'), 0)
})

test('compareCodeUnits puts an upper-case letter first, where a locale order would not', () => {
  assert.ok(new Intl.Collator('en').compare('Zed', 'abc') > 0)
  assert.deepEqual(['abc', 'Zed'].sort(compareCodeUnits), ['Zed', 'abc'])
})
