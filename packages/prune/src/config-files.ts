/**
 * The PostCSS config and `next.config` files of a project: read by the plugin's run, so a change
 * to either runs it again (webpack's cache key does not hold them).
 */
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import { compareText } from './compare-text.ts'

const POSTCSS_CONFIG = /^(?:postcss\.config\.(?:[cm]?[jt]s|json)|\.postcssrc(?:\..+)?)$/
const NEXT_CONFIG = /^next\.config\.(?:[cm]?[jt]s)$/

/**
 * The absolute paths of the config files found directly in `dir`, whatever their extension.
 */
export function configFilesIn(dir: string): string[] {
  try {
    return readdirSync(dir)
      .filter((name) => POSTCSS_CONFIG.test(name) || NEXT_CONFIG.test(name))
      .toSorted(compareText)
      .map((name) => path.join(dir, name))
  } catch {
    return []
  }
}

/**
 * Whether the `package.json` of `dir` holds the PostCSS config, under its `postcss` key.
 */
function isConfigInManifest(dir: string): boolean {
  try {
    const text = readFileSync(path.join(dir, 'package.json'), 'utf8')
    const { postcss } = JSON.parse(text) as { readonly postcss?: unknown }
    return postcss !== undefined
  } catch {
    return false
  }
}

/**
 * The files the PostCSS config of the project in `dir` can be in: those directly in `dir`, else
 * those of the nearest folder above that has one.
 */
export function postcssConfigFilesFor(dir: string): string[] {
  const found = configFilesIn(dir).filter((file) => POSTCSS_CONFIG.test(path.basename(file)))
  if (isConfigInManifest(dir)) found.push(path.join(dir, 'package.json'))
  const above = path.dirname(dir)
  return above === dir || found.length > 0 ? found : postcssConfigFilesFor(above)
}

/**
 * Whether `dir` holds a `next.config`, whatever its extension.
 */
export function hasNextConfig(dir: string): boolean {
  try {
    return readdirSync(dir).some((name) => NEXT_CONFIG.test(name))
  } catch {
    return false
  }
}

/**
 * The name of the PostCSS config file found directly in `dir`, or a stand-in for one that is not a
 * file there (a `postcss` key in `package.json`).
 */
export function postcssConfigIn(dir: string): string {
  try {
    return readdirSync(dir).find((name) => POSTCSS_CONFIG.test(name)) ?? 'package.json'
  } catch {
    return 'package.json'
  }
}
