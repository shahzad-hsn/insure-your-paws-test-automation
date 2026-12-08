import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from '../../../core/BasePage';

/**
 * Compare the Market (CTM) UAT Pet Journey Page (`https://journey-gateway-product.uat.ctmers.io/`).
 *
 * Verified live controls from CTM UAT landing page (`/journey/pet/questions/pet-name`):
 * - Cookie banner: `#cmgr-accept-all-cookies`
 * - Step 1 Pet name: `#name-input`, `#pet-name-next-button`
 * - Built-in CTM UAT Fastfill toolbar: `#risk-directory`, `#start-button`, `#go-to-results-button`
 *
 * Note: CTM UAT applies Cloudflare WAF protection to POST submissions from non-allowlisted /
 * non-UK IPs. `assertNotBlockedByWaf()` fails fast with an actionable diagnostic if triggered.
 */
export class CtmJourneyPage extends BasePage {
  private readonly ctmAcceptCookiesButton: Locator;
  private readonly petNameInput: Locator;
  private readonly petNameNextButton: Locator;
  private readonly riskDirectorySelect: Locator;
  private readonly goToResultsButton: Locator;
  private readonly wafBlockedHeading: Locator;

  constructor(page: Page) {
    super(page);
    this.ctmAcceptCookiesButton = page.locator('#cmgr-accept-all-cookies');
    this.petNameInput = page.locator('#name-input');
    this.petNameNextButton = page.locator('#pet-name-next-button');
    this.riskDirectorySelect = page.locator('#risk-directory');
    this.goToResultsButton = page.locator('#go-to-results-button');
    this.wafBlockedHeading = page.getByRole('heading', { name: /Sorry, you have been blocked/i });
  }

  async goto(entryPath: string): Promise<void> {
    await this.page.goto(entryPath, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await this.assertNotBlockedByWaf('initial page load');
    await this.dismissCtmCookieBanner();
    await expect(this.petNameInput).toBeVisible({ timeout: 30000 });
  }

  async dismissCtmCookieBanner(): Promise<void> {
    const visible = await this.ctmAcceptCookiesButton
      .waitFor({ state: 'visible', timeout: 5000 })
      .then(() => true)
      .catch(() => false);
    if (visible) {
      await this.ctmAcceptCookiesButton.click();
    }
  }

  async assertNotBlockedByWaf(stage: string): Promise<void> {
    if (await this.wafBlockedHeading.isVisible().catch(() => false)) {
      throw new Error(
        `CTM UAT Cloudflare WAF blocked the request during "${stage}" ("Sorry, you have been blocked"). ` +
          `Connect to the UK/corporate VPN or allowlist your IP for uat.ctmers.io before running the iyp-ctm project.`,
      );
    }
  }

  /**
   * Uses CTM UAT's built-in Fastfill toolbar (`#risk-directory` + `#go-to-results-button`)
   * to jump directly to CTM Results with a pre-configured UAT risk scenario.
   */
  async fastfillToResults(riskScenario: string): Promise<void> {
    await this.assertNotBlockedByWaf('fastfill start');
    await expect(this.riskDirectorySelect).toBeAttached({ timeout: 15000 });
    await this.riskDirectorySelect.selectOption({ label: riskScenario }, { force: true });
    await this.goToResultsButton.click({ force: true });

    await this.page.waitForLoadState('domcontentloaded');
    await this.assertNotBlockedByWaf('fastfill submission');
  }

  /**
   * Enters the first pet's name on `/journey/pet/questions/pet-name` and clicks Next.
   */
  async submitPetName(petName: string): Promise<void> {
    await this.petNameInput.fill(petName);
    await this.petNameNextButton.click();
    await this.page.waitForLoadState('domcontentloaded');
    await this.assertNotBlockedByWaf('pet-name POST submission');
  }
}
