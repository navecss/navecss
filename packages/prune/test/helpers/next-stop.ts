/**
 * Whether a `next build` ended the way a build the layer order check stops ends. Next.js 16.2.0 on
 * Turbopack now and then dies by SIGABRT after it printed Nave's stop and "Build error occurred",
 * which leaves the exit code `null` and the output the same as a build that exits 1. That one end
 * is taken, on that one cell, and named in the output; any other signal or code is not.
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
 * Whether the cell is Turbopack on the floor's Next.js 16.2.0, the one place the abort was seen.
 */
function isAbortingCell(cell: CellOf): boolean {
  return cell.bundler === 'turbopack' && cell.version === 'floor'
}

/**
 * Whether the run is the build's abort after Next.js reported the stop: the abort signal, with
 * the build error and Nave's stop both already in the output.
 */
function isAbortAfterStop(run: Ended): boolean {
  return (
    run.code === null &&
    run.signal === 'SIGABRT' &&
    run.output.includes(BUILD_ERROR) &&
    run.output.includes(NAVE_STOP)
  )
}

/**
 * Whether the build ended as one Nave stops: exit code 1, or on Turbopack with Next.js 16.2.0 an
 * abort that came after the build error was printed with Nave's message in it. The abort is named
 * in the test output, so a green run shows what it came through.
 */
export function isStopBuild(run: Ended, cell: CellOf): boolean {
  if (run.code === 1) return true
  if (!isAbortingCell(cell) || !isAbortAfterStop(run)) return false
  // eslint-disable-next-line no-console -- the output of a run that came through the abort is where it is named
  console.warn(`${cell.name}: the build was stopped by Nave and then ended by SIGABRT, not exit 1`)
  return true
}
