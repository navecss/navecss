/**
 * The published tokens at the lowest version the package accepts, and core's atoms, as text.
 */
declare module 'navecss-tokens-floor/css?raw' {
  const css: string
  // eslint-disable-next-line no-restricted-syntax -- an ambient `?raw` module must expose the file text as its default export; that is how every `import css from 'x.css?raw'` consumes it
  export default css
}

declare module '@navecss/core/atomic?raw' {
  const css: string
  // eslint-disable-next-line no-restricted-syntax -- an ambient `?raw` module must expose the file text as its default export; that is how every `import css from 'x.css?raw'` consumes it
  export default css
}
