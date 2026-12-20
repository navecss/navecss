/**
 * Whether a `next build` ended the way a build the layer order check stops ends. Next.js 16.2.0 on
 * Turbopack now and then ends by a signal or a code other than 1 after it printed Nave's stop and
 * "Build error occurred", with the output the same as a build that exits 1. That is taken, on that
 * one cell, and named in the output; on any other cell only exit 1 is.
 */
/**
 * How a `next build` ended: the exit code, or the signal when a signal ended it, and the output.
 */
export interface Ended {
  readonly code: number | null
  readonly output: string
  readonly signal: NodeJS.Signals | null
}

/**
 * The cell a build ran on: a bundler on a Next.js version.
 */
export interface CellOf {
  readonly bundler: string
  readonly name: string
  readonly version: string
}

const BUILD_ERROR = 'Build error occurred'
const NAVE_STOP = 'Nave stopped the build:'

/**
 * Whether the cell is Turbopack on the floor's Next.js 16.2.0, the one place such an end was seen.
 */
function isEndingCell(cell: CellOf): boolean {
  return cell.bundler === 'turbopack' && cell.version === 'floor'
}

/**
 * What ended the build, for a message: `exit 1`, or the signal.
 */
export function endedBy(run: Pick<Ended, 'code' | 'signal'>): string {
  return run.signal ?? `exit ${run.code}`
}

/**
 * Whether Next.js had already reported the stop when the build ended: the build error and Nave's
 * message are both in the output.
 */
function isAfterStop(run: Ended): boolean {
  return run.output.includes(BUILD_ERROR) && run.output.includes(NAVE_STOP)
}

/**
 * Whether the build ended as one Nave stops: Nave's stop is in the output, and the build ended by
 * exit code 1, or on Turbopack with Next.js 16.2.0 by any other end but exit 0 that came after the
 * build error was printed, since Next.js ends that build in its own teardown. Such an end is named
 * in the test output, so a green run shows what it came through.
 */
export function isStopBuild(run: Ended, cell: CellOf): boolean {
  if (!run.output.includes(NAVE_STOP)) return false
  if (run.code === 1) return true
  if (run.code === 0 || !isEndingCell(cell) || !isAfterStop(run)) return false
  // eslint-disable-next-line no-console -- the output of a run that came through the end is where it is named
  console.warn(
    `${cell.name}: the build was stopped by Nave and then ended by ${endedBy(run)}, not exit 1`,
  )
  return true
}
