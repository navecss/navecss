/**
 * Type-checks a consumer's file against the built declarations, and reads them. Not a test file.
 */
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import {
  createProgram,
  flattenDiagnosticMessageText,
  getPreEmitDiagnostics,
  ModuleKind,
  ModuleResolutionKind,
  ScriptTarget,
} from 'typescript'

import { CORE_ROOT } from './layer-order-strict-vite.ts'

/**
 * Type-checks `source` as a consumer's file against the built `dist/vite.d.ts`, returning each
 * diagnostic's message; `@navecss/core/vite` is read from the build.
 */
export function typeDiagnostics(source: string): string[] {
  const directory = mkdtempSync(path.join(CORE_ROOT, '.nave-strict-types-'))
  try {
    mkdirSync(directory, { recursive: true })
    const file = path.join(directory, 'consumer.ts')
    writeFileSync(file, source.replaceAll('@navecss/core/vite', '../dist/vite.js'))
    const program = createProgram([file], {
      module: ModuleKind.ESNext,
      moduleResolution: ModuleResolutionKind.Bundler,
      target: ScriptTarget.ESNext,
      strict: true,
      skipLibCheck: true,
      noEmit: true,
      types: ['node'],
      ignoreDeprecations: '6.0',
    })
    return getPreEmitDiagnostics(program).map((diagnostic) =>
      flattenDiagnosticMessageText(diagnostic.messageText, '\n'),
    )
  } finally {
    rmSync(directory, { force: true, recursive: true })
  }
}

/**
 * The text of every built declaration file of the package, joined.
 */
export function builtDeclarations(): string {
  const dist = path.join(CORE_ROOT, 'dist')
  return ['vite.d.ts', ...declarationChunks(dist)]
    .map((file) => readFileSync(path.join(dist, file), 'utf8'))
    .join('\n')
}

/**
 * The declaration files of `dist` that are not `vite.d.ts`.
 */
function declarationChunks(dist: string): string[] {
  return readdirSync(dist).filter((file) => file.endsWith('.d.ts') && file !== 'vite.d.ts')
}
