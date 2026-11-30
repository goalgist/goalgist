import { defineConfig } from 'wxt';

/**
 * Public key that pins the development extension ID to pcejfadnkemngelibgnbpifcfgkamnep,
 * so the Google sign-in redirect (https://pcejfadnkemngelibgnbpifcfgkamnep.chromiumapp.org/) never changes.
 * It is a public key, safe to commit. The Chrome Web Store assigns its own ID at publish time.
 */
const EXTENSION_KEY =
  'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAwwikFGFZunCOnltNP/Nc+4fShUSLjcGH3JYnq8ABInHUW3nDuM2lFMdwPOz3qaENoU+bxobLTdcuWTVErrynMz8KCBgIs2PMrVoQPFLylEgVKBZMwdGx0u+OXqH815/A41poKUCkxwxYi5jVAVPzABYh3RQHr1hMiQcJceu3VBWfkZTIOY+DyMKwG+zwMSUUoXIXTMAtUynXfWqfZFdmyPBxh/TBTh6jAdGNK8L6SDYyZZtfufYuE0v3VEGepo2MEcF0ZgpBnZy0PLI4oKmCHQvePsplrYnwyWAmoLfUtV24Eg2NbkU9JB9z1opbPTkyVBw8/5yOLJnZiWwIL0TTLwIDAQAB';

// See https://wxt.dev/api/reference/wxt/interfaces/inlineconfig.html
export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  // WXT's dev server defaults to port 3000, which the web app (apps/web) uses.
  dev: {
    server: { port: 3100, origin: 'http://localhost:3100' },
  },
  manifest: {
    name: 'GoalGist',
    description: 'Save pages and videos to a goal, chat with them, and get your next step.',
    key: EXTENSION_KEY,
    // Capture happens only when the user clicks save, so no broad host permissions.
    permissions: ['activeTab', 'scripting', 'sidePanel', 'storage', 'identity'],
    action: { default_title: 'Save to GoalGist' },
  },
});
