// @ts-check
const { defineConfig } = require("eslint/config");
const expo = require("eslint-config-expo/flat");
const prettier = require("eslint-config-prettier");

module.exports = defineConfig([
  ...expo,
  prettier,
  {
    rules: {
      // App copy uses natural apostrophes in JSX strings.
      "react/no-unescaped-entities": "off",
    },
  },
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/build/**",
      "**/.expo/**",
      "**/.expo-web-test/**",
      "**/.tmp/**",
      "**/android/**",
      "**/ios/**",
      "scraped_data/**",
      "scripts/android/**",
      "tools/**",
      "supabase/**",
      "workers/**",
      "docs/**",
      "gatekeep/**",
      "apps/**",
    ],
  },
]);
