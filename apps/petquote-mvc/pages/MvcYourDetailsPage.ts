import { expect, type Locator, type Page } from '@playwright/test';
import { MvcBasePage } from './MvcBasePage';
import type { UserScenario } from '../../../types/testData';

/**
 * PetQuote MVC Step 2 — Your Details (`/Quote/Step2`, `#CustomerForm`).
 * Completed once per quote; multi-pet additions skip Step 2 automatically.
 */
export class MvcYourDetailsPage extends MvcBasePage {
  private readonly form: Locator;
  private readonly firstNameInput: Locator;
  private readonly lastNameInput: Locator;
  private readonly mobileInput: Locator;
  private readonly emailInput: Locator;
  private readonly dobInput: Locator;
  private readonly addressSearchInput: Locator;
  private readonly addressSuggestions: Locator;
  private readonly realRewardsInput: Locator;
  private readonly nextButton: Locator;

  constructor(page: Page) {
    super(page);
    this.form = page.locator('#CustomerForm');
    this.firstNameInput = page.locator('#Step2_FirstName');
    this.lastNameInput = page.locator('#Step2_LastName');
    this.mobileInput = page.locator('#Step2_Mobile');
    this.emailInput = page.locator('#Step2_Email');
    this.dobInput = page.locator('#Step2_DOB');
    this.addressSearchInput = page.locator('#Step2_SearchEircodeOrAddress');
    this.addressSuggestions = page.locator('.ui-autocomplete:visible li, .address-list li:visible');
    this.realRewardsInput = page.locator('#Step2_RealRewardNo');
    this.nextButton = page.locator('#btnStep2');
  }

  async verifyLoaded(): Promise<void> {
    await this.waitForLoadersToSettle({ appearTimeout: 500 });
    await this.dismissCookieConsentIfPresent();
    await expect(this.page).toHaveURL(/\/Quote\/Step2/i);
    await expect(this.form).toBeVisible();
    await expect(this.firstNameInput).toBeVisible();
  }

  async fillCustomerDetails(user: UserScenario): Promise<void> {
    const titleKey = (user.title ?? 'mr').toLowerCase().replace(/[^a-z]/g, '');
    await this.clickStyledRadio(`title-choice-${titleKey}`);

    await this.firstNameInput.fill(user.firstName);
    await this.lastNameInput.fill(user.lastName);
    await this.mobileInput.fill(user.mobile);
    await this.emailInput.fill(user.email);

    const dobText = this.formatSlashDate(user.dob.day, user.dob.month, user.dob.year);
    await this.dobInput.fill(dobText);
    await this.dobInput.press('Tab');

    if (user.eircode) {
      await this.lookupAndSelectAddress(user.eircode);
    }

    await this.clickStyledRadio(user.marketing ? 'MarketPrefYes' : 'MarketPrefNo');

    if (user.realRewardsNumber && (await this.realRewardsInput.isVisible().catch(() => false))) {
      await this.realRewardsInput.fill(user.realRewardsNumber);
    }
  }

  private async lookupAndSelectAddress(eircodeOrQuery: string): Promise<void> {
    await this.addressSearchInput.scrollIntoViewIfNeeded();
    await this.addressSearchInput.click();
    await this.addressSearchInput.fill('');

    const searchPromise = this.page
      .waitForResponse(
        (res) =>
          /SearchAddress/i.test(res.url()) &&
          res.status() >= 200 &&
          res.status() < 400,
        { timeout: 15000 },
      )
      .catch(() => null);

    await this.addressSearchInput.pressSequentially(eircodeOrQuery, { delay: 25 });
    await searchPromise;

    // Exact Irish Eircodes (e.g. "D02 X285") auto-resolve and populate the full address
    // directly without keeping a suggestion dropdown open; partial queries render a list.
    const outcome = await Promise.race([
      this.addressSuggestions
        .first()
        .waitFor({ state: 'visible', timeout: 15000 })
        .then(() => 'dropdown' as const),
      this.page
        .waitForFunction(
          () => {
            const addr1 = document.querySelector<HTMLInputElement>('#Step2_Address1')?.value?.trim();
            const postCode = document.querySelector<HTMLInputElement>('#Step2_PostCode')?.value?.trim();
            const searchVal =
              document.querySelector<HTMLInputElement>('#Step2_SearchEircodeOrAddress')?.value?.trim() ??
              '';
            return Boolean(addr1 || postCode || searchVal.includes(','));
          },
          undefined,
          { timeout: 15000 },
        )
        .then(() => 'auto-resolved' as const),
    ]);

    if (outcome === 'dropdown') {
      const loadAddressPromise = this.page
        .waitForResponse(
          (res) =>
            /LoadAddress/i.test(res.url()) &&
            res.status() >= 200 &&
            res.status() < 400,
          { timeout: 15000 },
        )
        .catch(() => null);

      await this.addressSuggestions.first().click();
      await loadAddressPromise;
    }

    await this.waitForLoadersToSettle({ appearTimeout: 500 });
  }

  async submitToCoverStep(): Promise<void> {
    await this.dismissCookieConsentIfPresent();
    await this.nextButton.scrollIntoViewIfNeeded();
    await expect(this.nextButton).toBeEnabled();
    await this.nextButton.click();
    await this.settlePostNavigation(/\/Quote\/Step3/i);
  }
}
