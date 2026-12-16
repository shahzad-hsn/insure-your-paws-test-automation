import type { BrowserContext, Locator, Page } from '@playwright/test';
import { TIMEOUTS } from '@config/timeouts';

const NAVIGATOR_OVERRIDES = {
  webdriver: false,
  platform: 'Win32',
  hardwareConcurrency: 8,
  deviceMemory: 8,
} as const;

const DESKTOP_USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36',
] as const;

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomUniform(min: number, max: number): number {
  return Math.random() * (max - min) + min;
}

/** Sleeps for a randomized duration in milliseconds between `minMs` and `maxMs`. */
export async function randomDelay(minMs: number, maxMs: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, randomUniform(minMs, maxMs)));
}

/** Selects a random desktop Chrome User-Agent string. */
export function rotateUserAgent(): string {
  return DESKTOP_USER_AGENTS[randomInt(0, DESKTOP_USER_AGENTS.length - 1)];
}

/** Applies a rotated `User-Agent` HTTP header to the given CTM page or context. */
export async function applyCtmUserAgent(
  target: Pick<Page, 'setExtraHTTPHeaders'> | Pick<BrowserContext, 'setExtraHTTPHeaders'>,
): Promise<string> {
  const userAgent = rotateUserAgent();
  await target.setExtraHTTPHeaders({ 'User-Agent': userAgent });
  return userAgent;
}

/**
 * Registers CTM browser context init overrides for navigator fingerprint properties
 * (`webdriver`, `platform`, `hardwareConcurrency`, `deviceMemory`).
 */
export async function modifyBrowserFingerprint(context: BrowserContext): Promise<void> {
  await context.addInitScript((overrides) => {
    for (const [key, value] of Object.entries(overrides)) {
      Object.defineProperty(navigator, key, {
        get: () => value,
      });
    }
  }, NAVIGATOR_OVERRIDES);
}

/** Performs natural wheel scrolling with randomized deltas and pauses. */
export async function naturalScroll(page: Page, iterations = 3): Promise<void> {
  for (let i = 0; i < iterations; i++) {
    await page.mouse.wheel(randomInt(0, 50), randomInt(300, 500));
    await randomDelay(1000, 2000);
  }
}

/** Simulates realistic mouse movements and occasional Tab key presses on a CTM page. */
export async function simulateHumanBehavior(page: Page): Promise<void> {
  const moveCount = randomInt(3, 7);
  for (let i = 0; i < moveCount; i++) {
    await page.mouse.move(randomInt(100, 800), randomInt(100, 600));
    await randomDelay(100, 300);
  }

  if (Math.random() > 0.7) {
    await page.keyboard.press('Tab');
    await randomDelay(100, 200);
  }
}

/** Hovers over visible matching elements with human-like movement and delays between them. */
export async function hoverElementsNaturally(
  page: Page,
  locator: Locator,
  maxElements = 3,
): Promise<void> {
  const count = Math.min(await locator.count(), maxElements);
  for (let i = 0; i < count; i++) {
    const element = locator.nth(i);
    if (await element.isVisible().catch(() => false)) {
      await simulateHumanBehavior(page);
      await element.hover({ timeout: TIMEOUTS.shortUi }).catch(() => {});
      await randomDelay(500, 1500);
    }
  }
}
