---
'@navecss/prune': minor
---

`withNave()` now reads the pages, layouts, route handlers and other entry files in every folder of
`app/` or `pages/` that Next.js routes, including one whose name starts with a dot, such as
`app/.well-known`, and one named `node_modules`. The same goes for `src/app/` and `src/pages/`.
Before, the build skipped the files in those two kinds of folder without saying so, and an atom only
they used had no rule. If you listed an atom in `keep` only for this, you can take it out.

A build can now ship more atoms, or stop on a `cx()` call or an import in a file it now reads. With
webpack, adding a page file whose own name starts with a dot, such as `pages/.status.jsx`, no longer
makes the next build stop and ask you to delete `.next/cache`.
