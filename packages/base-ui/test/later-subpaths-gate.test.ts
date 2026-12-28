import type * as NodeFs from 'node:fs'

import { expect, it, vi } from 'vitest'

import { generateWrappers } from '../scripts/generate-wrappers.ts'

// The generator is run for real, with only the installed Base UI's version replaced, so that what
// is held is where it reads that version from.
vi.mock('node:fs', async (importOriginal) => {
  const fs = await importOriginal<typeof NodeFs>()
  return {
    ...fs,
    readFileSync: (file: string | URL, ...rest: []) =>
      String(file).endsWith('@base-ui/react/package.json')
        ? JSON.stringify({ version: '1.11.0' })
        : fs.readFileSync(file, ...rest),
  }
})

it('the generator refuses once the installed Base UI is a later minor than a later subpath came in', () => {
  expect(() => generateWrappers()).toThrow('the current one is 1.11.0')
})
