import { defineConfig } from '@playwright/test';
import dotenv from 'dotenv';
import { Status } from 'allure-js-commons';

dotenv.config({ quiet: true });

const isCI = !!process.env.CI;
const baseURL = process.env.BASE_URL || 'https://staging.insureyourpaws.co.uk/';
const environment = process.env.TEST_ENV || (baseURL.includes('uat') ? 'uat' : 'staging');

export default defineConfig({
  timeout: 300000,
  expect: {
    timeout: 20000,
  },
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: 1,
  workers: isCI ? 2 : 2,
  grep: process.env.GREP ? new RegExp(process.env.GREP) : undefined,
  reporter: [
    ['list'],
    ['html', { open: 'never' }],
    [
      'allure-playwright',
      {
        resultsDir: 'allure-results',
        detail: false,
        suiteTitle: false,
        globalLabels: {
          epic: 'Insure Your Paws - Quote & Buy',
          framework: 'Playwright',
          language: 'TypeScript',
          application: 'Insure Your Paws',
        },
        environmentInfo: {
          Environment: environment,
          'Base URL': baseURL,
          Browser: isCI ? 'Chromium (Headless)' : 'Google Chrome',
          'Node.js': process.version,
          Platform: process.platform,
        },
        categories: [
          {
            name: 'GoCardless Sandbox Session Expired',
            matchedStatuses: [Status.FAILED, Status.BROKEN],
            messageRegex: '.*session has expired.*',
          },
          {
            name: 'API / Network Failures',
            matchedStatuses: [Status.FAILED, Status.BROKEN],
            messageRegex: '.*(HTTP [45]\\d\\d|net::ERR_|waitForResponse).*',
          },
          {
            name: 'Timeout / Loader Hang',
            matchedStatuses: [Status.BROKEN, Status.FAILED],
            messageRegex: '.*(Timeout|timed out|Loader).*',
          },
          {
            name: 'Product / Assertion Defects',
            matchedStatuses: [Status.FAILED],
          },
        ],
      },
    ],
    ...(isCI
      ? ([['junit', { outputFile: 'test-results/junit.xml' }]] as const)
      : []),
  ],
  use: {
    headless: isCI,
    actionTimeout: 15000,
    navigationTimeout: 30000,
    viewport: { width: 1440, height: 900 },
    baseURL,
    ...(process.env.HTTP_USERNAME
      ? {
          httpCredentials: {
            username: process.env.HTTP_USERNAME,
            password: process.env.HTTP_PASSWORD || '',
          },
        }
      : {}),
    trace: 'retain-on-failure',
    testIdAttribute: 'data-id',
    screenshot: { mode: 'only-on-failure', fullPage: false },
    video: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chrome',
      use: browserProjectUse(isCI),
    },
    {
      name: 'smoke',
      grep: /@smoke/,
      use: browserProjectUse(isCI),
    },
  ],
});

/** Local: real Chrome maximized. CI: bundled Chromium (no system Chrome required). */
function browserProjectUse(ci: boolean) {
  if (ci) {
    return {
      browserName: 'chromium' as const,
      viewport: { width: 1440, height: 900 },
      launchOptions: {
        args: ['--disable-features=VizDisplayCompositor'],
      },
    };
  }
  return {
    channel: 'chrome' as const,
    viewport: null,
    launchOptions: {
      args: ['--start-maximized', '--disable-features=VizDisplayCompositor'],
    },
  };
}
