# A route manifest with a run in its shared lists

One real `page_client-reference-manifest.js` from a Turbopack `next build` on Next.js 16.5.1, saved
as `page_client-reference-manifest.js.txt` so that no linter or formatter touches the bytes. Nothing
in it was changed after the build.

Turbopack on Next.js 16.5 writes a list of file names used more than once into a shared array `l`,
and the manifest names it as `l[index]`. A list of plain file names whose indices in `s` run in
order is written as a call, `r(start, length, ...)`, when that is at least 16 bytes shorter than the
array literal, and `r` is declared once at the top of the file. A small app writes no such call;
this one does, so its `l` holds `r(2,3,8,2)` beside the stylesheet list `entryCSSFiles` names as
`l[5]`. Next.js 16.5.0 writes the same shape for the same app: the code that writes it,
`crates/next-core/src/next_manifests/chunk_tables.rs`, is the same in 16.5.0 and 16.5.1.

The app that produced it: a root layout that imports a stylesheet and seven client components,
each importing a different package from npm; a `[locale]` layout that imports a stylesheet and a
client component; and five pages under `[locale]`, each importing a stylesheet and client
components. This is the manifest of `/[locale]/shop/[id]`.

`entryCSSFiles.txt` is what Next.js itself reads out of the file, as JSON. It was recorded outside
this repository by running the script in a fresh JavaScript context, as Next.js's own runtime does,
and saving the value `globalThis.__RSC_MANIFEST["/[locale]/shop/[id]/page"].entryCSSFiles` holds.
