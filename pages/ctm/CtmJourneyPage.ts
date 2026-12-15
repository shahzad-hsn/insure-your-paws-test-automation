import { expect, type Locator, type Page } from '@playwright/test';
import { TIMEOUTS } from '@config/timeouts';
import { naturalScroll, randomDelay, simulateHumanBehavior } from '@utils/ctmStealth';
import { CtmBasePage } from './CtmBasePage';

const CTM_JOURNEY_LOCATORS = {
  petNameInput: '#name-input',
  petNameNextButton: '#pet-name-next-button',
  riskDirectorySelect: '#risk-directory',
  pageDirectorySelect: '#page-directory',
  startFastfillButton: '#start-button',
} as const;

/**
 * Compare the Market (CTM) UAT Pet Journey Page (`https://journey-gateway-product.uat.ctmers.io/`).
 */
export class CtmJourneyPage extends CtmBasePage {
  private readonly petNameInput: Locator;
  private readonly petNameNextButton: Locator;
  private readonly riskDirectorySelect: Locator;
  private readonly pageDirectorySelect: Locator;
  private readonly startFastfillButton: Locator;

  constructor(page: Page) {
    super(page);
    this.petNameInput = page.locator(CTM_JOURNEY_LOCATORS.petNameInput);
    this.petNameNextButton = page.locator(CTM_JOURNEY_LOCATORS.petNameNextButton);
    this.riskDirectorySelect = page.locator(CTM_JOURNEY_LOCATORS.riskDirectorySelect);
    this.pageDirectorySelect = page.locator(CTM_JOURNEY_LOCATORS.pageDirectorySelect);
    this.startFastfillButton = page.locator(CTM_JOURNEY_LOCATORS.startFastfillButton);
  }

  /** Navigates to the CTM UAT entry path, verifies no WAF block, and waits for Step 1. */
  async goto(entryPath: string): Promise<void> {
    await this.navigate(entryPath);
    await this.assertNotBlockedByWaf('initial page load');
    await this.dismissCtmCookieBanner();
    await naturalScroll(this.page);
    await simulateHumanBehavior(this.page);
    await randomDelay(2000, 4000);
    await expect(this.petNameInput).toBeVisible({ timeout: TIMEOUTS.paymentUi });
  }

  /**
   * Uses CTM UAT's built-in QA fastfill UI runner (`#risk-directory` + `#page-directory` +
   * `#start-button`) to walk the UAT forms through to aggregator quote results without calling
   * the internal-only `shadow.ctmers.io` capture API.
   */
  async fastfillToResults(riskScenario: string): Promise<void> {
    await this.assertNotBlockedByWaf('fastfill start');
    await expect(this.riskDirectorySelect).toBeAttached({ timeout: TIMEOUTS.ui });
    await this.riskDirectorySelect.selectOption({ label: riskScenario }, { force: true });
    await this.pageDirectorySelect.selectOption({ label: 'results' }, { force: true });
    if (await this.startFastfillButton.isVisible().catch(() => false)) {
      await this.startFastfillButton.click();
    } else {
      await this.startFastfillButton.evaluate((el: HTMLElement) => el.click());
    }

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
