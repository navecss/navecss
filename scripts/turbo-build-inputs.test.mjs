import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

/**
 * The files Turborepo hashes for the build of `@navecss/tokens`, relative to that package.
 */
function buildInputs() {
  const result = spawnSync(
    path.join(ROOT, 'node_modules', '.bin', 'turbo'),
    ['run', 'build', '--filter=@navecss/tokens', '--dry=json'],
    { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  )
  assert.equal(result.status, 0, result.stderr)
  const { tasks } = JSON.parse(result.stdout.slice(result.stdout.indexOf('{')))
  const task = tasks.find(({ taskId }) => taskId === '@navecss/tokens#build')
  return Object.keys(task.inputs)
}

test('AC-token-atoms-09: the build of @navecss/tokens runs again when only a file of core changes', () => {
  // The build scans core's source into the shipped manifest, so a cached build is a stale manifest.
  const inputs = buildInputs()
  for (const file of ['src/token-atoms.ts', 'src/atoms.ts', 'src/reset.css', 'package.json']) {
    assert.ok(inputs.includes(`../core/${file}`), `../core/${file} is not an input`)
  }
  assert.ok(inputs.includes('tokens.json'), "the package's own files are still inputs")
})
