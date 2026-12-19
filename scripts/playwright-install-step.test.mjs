/**
 * The `test:browser` job downloads three browser engines before it runs a test, and that download
 * has stalled to the job's cap on three runs in one day, each passing on a re-run. The step
 * therefore has its own `timeout-minutes`, well under the job's, and runs the install twice, each
 * attempt under `timeout`, so a stalled mirror fails fast and the second attempt gets a chance
 * instead of eating the job. Read as plain text, as `workflow-timeouts.test.mjs` does; the step's
 * script is run against stand-ins for `pnpm`, `timeout`, `pgrep` and `sleep` to see what it does
 * on each outcome, and one row runs the real `pgrep` with the arguments the step gives it.
 */
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { chmodSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const WORKFLOW = path.join(ROOT, '.github', 'workflows', 'code-quality.yml')
const STEP = "- name: Install Playwright's browser engines"

/**
 * The lines of the step `STEP` in `text`, from its `- name:` line to the line before the next step
 * of the same job.
 */
function stepLines(text) {
  const lines = text.split(/\r?\n/)
  const start = lines.findIndex((line) => line.trim() === STEP)
  if (start === -1) return []
  const indent = lines[start].indexOf('-')
  const rest = lines.slice(start + 1)
  const end = rest.findIndex(
    (line) =>
      line.trim() !== '' && line.search(/\S/) <= indent && !line.trimStart().startsWith('#'),
  )
  return [lines[start], ...(end === -1 ? rest : rest.slice(0, end))]
}

/**
 * The step's `timeout-minutes`, or `undefined`.
 */
function stepTimeout(lines) {
  const found = lines.map((line) => /^\s+timeout-minutes:\s*(\d+)\s*$/.exec(line)).find(Boolean)
  return found ? Number(found[1]) : undefined
}

/**
 * The step's `run` script, dedented: a block (`run: |`) or a single line. `undefined` when the step
 * has none.
 */
function stepScript(lines) {
  const single = lines.map((line) => /^\s+run:\s+([^|\s].*)$/.exec(line)).find(Boolean)
  if (single) return single[1]
  const start = lines.findIndex((line) => /^\s+run:\s*\|\s*$/.test(line))
  if (start === -1) return undefined
  const body = lines.slice(start + 1).filter((line) => !line.trimStart().startsWith('#'))
  const indent = body[0]?.search(/\S/) ?? 0
  return body.map((line) => line.slice(indent)).join('\n')
}

const lines = stepLines(readFileSync(WORKFLOW, 'utf8'))

test('control: the step is found, and a workflow without it has no lines', () => {
  assert.ok(lines.length > 1)
  assert.deepEqual(stepLines('jobs:\n  a:\n    steps:\n      - run: x\n'), [])
})

test('the install step has its own timeout, well under the job’s', () => {
  const minutes = stepTimeout(lines)

  assert.ok(minutes !== undefined, 'the step sets no timeout-minutes')
  assert.ok(minutes <= 15, `the step's ${minutes} minutes is not well under the job's 30`)
})

test('the install step still installs the three engines in one command', () => {
  assert.match(stepScript(lines) ?? '', /playwright install --with-deps chromium firefox webkit/)
})

/**
 * Runs the step's script with a `pnpm` that exits with the next of `codes`, a `timeout` that
 * records its arguments and runs the command it wraps, a `pgrep` that finds a process on its first
 * `held` calls and none after, and a `sleep` that records how long it was asked to sleep and
 * returns at once. Resolves to the script's exit code, how many times the install ran, what
 * `timeout`, `pgrep` and `sleep` were given, and `events`: in order, each install (`run`) and what
 * each `pgrep` found (`held` or `free`).
 */
function runScript(codes, { held = 0 } = {}) {
  const script = stepScript(lines)
  assert.ok(script !== undefined, 'the step has no run script')
  const directory = mkdtempSync(path.join(tmpdir(), 'playwright-step-'))
  try {
    const bin = (name, body) => {
      writeFileSync(path.join(directory, name), `#!/bin/bash\n${body}\n`)
      chmodSync(path.join(directory, name), 0o755)
    }
    writeFileSync(path.join(directory, 'codes'), codes.join('\n'))
    bin(
      'pnpm',
      [
        `echo run >> "${directory}/runs"`,
        `echo run >> "${directory}/events"`,
        `n=$(wc -l < "${directory}/runs")`,
        `exit "$(sed -n "\${n}p" "${directory}/codes")"`,
      ].join('\n'),
    )
    bin(
      'timeout',
      `echo "$*" >> "${directory}/timeouts"\nwhile [[ "$1" == -* ]]; do shift; done\nshift\nexec "$@"`,
    )
    bin(
      'pgrep',
      [
        `echo "$*" >> "${directory}/pgrep-args"`,
        `if (( $(wc -l < "${directory}/pgrep-args") <= ${held} )); then`,
        `  echo held >> "${directory}/events"; echo 4242; exit 0`,
        'fi',
        `echo free >> "${directory}/events"; exit 1`,
      ].join('\n'),
    )
    bin('sleep', `echo "$1" >> "${directory}/sleeps"`)
    const file = path.join(directory, 'step.sh')
    writeFileSync(file, `PATH="${directory}:$PATH"\n${script}`)
    // The runner's shell for a step with no `shell:` key.
    const result = spawnSync('bash', ['-e', file], { encoding: 'utf8' })
    const read = (name) => {
      try {
        return readFileSync(path.join(directory, name), 'utf8').split('\n').filter(Boolean)
      } catch {
        return []
      }
    }
    return {
      code: result.status,
      runs: read('runs').length,
      timeouts: read('timeouts'),
      pgrep: read('pgrep-args'),
      sleeps: read('sleeps').map(Number),
      events: read('events'),
    }
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
}

test('an install that succeeds runs once', () => {
  const outcome = runScript([0])

  assert.equal(outcome.code, 0)
  assert.equal(outcome.runs, 1)
})

test('an install that stalls once runs again, and the step passes when the second attempt does', () => {
  const outcome = runScript([124, 0])

  assert.equal(outcome.code, 0)
  assert.equal(outcome.runs, 2)
})

test('an install that fails twice fails the step after two attempts and no more', () => {
  const outcome = runScript([124, 124, 0])

  assert.notEqual(outcome.code, 0)
  assert.equal(outcome.runs, 2)
})

test('each attempt runs under timeout, cut off after five minutes and killed thirty seconds later', () => {
  const outcome = runScript([124, 0])

  assert.equal(outcome.timeouts.length, 2)
  for (const given of outcome.timeouts) assert.match(given, /^--kill-after=30s 5m pnpm /)
})

/**
 * A `held` no run reaches: `pgrep` finds a process every time it is asked.
 */
const ALWAYS = 1_000_000

/**
 * The seconds the script sleeps between attempts when a package manager never exits.
 */
const longestWait = () =>
  runScript([124, 124], { held: ALWAYS }).sleeps.reduce((sum, seconds) => sum + seconds, 0)

test('the step’s own limit outlasts both attempts, their kill-after grace and the wait between them', () => {
  const given = /timeout --kill-after=(\d+)s (\d+)m /.exec(stepScript(lines) ?? '')
  assert.ok(given, 'no timeout with --kill-after and a limit in minutes')
  const [graceSeconds, attemptMinutes] = [Number(given[1]), Number(given[2])]
  const waitSeconds = longestWait()
  const minutes = stepTimeout(lines)
  assert.ok(minutes !== undefined, 'the step sets no timeout-minutes')
  assert.ok(
    minutes * 60 > 2 * (attemptMinutes * 60 + graceSeconds) + waitSeconds,
    `the step's ${minutes} minutes cut off the second attempt (2 x (${attemptMinutes} min + ${graceSeconds} s) + ${waitSeconds} s)`,
  )
})

// An attempt cut off by `timeout` can leave its `apt-get` running: Playwright runs it under `sudo`,
// which the signal does not bring down with it. That `apt-get` holds dpkg's lock, and the second
// attempt's own `apt-get` fails on the lock at once (a run on 2026-12-11 failed so, three seconds
// into its second attempt). So the second attempt first waits for it.
test('a second attempt starts once the first attempt’s apt-get and dpkg have exited', () => {
  const outcome = runScript([124, 0], { held: 2 })

  assert.equal(outcome.code, 0)
  assert.deepEqual(outcome.events, ['run', 'held', 'held', 'free', 'run'])
})

test('the wait looks for processes named exactly apt-get or dpkg, not names that only contain one', () => {
  const outcome = runScript([124, 0], { held: 1 })

  assert.ok(outcome.pgrep.length > 0, 'the script never looked')
  for (const given of outcome.pgrep) assert.equal(given, '-x apt-get|dpkg')
})

/**
 * The flags and pattern the step's script gives `pgrep`, as written, or `undefined`.
 */
function pgrepArguments(script) {
  const found = /\bpgrep (-x) '([^']+)'/.exec(script ?? '')
  return found ? [found[1], found[2]] : undefined
}

// The stand-in `pgrep` above records what the script gives it. This row runs the real one with
// those arguments against processes named `apt-get`, `dpkg` and `dpkg-deb` (links to `sleep`, so
// each process takes the link's name), so a pattern the real `pgrep` reads differently, such as
// an escaped `\|`, fails here instead of letting the wait find nothing and go straight on.
test('the real pgrep, given the step’s arguments, finds apt-get and dpkg and not dpkg-deb', () => {
  const given = pgrepArguments(stepScript(lines))
  assert.ok(given, 'the step gives pgrep no -x and quoted pattern')
  const sleeper = spawnSync('sh', ['-c', 'command -v sleep'], { encoding: 'utf8' }).stdout.trim()
  assert.ok(sleeper, 'no sleep on PATH to start the named processes with')
  const directory = mkdtempSync(path.join(tmpdir(), 'playwright-pgrep-'))
  const children = []
  try {
    const started = {}
    for (const name of ['apt-get', 'dpkg', 'dpkg-deb']) {
      const link = path.join(directory, name)
      symlinkSync(sleeper, link)
      const child = spawn(link, ['30'], { stdio: 'ignore' })
      children.push(child)
      started[name] = String(child.pid)
    }
    const result = spawnSync('pgrep', given, { encoding: 'utf8' })
    assert.equal(result.error, undefined, 'no pgrep on PATH to run')
    const found = new Set(result.stdout.split('\n'))

    assert.ok(found.has(started['apt-get']), 'the real pgrep missed apt-get')
    assert.ok(found.has(started.dpkg), 'the real pgrep missed dpkg')
    assert.ok(!found.has(started['dpkg-deb']), 'the real pgrep took dpkg-deb for dpkg')
  } finally {
    for (const child of children) child.kill('SIGKILL')
    rmSync(directory, { recursive: true, force: true })
  }
})

test('the wait gives up after three minutes, and the second attempt runs anyway', () => {
  const outcome = runScript([124, 0], { held: ALWAYS })

  assert.equal(longestWait(), 180)
  assert.equal(outcome.code, 0)
  assert.equal(outcome.runs, 2)
})

test('nothing waits before the first attempt, or after the last', () => {
  assert.deepEqual(runScript([0], { held: ALWAYS }).events, ['run'])
  const failed = runScript([124, 124], { held: ALWAYS }).events
  assert.equal(failed[0], 'run')
  assert.equal(failed.at(-1), 'run')
})

test('the step names no shell, so the runner gives it bash -e', () => {
  assert.ok(lines.every((line) => !/^\s+shell:/.test(line)))
})

/**
 * The lines nested under `lines[start]`.
 */
function nestedUnder(lines, start) {
  const indent = lines[start].search(/\S/)
  const rest = lines.slice(start + 1)
  const end = rest.findIndex((line) => line.trim() !== '' && line.search(/\S/) <= indent)
  return end === -1 ? rest : rest.slice(0, end)
}

/**
 * The `shell:` lines under a `defaults:` block of the workflow, or of its `test-browser` job, in
 * `text`: the places that would give the step a shell without the step naming one.
 */
function shellsInDefaults(text) {
  const all = text.split(/\r?\n/)
  const job = all.findIndex((line) => /^ {2}test-browser:\s*$/.test(line))
  const scopes = [
    { lines: all, pattern: /^defaults:\s*$/ },
    { lines: job === -1 ? [] : nestedUnder(all, job), pattern: /^ {4}defaults:\s*$/ },
  ]
  return scopes.flatMap(({ lines: scope, pattern }) =>
    scope
      .flatMap((line, index) => (pattern.test(line) ? nestedUnder(scope, index) : []))
      .filter((line) => /^\s+shell:/.test(line)),
  )
}

test('control: a defaults block that names a shell is found, at either level', () => {
  const at = (indent) =>
    `${' '.repeat(indent - 2)}defaults:\n${' '.repeat(indent)}run:\n${' '.repeat(indent + 2)}shell: bash\n`
  assert.equal(shellsInDefaults(`${at(2)}jobs:\n  test-browser:\n    steps: []\n`).length, 1)
  assert.equal(shellsInDefaults(`jobs:\n  test-browser:\n${at(6)}    steps: []\n`).length, 1)
  assert.deepEqual(shellsInDefaults('jobs:\n  test-browser:\n    steps: []\n'), [])
})

test('no defaults block of the workflow or of the test-browser job names a shell', () => {
  assert.deepEqual(shellsInDefaults(readFileSync(WORKFLOW, 'utf8')), [])
})

test('control: the workflow has the test-browser job the defaults check reads', () => {
  const jobs = readFileSync(WORKFLOW, 'utf8').split(/\r?\n/)
  assert.ok(
    jobs.some((line) => /^ {2}test-browser:\s*$/.test(line)),
    'no test-browser job',
  )
})
