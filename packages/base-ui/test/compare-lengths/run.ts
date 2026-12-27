/**
 * Compares every length this branch builds with what `main` built where the branch left it, on a
 * page with a 16px root and no override: `base-ui`'s stylesheet and registry modules, core's atoms
 * and reset, and the tokens, in Chromium, Firefox and WebKit at two window widths.
 * AC-scaling-lengths-07, AC-scaling-lengths-08 and AC-scaling-lengths-22.
 *
 *   pnpm run compare:lengths [--keep]
 *
 * It checks the older commit out into a temporary worktree and builds it there, so there is no
 * recorded "before" to go stale. Build this branch first. It installs packages and takes a few
 * minutes, so it is run for a change to a length and not in `ci:check`. `--keep` leaves the
 * worktree in place and prints where it is.
 *
 * Before the comparison it runs itself with one arrow size changed to 9px, and stops if that run
 * finds nothing. The exit code is 0 only when that control reports a difference, every declaration
 * of the older build has a counterpart with the same computed value, and what is new is the ring
 * width's private property alone.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

import { compare, type Reading, type Side } from './measure.ts'
import { type Pairing, pairSheets, sheetsOf, tokensOf } from './sheets.ts'

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..')

const STYLESHEET = 'base-ui styles.css'
const RING_WIDTH = '--_nave-ring-width'

const say = (line: string): void => {
  process.stdout.write(`${line}\n`)
}

/**
 * NOSONAR on the two spawn lines below (rule S4036, PATH-resolved executable): `git` and `pnpm` come
 * from PATH on purpose, because the older commit has to be built with the tools this checkout is
 * built with. Neither the command nor an argument comes from the command line.
 */
const git = (...args: readonly string[]): string =>
  execFileSync('git', args, { cwd: REPO, encoding: 'utf8' }).trim() // NOSONAR

const run = (cwd: string, command: string, ...args: readonly string[]): void => {
  execFileSync(command, args, { cwd, stdio: ['ignore', 'ignore', 'inherit'] }) // NOSONAR
}

/**
Checks a commit out beside the repository, builds what the comparison reads, and hands it over.
 */
const withBuildOf = async <T>(
  commit: string,
  isKept: boolean,
  use: (root: string) => Promise<T>,
): Promise<T> => {
  const temporary = realpathSync(tmpdir())
  const parent = mkdtempSync(path.join(temporary, 'navecss-lengths-'))
  const root = path.join(parent, 'code')
  git('worktree', 'add', '--detach', root, commit)
  try {
    run(root, 'pnpm', 'install', '--frozen-lockfile', '--prefer-offline', '--ignore-scripts')
    for (const name of ['tokens', 'core', 'base-ui']) {
      run(root, 'pnpm', '--filter', `@navecss/${name}`, 'run', 'build')
    }
    return await use(root)
  } finally {
    if (isKept) {
      say(`kept ${root}`)
    } else {
      git('worktree', 'remove', '--force', root)
      rmSync(parent, { force: true, recursive: true })
    }
  }
}

const sideOf = (root: string, sheets: ReadonlyMap<string, string>): Side => ({
  properties: (sheets.get(STYLESHEET) ?? '')
    .matchAll(/@property[^}]*\}/g)
    .toArray()
    .join('\n'),
  tokens: tokensOf(root),
})

/**
The letter spacing, shadow and breakpoint values, which this check holds to the same text.
 */
const unscaledOf = (root: string): string => {
  const tokens = tokensOf(root)
    .matchAll(/^\s*--nave-(?:letter-spacing|shadow)-[\w-]+:[^;]+;/gm)
    .map(([line]) => line.trim())
    .toArray()
  const exported = readFileSync(path.join(root, 'packages/tokens/dist/tokens.js'), 'utf8')
    .split('\n')
    .filter((line) => /--nave-(?:letter-spacing|shadow)-/.test(line))
  if (tokens.length === 0 || exported.length === 0) throw new Error('no unscaled token was read')
  const breakpoints = readFileSync(path.join(root, 'packages/tokens/dist/breakpoints.js'), 'utf8')
  return [...tokens, ...exported, breakpoints].join('\n')
}

const isRingWidth = (line: string): boolean =>
  line.startsWith('only after, ') &&
  (line.endsWith(`| ${RING_WIDTH} #0`) || line.endsWith(`@property ${RING_WIDTH}`))

const report = (pairing: Pairing, readings: readonly Reading[]): number => {
  const { declared, pairs, unpaired, unpairedProperties } = pairing
  const changed = pairs.filter(({ after, before }) => after.value !== before.value).length
  say(`declarations before: ${String(declared)}, paired: ${String(pairs.length)}`)
  say(`written differently: ${String(changed)}`)
  const added = [...unpaired, ...unpairedProperties]
  say(`new: ${String(added.filter((line) => isRingWidth(line)).length)} for ${RING_WIDTH}`)
  const unexpected = added.filter((line) => !isRingWidth(line))
  for (const line of unexpected) say(`UNEXPECTED ${line}`)
  let differences = 0
  for (const { compared, differences: found, unsupported, where } of readings) {
    say(
      `${where}: ${String(compared)} values compared, ${String(found.length)} differ, ${String(unsupported)} not supported by the engine on either side`,
    )
    for (const difference of found) say(`  DIFFERS ${difference}`)
    differences += found.length
  }
  return differences === 0 && unexpected.length === 0 && declared === pairs.length ? 0 : 1
}

/**
This branch's sheets with the first arrow size changed, which the comparison has to notice.
 */
const planted = (sheets: ReadonlyMap<string, string>): Map<string, string> => {
  const text = sheets.get(STYLESHEET) ?? ''
  const changed = text.replace(
    /(-arrow \{[\s\S]*?inline-size: )[^;]+;/,
    (_, before: string) => `${before}9px;`,
  )
  if (changed === text) throw new Error('the stylesheet has no arrow size to change')
  return new Map([...sheets, [STYLESHEET, changed]])
}

const main = async (): Promise<number> => {
  const { values } = parseArgs({ options: { keep: { type: 'boolean' } } })
  const base = git('merge-base', 'HEAD', 'origin/main')
  const head = git('rev-parse', 'HEAD')
  const edits = git('status', '--porcelain', '--untracked-files=no') === '' ? '' : ' with edits'
  say(`before: ${base}`)
  say(`after:  ${head}${edits}`)
  return withBuildOf(base, values.keep === true, async (root) => {
    const before = sheetsOf(root)
    const after = sheetsOf(REPO)
    const sides = [sideOf(root, before), sideOf(REPO, after)] as const
    const control = await compare(...sides, pairSheets(before, planted(after)).pairs)
    const noticed = control.filter(({ differences }) =>
      differences.some((line) => line.includes('-arrow') && line.includes('inline-size: 9px')),
    )
    if (noticed.length !== control.length) {
      say('CONTROL FAILED: an arrow 9px wide was not reported in every engine')
      return 1
    }
    say(`control: an arrow 9px wide is reported in all ${String(control.length)} readings`)
    const isUnscaledSame = unscaledOf(root) === unscaledOf(REPO)
    say(
      `letter spacing, shadows and breakpoints: ${isUnscaledSame ? 'the same text' : 'DIFFERENT'}`,
    )
    const pairing = pairSheets(before, after)
    const status = report(pairing, await compare(...sides, pairing.pairs))
    return isUnscaledSame ? status : 1
  })
}

process.exitCode = await main()
