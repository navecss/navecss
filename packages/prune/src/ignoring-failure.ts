/**
 * Runs `run`, and gives `undefined` if it throws. It is for what this package does inside webpack:
 * a compiler without the hooks asked for, a record of another shape (another bundler, or a later
 * webpack) or a file that cannot be read or written is left as it is, and the build goes on.
 */
export function ignoringFailure<Result>(run: () => Result): Result | undefined {
  try {
    return run()
  } catch {
    return undefined
  }
}
