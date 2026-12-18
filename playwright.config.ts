import { defineConfig, type PlaywrightTestProject } from '@playwright/test';
import dotenv from 'dotenv';
import { Status } from 'allure-js-commons';
import { BRANDS, type BrandKey } from './config/brands';
import { TIMEOUTS } from './config/timeouts';
import type { BrandProjectOptions } from './fixtures/test';

dotenv.config({ quiet: true });

// Suppress Node's [DEP0205] module.register() warning across spawned Playwright worker processes.
if (!process.env.NODE_OPTIONS?.includes('--no-deprecation')) {
  process.env.NODE_OPTIONS = [process.env.NODE_OPTIONS, '--no-deprecation']
    .filter(Boolean)
    .join(' ');
}

const isCI = !!process.env.CI;
const useSystemChrome = process.env.PW_USE_SYSTEM_CHROME === 'true';
const environment = process.env.TEST_ENV || 'staging';

interface BasicAuthEnvVars {
  usernameVar: string;
  passwordVar: string;
}

const CTM_LAUNCH_ARGS = [
  '--disable-blink-features=AutomationControlled',
  '--disable-infobars',
] as const;

/** Local: real Chrome maximized. CI: bundled Chromium unless `PW_USE_SYSTEM_CHROME=true`. */
function browserProjectUse(ci: boolean, extraArgs: readonly string[] = []) {
  if (ci && !useSystemChrome) {
    return {
      browserName: 'chromium' as const,
      viewport: { width: 1440, height: 900 },
      launchOptions: {
        args: ['--disable-features=VizDisplayCompositor', ...extraArgs],
      },
    };
  }
  return {
    channel: 'chrome' as const,
    viewport: ci ? { width: 1440, height: 900 } : null,
    launchOptions: {
      args: [
        ...(ci ? [] : ['--start-maximized']),
        '--disable-features=VizDisplayCompositor',
        ...extraArgs,
      ],
    },
  };
}

/** Builds a standardized Playwright project entry for a brand from `config/brands.ts`. */
function createBrandProject(
  brandKey: BrandKey,
  basicAuth?: BasicAuthEnvVars,
): PlaywrightTestProject<BrandProjectOptions> {
  const brand = BRANDS[brandKey];
  const isCtm = brandKey === 'iyp-ctm';
  const username = basicAuth ? process.env[basicAuth.usernameVar] : undefined;
  const password = basicAuth ? process.env[basicAuth.passwordVar] || '' : '';

  return {
    name: brandKey,
    testDir: `./tests/${brandKey}`,
    use: {
      ...browserProjectUse(isCI, isCtm ? CTM_LAUNCH_ARGS : []),
      brandKey,
      baseURL: brand.baseURL,
      locale: brand.locale,
      ...(isCtm
        ? {
            // CTM UAT Cloudflare WAF blocks HeadlessChrome; run headed Chrome on desktop Windows CI.
            ...(useSystemChrome ? { headless: false } : {}),
            timezoneId: 'Europe/London',
            permissions: ['geolocation'],
          }
        : {}),
      ...(username
        ? {
            httpCredentials: {
              username,
              password,
              origin: new URL(brand.baseURL).origin,
            },
          }
        : {}),
    },
  };
}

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
  // Note: E2E checkout tests create real staging policies; set retries to 0 if duplicate
  // policies on retry are undesirable for a given CI run.
  retries: isCI ? 1 : 1,
  workers: Number(process.env.PW_WORKERS) || 2,
  globalSetup: './config/globalSetup.ts',
  globalTeardown: './config/globalTeardown.ts',
  reporter: [
    ['./utils/cleanConsoleReporter.ts'],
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
          Browser: isCI
            ? useSystemChrome
              ? 'Google Chrome (Headless)'
              : 'Chromium (Headless)'
            : 'Google Chrome',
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
    // Playwright 1.57 trace zip finalization can stall teardown on Windows;
    // opt in via PW_TRACE=1. System-Chrome Windows CI skips ffmpeg video unless PW_VIDEO=1.
    trace: process.env.PW_TRACE ? 'retain-on-failure' : 'off',
    screenshot: { mode: 'only-on-failure', fullPage: false },
    video: (isCI && !useSystemChrome) || process.env.PW_VIDEO === '1' ? 'retain-on-failure' : 'off',
  },
  projects: [
    createBrandProject('iyp-direct', {
      usernameVar: 'HTTP_USERNAME',
      passwordVar: 'HTTP_PASSWORD',
    }),
    createBrandProject('iyp-ctm', {
      usernameVar: 'CTM_HTTP_USERNAME',
      passwordVar: 'CTM_HTTP_PASSWORD',
    }),
    createBrandProject('pet-direct'),
    createBrandProject('supervalu'),
  ],
});
