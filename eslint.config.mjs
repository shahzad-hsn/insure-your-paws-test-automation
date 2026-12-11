import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import playwright from 'eslint-plugin-playwright';
import prettierConfig from 'eslint-config-prettier';

export default tseslint.config(
  {
    ignores: [
      'node_modules/**',
      'allure-results/**',
      'allure-report/**',
      'playwright-report/**',
      'reports/**',
      'test-results/**',
      'jenkins/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.ts'],
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/consistent-type-imports': [
        'warn',
        { prefer: 'type-imports', fixStyle: 'inline-type-imports' },
      ],
      'no-empty-pattern': 'off',
    },
  },
  {
    ...playwright.configs['flat/recommended'],
    files: ['tests/**/*.spec.ts'],
    rules: {
      ...playwright.configs['flat/recommended'].rules,
      // Specs delegate assertions cleanly to POM flows (`directDebitFlow`, `supervaluFlow`, etc.)
      'playwright/expect-expect': 'off',
      'playwright/no-wait-for-timeout': 'error',
      'playwright/no-force-option': 'warn',
      'playwright/no-skipped-test': ['warn', { allowConditional: true }],
      // Enforce strict POM: prevent raw Allure imports or direct page locators inside specs
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['allure-*'],
              message: 'Do not import Allure inside spec files; use fixtures & flow helpers.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['pages/**/*.ts', 'components/**/*.ts', 'flows/**/*.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'CallExpression[callee.property.name="waitForTimeout"]',
          message: 'Avoid fixed waitForTimeout() sleeps; wait on loaders, APIs, or locator states.',
        },
      ],
    },
  },
  prettierConfig,
);
