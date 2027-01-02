/**
 * A consumer's project in a temporary folder, with this package and `@navecss/tokens` in its
 * `node_modules` as links to the workspace packages, so a README's config runs as a file in a
 * project that has installed both.
 */
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import stylelint from 'stylelint'
import { expect } from 'vitest'

const PACKAGES = path.resolve(import.meta.dirname, '../../..')

export interface ScratchProject {
  write(file: string, text: string): void
  /**
   * The rule of each warning `css`, as the file `file`, gets under the project's own
   * `configFile`. Throws on an option stylelint calls invalid, and when the run fails.
   */
  rulesReported(configFile: string, css: string, file?: string): Promise<string[]>
  remove(): void
}

/**
 * Creates the project, with no config and no stylesheet of its own yet. The caller removes it.
 */
export function scratchProject(): ScratchProject {
  const created = mkdtempSync(path.join(tmpdir(), 'nave-stylelint-config-readme-'))
  const dir = realpathSync(created)
  // A listed stylesheet's path is read as a glob, in which these characters are not literal.
  if (/[()[\]{}*?!]/.test(dir)) throw new Error(`glob characters in the temporary folder: ${dir}`)
  const write = (file: string, text: string): void => {
    const target = path.join(dir, file)
    mkdirSync(path.dirname(target), { recursive: true })
    writeFileSync(target, text)
  }
  mkdirSync(path.join(dir, 'node_modules/@navecss'), { recursive: true })
  for (const name of ['stylelint-config', 'tokens']) {
    symlinkSync(path.join(PACKAGES, name), path.join(dir, 'node_modules/@navecss', name), 'dir')
  }
  if (!existsSync(path.join(dir, 'node_modules/@navecss/tokens/dist/tokens.css'))) {
    throw new Error('@navecss/tokens is not built')
  }
  return {
    write,
    async rulesReported(configFile, css, file = 'src/a.css') {
      const { results } = await stylelint.lint({
        code: css,
        codeFilename: path.join(dir, file),
        configFile: path.join(dir, configFile),
        cwd: dir,
      })
      expect(results[0]!.invalidOptionWarnings).toEqual([])
      return results[0]!.warnings.map((warning) => warning.rule)
    },
    remove() {
      rmSync(dir, { recursive: true, force: true })
    },
  }
}
