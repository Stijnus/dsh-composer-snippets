/**
 * ESLint flat config.
 *
 * The package ships two halves with different environments: `index.js` is the
 * Host half and runs in Node, while `client.js` is the browser half, which the
 * Web shell loads as a classic script (no imports, `window` available). The
 * tests run in Node. Only the globals a half really uses are declared, so a
 * stray `process` in the browser half or `window` in the Host half is an error.
 */
import js from '@eslint/js'

/** Globals of the Host half and the test files. */
const node = {
  AbortController: 'readonly',
  AbortSignal: 'readonly',
  Buffer: 'readonly',
  ReadableStream: 'readonly',
  TextDecoder: 'readonly',
  URL: 'readonly',
  clearTimeout: 'readonly',
  console: 'readonly',
  fetch: 'readonly',
  process: 'readonly',
  Response: 'readonly',
  setImmediate: 'readonly',
  setTimeout: 'readonly',
}

/** Globals of the browser half. */
const browser = {
  AbortController: 'readonly',
  clearTimeout: 'readonly',
  console: 'readonly',
  document: 'readonly',
  fetch: 'readonly',
  setTimeout: 'readonly',
  window: 'readonly',
}

export default [
  js.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
    },
  },
  {
    files: ['index.js', 'eslint.config.js', 'lib/**/*.js', 'test/**/*.mjs'],
    languageOptions: { globals: node },
  },
  {
    files: ['client.js'],
    languageOptions: { sourceType: 'script', globals: browser },
  },
  {
    /* The README demo stage is a standalone browser artifact under docs/.
       It is not shipped and does not participate in the plugin runtime. */
    files: ['docs/demo-stage/**/*.js'],
    languageOptions: {
      sourceType: 'script',
      globals: {
        ...browser,
        document: 'readonly',
        location: 'readonly',
        requestAnimationFrame: 'readonly',
        URLSearchParams: 'readonly',
      },
    },
  },
]
