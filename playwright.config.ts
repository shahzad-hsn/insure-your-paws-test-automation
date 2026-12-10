import { defineConfig } from '@playwright/test';
import dotenv from 'dotenv';
import { Status } from 'allure-js-commons';
import { BRANDS } from './config/brands';
import { TIMEOUTS } from './config/timeouts';
import type { BrandProjectOptions } from './fixtures/test';

dotenv.config({ quiet: true });

const isCI = !!process.env.CI;
const environment = process.env.TEST_ENV || 'staging';

export default defineConfig<BrandProjectOptions>({
  timeout: TIMEOUTS.test,
  expect: {
    timeout: TIMEOUTS.expect,
  },
  testDir: './tests',
  // Keep tests inside each spec file sequential (without skipping on failure),
  // while allowing different spec files / brand projects to run in parallel across workers.
  fullyParallel: false,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  workers: Number(process.env.PW_WORKERS) || 2,
  grep: process.env.GREP ? new RegExp(process.env.GREP) : undefined,
  globalSetup: './config/globalSetup.ts',
  globalTeardown: './config/globalTeardown.ts',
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
          epic: 'Pet Insurance — Multi-Brand Quote & Buy',
          framework: 'Playwright',
          language: 'TypeScript',
        },
        environmentInfo: {
          Environment: environment,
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
            name: 'Environment Access / WAF / VPN Block',
            matchedStatuses: [Status.FAILED, Status.BROKEN],
            messageRegex:
              '.*(Cloudflare WAF|Sorry, you have been blocked|HTTP 403|Something went wrong).*',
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
    ...(isCI ? ([['junit', { outputFile: 'test-results/junit.xml' }]] as const) : []),
  ],
  use: {
    headless: isCI,
    actionTimeout: TIMEOUTS.action,
    navigationTimeout: TIMEOUTS.navigation,
    viewport: { width: 1440, height: 900 },
    // Playwright 1.57 trace zip finalization can stall teardown on Windows + Node 26;
    // opt in via PW_TRACE=1. Video defaults off locally to avoid encoding overhead on passing runs.
    trace: process.env.PW_TRACE ? 'retain-on-failure' : 'off',
    screenshot: { mode: 'only-on-failure', fullPage: false },
    video: isCI || process.env.PW_VIDEO ? 'retain-on-failure' : 'off',
  },
  projects: [
    {
      name: 'iyp-direct',
      testDir: './tests/iyp-direct',
      use: {
        ...browserProjectUse(isCI),
        brandKey: 'iyp-direct',
        baseURL: BRANDS['iyp-direct'].baseURL,
        locale: BRANDS['iyp-direct'].locale,
        testIdAttribute: 'data-id',
        ...(process.env.HTTP_USERNAME
          ? {
              httpCredentials: {
                username: process.env.HTTP_USERNAME,
                password: process.env.HTTP_PASSWORD || '',
                origin: new URL(BRANDS['iyp-direct'].baseURL).origin,
              },
            }
          : {}),
      },
    },
    {
      name: 'iyp-ctm',
      testDir: './tests/iyp-ctm',
      use: {
        ...browserProjectUse(isCI),
        brandKey: 'iyp-ctm',
        baseURL: BRANDS['iyp-ctm'].baseURL,
        locale: BRANDS['iyp-ctm'].locale,
        testIdAttribute: 'data-id',
        ...(process.env.CTM_HTTP_USERNAME
          ? {
              httpCredentials: {
                username: process.env.CTM_HTTP_USERNAME,
                password: process.env.CTM_HTTP_PASSWORD || '',
                origin: new URL(BRANDS['iyp-ctm'].baseURL).origin,
              },
            }
          : {}),
      },
    },
    {
      name: 'pet-direct',
      testDir: './tests/pet-direct',
      use: {
        ...browserProjectUse(isCI),
        brandKey: 'pet-direct',
        baseURL: BRANDS['pet-direct'].baseURL,
        locale: BRANDS['pet-direct'].locale,
        testIdAttribute: 'data-id',
      },
    },
    {
      name: 'supervalu',
      testDir: './tests/supervalu',
      use: {
        ...browserProjectUse(isCI),
        brandKey: 'supervalu',
        baseURL: BRANDS.supervalu.baseURL,
        locale: BRANDS.supervalu.locale,
      },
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
