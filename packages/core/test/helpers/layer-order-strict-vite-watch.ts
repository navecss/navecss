/**
 * A `vite build --watch` of a page app, from the same config file as the other command-line runs,
 * that stays running for the test to edit a source and read what it prints. Not a test file.
 */
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import path from 'node:path'
import { stripVTControlCharacters } from 'node:util'

import type { CliSettings } from './layer-order-strict-vite-cli.ts'
import type { Combo, PageApp } from './layer-order-vite.ts'

import { configText, viteBinOf } from './layer-order-strict-vite-cli.ts'
import { makePageApp } from './layer-order-vite.ts'

/**
 * A `vite build --watch` that is running in a scratch project of its own.
 */
export interface Watch {
  /**
   * Both streams so far.
   */
  output(): string
  isRunning(): boolean
  /**
   * Writes `text` to the file of the project, which starts the next rebuild.
   */
  edit(file: string, text: string): void
  /**
   * Ends the watch and removes the project.
   */
  stop(): Promise<void>
}

/**
 * Starts `vite build --watch` of `app` from a config file.
 */
export function watchCli(app: PageApp, combo: Combo, settings: CliSettings = {}): Watch {
  const scratch = makePageApp({ ...app, files: { ...app.files, ...settings.files } })
  writeFileSync(path.join(scratch.root, 'vite.config.mjs'), configText(combo, settings))
  const child = spawn(process.execPath, [viteBinOf(combo), 'build', '--watch'], {
    cwd: scratch.root,
    env: { ...process.env, NO_COLOR: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let output = ''
  const collect = (chunk: Buffer): void => {
    output += stripVTControlCharacters(chunk.toString())
  }
  child.stdout.on('data', collect)
  child.stderr.on('data', collect)
  const exited = new Promise<void>((resolve) => {
    child.once('close', () => resolve())
  })
  return {
    output: () => output,
    isRunning: () => child.exitCode === null && child.signalCode === null,
    edit: (file, text) => writeFileSync(path.join(scratch.root, file), text),
    async stop() {
      child.kill()
      await exited
      scratch.dispose()
    },
  }
}
