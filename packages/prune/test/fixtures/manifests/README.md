# Frozen route manifests

One real `page_client-reference-manifest.js` for each cell the layer order check runs on: Turbopack
and webpack, each on Next.js 16.2.0 (the floor) and on the newest Next.js 16 this repository pins
(16.5.1). Each is the manifest of a nested route (`/nested`: a root layout and a nested layout, each
importing a stylesheet, and a page that imports none) from a real `next build`, saved as
`<cell>/page_client-reference-manifest.js.txt` so that no linter or formatter touches the bytes.

Two things were changed after the build: the checkout's absolute path became `/repo`, and the
scratch app directory's name became `.nave-next-app`. Nothing else was.

`<cell>/entryCSSFiles.txt` is what Next.js itself reads out of each file, as JSON. It was recorded outside
this repository, by running the script in a fresh JavaScript context, as Next.js's own runtime
does, and saving the value `globalThis.__RSC_MANIFEST["/nested/page"].entryCSSFiles` holds. The
check never runs a manifest, so nothing in this repository can produce those files: they are the
independent side of `layer-order-next-oracle.test.ts`, which asserts that the check's reader, which
only parses the script, returns the same value for each.

To add a cell or move one to a newer Next.js, build the app on that cell, copy the manifest, apply
the two changes above, run it as described and save the value.
