/**
 * A second copy of Next.js at the floor the package supports (16.2.0), installed by npm into a
 * scratch directory of this package the first time a test asks for it, so the real-build rows can
 * run against it beside the workspace's newest `next`. The workspace cannot hold it: its lockfile
 * resolves `next` to a release without the advisories 16.2.0 carries, and a dependency review
 * would refuse the older one.
 */
import path from 'node:path'

import { installedIn, type Lease } from './scratch-install.ts'

export const FLOOR_VERSION = '16.2.0'

const PACKAGE_ROOT = path.resolve(import.meta.dirname, '../..')
const FLOOR_DIR = path.join(PACKAGE_ROOT, `.nave-next-floor-${FLOOR_VERSION}`)

/**
 * The directory of Next.js 16.2.0 installed under `floorDir` (beside React and React DOM) by the
 * command `npm`, installing it first when `floorDir` has no copy.
 */
export function floorNextRootIn(floorDir: string, npm?: string, lease?: Lease): Promise<string> {
  return installedIn(
    floorDir,
    {
      dependencies: { next: FLOOR_VERSION, react: '19.2.0', 'react-dom': '19.2.0' },
      wanted: 'next',
    },
    { ...(npm !== undefined && { npm }), ...(lease !== undefined && { lease }) },
  )
}

/**
 * The directory of Next.js 16.2.0 this package keeps, installed first when it has no copy.
 */
export function floorNextRoot(): Promise<string> {
  return floorNextRootIn(FLOOR_DIR)
}
