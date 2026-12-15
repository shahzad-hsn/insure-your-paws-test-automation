import type { Locator, Page } from '@playwright/test';

const COOKIE_BANNER_LOCATORS = {
  bannerTrigger: '#onetrust-banner-sdk, #onetrust-reject-all-handler',
  rejectAllButton: '#onetrust-reject-all-handler',
  acceptAllButton: '#onetrust-accept-btn-handler',
  overlayNodes: '#onetrust-consent-sdk, #onetrust-banner-sdk, .onetrust-pc-dark-filter',
} as const;

/**
 * Reusable OneTrust Cookie Consent component shared across all brands.
 * Provides both on-demand dismissal and an automatic Playwright `addLocatorHandler`
 * so asynchronous cookie banners never intercept clicks.
 */
export class CookieBanner {
  private readonly bannerTrigger: Locator;
  private readonly rejectAllButton: Locator;
  private readonly acceptAllButton: Locator;
  private readonly overlayNodes: Locator;

  constructor(private readonly page: Page) {
    this.bannerTrigger = page.locator(COOKIE_BANNER_LOCATORS.bannerTrigger).first();
    this.rejectAllButton = page
      .locator(COOKIE_BANNER_LOCATORS.rejectAllButton)
      .or(page.getByRole('button', { name: 'Reject All' }))
      .first();
    this.acceptAllButton = page
      .locator(COOKIE_BANNER_LOCATORS.acceptAllButton)
      .or(page.getByRole('button', { name: 'Accept All' }))
      .first();
    this.overlayNodes = page.locator(COOKIE_BANNER_LOCATORS.overlayNodes);
  }

  /**
   * Dismisses OneTrust cookie overlays by clicking Reject/Accept if visible and stripping
   * residual modal mask nodes that can linger during SPA hydration.
   */
  async dismissIfPresent(): Promise<void> {
    if (await this.rejectAllButton.isVisible().catch(() => false)) {
      await this.rejectAllButton.click({ force: true }).catch(() => undefined);
    } else if (await this.acceptAllButton.isVisible().catch(() => false)) {
      await this.acceptAllButton.click({ force: true }).catch(() => undefined);
    }

    if ((await this.overlayNodes.count().catch(() => 0)) > 0) {
      await this.page
        .evaluate(() => {
          document.getElementById('onetrust-consent-sdk')?.remove();
          document.getElementById('onetrust-banner-sdk')?.remove();
          document.querySelector('.onetrust-pc-dark-filter')?.remove();
        })
        .catch(() => undefined);
    }
  }

  /** Registers an automatic Playwright locator handler on `page` for async OneTrust popups. */
  async registerAutoDismissHandler(): Promise<void> {
    await this.page.addLocatorHandler(this.bannerTrigger, async () => {
      await this.dismissIfPresent();
    });
  }
}
