/**
 * What the engines config hands its tests, and the text imports only they use.
 */
import 'vitest'
import 'vite/types/importMeta.d.ts'

declare module 'vitest' {
  interface ProvidedContext {
    /**
    The device pixels per CSS pixel the project's pages run at.
     */
    pixelRatio: number
  }
}
