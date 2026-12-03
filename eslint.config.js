// ESLint "flat config": one array of config objects, applied top to bottom.
import js from "@eslint/js";
import tseslint from "typescript-eslint";
import prettier from "eslint-config-prettier";

export default tseslint.config(
  // Generated or third-party output: never lint it.
  {
    ignores: [
      "node_modules/",
      "dist/",
      "runs/",
      "data/",
      "reports/",
      "test-results/",
      "playwright-report/",
    ],
  },

  js.configs.recommended,
  ...tseslint.configs.recommended,

  {
    rules: {
      // Allow intentionally unused args/vars when prefixed with "_".
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
    },
  },

  // Must be last: turns off style rules that would fight with Prettier.
  prettier,
);
