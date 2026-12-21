---
'@navecss/prune': patch
---

The `next build` layer order check now reads the route manifests of a larger App Router app built
with Turbopack on Next.js 16.5. Before, it could not read them. It warned that it could not read
each route's manifest, asked for a report with your Next.js version, and checked none of those
routes, so a build whose layer order was inverted still passed. Now it reads those manifests and
checks each route as it does on a smaller app.

Turbopack writes the lists of files a route uses into a shared array. When a list of file names is
long enough, it writes the list as a call to a small helper function instead of an array, and the
check took any call in that array as a shape it could not read, even though the stylesheet list it
needs was another entry of the same array. It now reads only the entry it needs. A manifest whose
stylesheet list itself is not plain data is still not read, and still gets the same warning.
