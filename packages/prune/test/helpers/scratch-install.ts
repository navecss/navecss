/**
 * Packages a test needs and the workspace does not install, put by npm into a scratch directory the
 * first time a test asks for them. Several test files, each in its own process, can ask at once, so
 * the install is taken in turns and appears only when it is whole. Not a test file and registers no
 * tests.
 */
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'
import path from 'node:path'

import { removeDirectory, trackDirectory } from './leftovers.ts'
import { pause } from './next-process.ts'

/**
 * The version of the package `name` installed under `directory`, or `undefined` when none is.
 */
function installedVersion(directory: string, name: string): string | undefined {
  try {
    const manifest = JSON.parse(
      readFileSync(path.join(directory, 'node_modules', name, 'package.json'), 'utf8'),
    ) as { version: string }
    return manifest.version
  } catch {
    return
  }
}

/**
 * Runs npm in `cwd` to its exit, rejecting with its output on a non-zero code.
 */
function runNpm(npm: string, args: readonly string[], cwd: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(npm, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] })
    let output = ''
    child.stdout.on('data', (chunk: Buffer) => (output += chunk.toString()))
    child.stderr.on('data', (chunk: Buffer) => (output += chunk.toString()))
    child.once('error', reject)
    child.once('close', (code) =>
      code === 0
        ? resolve()
        : reject(new Error(`${npm} ${args.join(' ')} exited ${code}:\n${output}`)),
    )
  })
}

/**
 * Whether the process with this id is running.
 */
function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    // A process of another user answers EPERM: it is there.
    return (error as NodeJS.ErrnoException).code === 'EPERM'
  }
}

/**
 * The lock is a lease: its holder writes it again every `refreshMs` while it installs, and a lock
 * nobody has written for `staleMs` was left by a holder that is gone, whatever process id it names
 * and however long the install has run. A holder that crashes stops writing, so its lock frees
 * itself.
 */
export interface Lease {
  readonly refreshMs: number
  readonly staleMs: number
}

const LEASE: Lease = { refreshMs: 15_000, staleMs: 120_000 }

/**
 * Whether the lock at `lockFile` is held: its holder wrote it within the lease. A lock that cannot
 * be read is held, and the next look finds it gone.
 */
function isHeld(lockFile: string, lease: Lease): boolean {
  try {
    return Date.now() - statSync(lockFile).mtimeMs <= lease.staleMs
  } catch {
    return true
  }
}

/**
 * Whether the lock at `lockFile` still holds `content`, the text its holder wrote: a lock that is
 * gone, or that a successor now holds, is not the holder's.
 */
function isOwnLock(lockFile: string, content: string): boolean {
  try {
    return readFileSync(lockFile, 'utf8') === content
  } catch {
    return false
  }
}

/**
 * Writes the lock at `lockFile` again, which renews the lease. A lock that is gone is left alone.
 */
function renew(lockFile: string): void {
  try {
    const now = new Date()
    utimesSync(lockFile, now, now)
  } catch {
    // Gone already.
  }
}

/**
 * Removes the lock of an installer that is gone. Only one process does it at a time, and it asks
 * again whether the lock is held once it is the one, so a lock a faster process has just made is
 * never removed. The lock goes by being renamed to a name of its own, so no other process can
 * reach it by its old name.
 */
function takeOver(lockFile: string, lease: Lease): void {
  const taking = `${lockFile}.takeover`
  try {
    writeFileSync(taking, String(process.pid), { flag: 'wx' })
  } catch {
    // Another process is taking it over, or died doing so: a takeover standing for a minute is not believed.
    if (isOlderThan(taking, 60_000)) rmSync(taking, { force: true })
    return
  }
  try {
    if (!isHeld(lockFile, lease)) {
      const removed = `${lockFile}.removed-${process.pid}`
      renameSync(lockFile, removed)
      rmSync(removed, { force: true })
    }
  } catch {
    // The lock is gone already.
  } finally {
    rmSync(taking, { force: true })
  }
}

/**
 * Whether `file` was last written more than `ms` ago; a file that is not there is not.
 */
function isOlderThan(file: string, ms: number): boolean {
  try {
    return Date.now() - statSync(file).mtimeMs > ms
  } catch {
    return false
  }
}

/**
 * Takes the install lock, a file holding the id of the process that made it and a token, waiting for another
 * test file's worker that holds it. The holder renews the lock while it keeps it; a lock nobody
 * has renewed for the lease is taken over. Resolves to the function that releases the lock, or to
 * nothing when `isDone` turns true while waiting.
 */
async function takeLock(
  lockFile: string,
  isDone: () => boolean,
  lease: Lease,
): Promise<(() => void) | undefined> {
  for (;;) {
    try {
      // The holder's process id and a token only it knows: only a lock that holds both is its own.
      const content = `${process.pid} ${randomUUID()}`
      writeFileSync(lockFile, content, { flag: 'wx' })
      // Not kept alive by it: a process that ends takes the timer with it, and its lock goes stale.
      const renewing = setInterval(() => {
        if (isOwnLock(lockFile, content)) renew(lockFile)
        else clearInterval(renewing)
      }, lease.refreshMs).unref()
      return () => {
        clearInterval(renewing)
        // A successor's lock is left alone.
        if (isOwnLock(lockFile, content)) rmSync(lockFile, { force: true })
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
      if (isDone()) return undefined
      if (!existsSync(lockFile)) continue
      if (isHeld(lockFile, lease)) await pause(500)
      else takeOver(lockFile, lease)
    }
  }
}

/**
 * Removes the staging directories of installers that are gone.
 */
function removeAbandonedStaging(directory: string): void {
  const prefix = `${path.basename(directory)}.staging-`
  const names = readdirSync(path.dirname(directory))
  for (const name of names) {
    if (name.startsWith(prefix) && !isRunning(Number(name.slice(prefix.length)))) {
      rmSync(path.join(path.dirname(directory), name), { recursive: true, force: true })
    }
  }
}

/**
 * What to install: the exact version of each package, and which of them the caller asked for.
 */
export interface ScratchPackages {
  readonly dependencies: Readonly<Record<string, string>>
  readonly wanted: string
}

/**
 * Installs the packages into a staging directory of this process beside `directory` and moves it
 * into place once npm has finished, so `directory` exists only when the install is whole. A tree an
 * earlier installer did not finish is replaced.
 */
async function installInto(
  directory: string,
  dependencies: ScratchPackages['dependencies'],
  npm: string,
): Promise<void> {
  removeAbandonedStaging(directory)
  const staging = `${directory}.staging-${process.pid}`
  rmSync(staging, { recursive: true, force: true })
  // Tracked before it exists, so a signal cannot find it with nothing armed to remove it.
  trackDirectory(staging)
  mkdirSync(staging, { recursive: true })
  try {
    writeFileSync(
      path.join(staging, 'package.json'),
      JSON.stringify({ name: 'nave-scratch-install', private: true, dependencies }),
    )
    await runNpm(
      npm,
      ['install', '--no-audit', '--no-fund', '--ignore-scripts', '--loglevel=error'],
      staging,
    )
    rmSync(directory, { recursive: true, force: true })
    renameSync(staging, directory)
  } finally {
    removeDirectory(staging)
  }
}

/**
 * The directory of the wanted package installed under `directory`, beside the others, by the
 * command `npm`, installing them first when `directory` has no copy.
 */
export async function installedIn(
  directory: string,
  { dependencies, wanted }: ScratchPackages,
  { npm = 'npm', lease = LEASE }: { readonly lease?: Lease; readonly npm?: string } = {},
): Promise<string> {
  const root = path.join(directory, 'node_modules', wanted)
  const version = dependencies[wanted]
  const isInstalled = (): boolean => installedVersion(directory, wanted) === version
  if (isInstalled()) return root
  const release = await takeLock(`${directory}.installing`, isInstalled, lease)
  if (release === undefined) return root
  try {
    if (!isInstalled()) await installInto(directory, dependencies, npm)
  } finally {
    release()
  }
  if (!existsSync(root) || !isInstalled()) {
    throw new Error(`could not install ${wanted}@${version} under ${directory}`)
  }
  return root
}
