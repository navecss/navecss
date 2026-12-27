/**
 * The components Base UI added after the floor, bare and wrapped. `sources.ts` imports this module
 * only when a test asks for one of them: at the floor the import fails, and so does the lookup of
 * one of these components, naming the missing module.
 */
import type { LaterSubpath } from './subpaths.ts'

type Loaders = Readonly<Record<LaterSubpath, () => Promise<Record<string, unknown>>>>

export const bareLater: Loaders = {
  listbox: () => import('@base-ui/react/listbox'),
  'password-field': () => import('@base-ui/react/password-field'),
}

export const naveLater: Loaders = {
  listbox: () => import('../../src/listbox/index.ts'),
  'password-field': () => import('../../src/password-field/index.ts'),
}
