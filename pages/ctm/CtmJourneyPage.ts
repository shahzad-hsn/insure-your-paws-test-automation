import { expect, type Locator, type Page } from '@playwright/test';
import { TIMEOUTS } from '../../config/timeouts';
import { CtmBasePage } from './CtmBasePage';

const CTM_JOURNEY_LOCATORS = {
  petNameInput: '#name-input',
  petNameNextButton: '#pet-name-next-button',
  riskDirectorySelect: '#risk-directory',
  goToResultsButton: '#go-to-results-button',
} as const;

/**
 * Compare the Market (CTM) UAT Pet Journey Page (`https://journey-gateway-product.uat.ctmers.io/`).
 */
export class CtmJourneyPage extends CtmBasePage {
  private readonly petNameInput: Locator;
  private readonly petNameNextButton: Locator;
  private readonly riskDirectorySelect: Locator;
  private readonly goToResultsButton: Locator;

  constructor(page: Page) {
    super(page);
    this.petNameInput = page.locator(CTM_JOURNEY_LOCATORS.petNameInput);
    this.petNameNextButton = page.locator(CTM_JOURNEY_LOCATORS.petNameNextButton);
    this.riskDirectorySelect = page.locator(CTM_JOURNEY_LOCATORS.riskDirectorySelect);
    this.goToResultsButton = page.locator(CTM_JOURNEY_LOCATORS.goToResultsButton);
  }

  /** Navigates to the CTM UAT entry path, verifies no WAF block, and waits for Step 1. */
  async goto(entryPath: string): Promise<void> {
    await this.navigate(entryPath);
    await this.assertNotBlockedByWaf('initial page load');
    await this.dismissCtmCookieBanner();
    await expect(this.petNameInput).toBeVisible({ timeout: TIMEOUTS.paymentUi });
  }

  /**
   * Uses CTM UAT's built-in QA fastfill menu (`#risk-directory` + `#go-to-results-button`)
   * to jump straight to pre-populated single-pet or multi-pet aggregator quote results.
   */
  async fastfillToResults(riskScenario: string): Promise<void> {
    await this.assertNotBlockedByWaf('fastfill start');
    await expect(this.riskDirectorySelect).toBeAttached({ timeout: TIMEOUTS.ui });
    await this.riskDirectorySelect.selectOption({ label: riskScenario }, { force: true });
    await this.goToResultsButton.click({ force: true });

    await this.page.waitForLoadState('domcontentloaded');
    await this.assertNotBlockedByWaf('fastfill submission');
  }

  /** Submits Step 1 pet name manually when walking the CTM questionnaire step by step. */
  async submitPetName(petName: string): Promise<void> {
    await this.petNameInput.fill(petName);
    await this.petNameNextButton.click();
    await this.page.waitForLoadState('domcontentloaded');
    await this.assertNotBlockedByWaf('pet-name POST submission');
  }
}
