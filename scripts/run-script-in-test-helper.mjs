// Shared by `check-no-orphaned-chunks.test.mjs` and `check-no-pending-changesets.test.mjs`, which
// each carried their own copy of this function before it was extracted here. Named without a
// `.test.mjs` suffix so `scripts:test` (`node --test scripts/*.test.mjs`) does not collect it as
// a test file.
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync } from 'node:fs'
import path from 'node:path'

/**
 * Runs a script as its own process against a scratch workspace root, by copying it into
 * `<rootDir>/scripts/` (the script resolves its own ROOT from its own location, one directory
 * up), together with the comparator these scripts import. Returns `{ status, out }` with stdout and
 * stderr concatenated.
 */
export function runScriptIn(scriptPath, rootDir) {
  const scriptsDir = path.join(rootDir, 'scripts')
  mkdirSync(scriptsDir, { recursive: true })
  const copied = path.join(scriptsDir, path.basename(scriptPath))
  copyFileSync(scriptPath, copied)
  const comparator = 'compare-code-units.mjs'
  copyFileSync(path.join(path.dirname(scriptPath), comparator), path.join(scriptsDir, comparator))
  try {
    const stdout = execFileSync(process.execPath, [copied], { encoding: 'utf8' })
    return { status: 0, out: stdout }
  } catch (error) {
    return { status: error.status, out: `${error.stdout ?? ''}${error.stderr ?? ''}` }
  }
}
