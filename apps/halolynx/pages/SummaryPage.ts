import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from '../../../core/BasePage';
import type { UserScenario } from '../../../types/testData';

/**
 * HaloLynx Step 3 — Summary of Cover & Policyholder Details.
 * Supports both HaloLynx v1 (`staging.insureyourpaws.co.uk`) and
 * HaloLynx v2 (`petie.ppr.halolynx.com`).
 */
export class HaloLynxSummaryPage extends BasePage {
  private readonly pageHeading: Locator;
  private readonly firstNameInput: Locator;
  private readonly lastNameInput: Locator;
  private readonly mobileInput: Locator;
  private readonly emailInput: Locator;
  private readonly autoRenewAgreeButton: Locator;
  private readonly agreeButton: Locator;
  private readonly nextButton: Locator;
  private readonly v2TotalSummaryValue: Locator;

  constructor(page: Page) {
    super(page);
    this.pageHeading = this.heading('Summary of cover');
    this.firstNameInput = page.getByTestId('first_name_fld').or(page.locator('#first_name'));
    this.lastNameInput = page.getByTestId('surname_fld').or(page.locator('#last_name'));
    this.mobileInput = page.getByTestId('mobile_number_fld').or(page.locator('#mobile_number'));
    this.emailInput = page.getByTestId('email_address_fld').or(page.locator('#user_email'));
    this.autoRenewAgreeButton = page.locator('button[name="auto_renew"]');
    this.agreeButton = page.getByTestId('assumptions_btn');
    this.nextButton = page
      .getByTestId('next1_btn')
      .or(page.locator('button.primary-next-btn[type="submit"]'));
    this.v2TotalSummaryValue = page.locator('.policy-summary-total-value').first();
  }

  private dobField(partIndex: 0 | 1 | 2): Locator {
    return this.page.locator(`input[name="DOBInsurer-${partIndex}"]`);
  }

  private marketingButton(optIn: boolean): Locator {
    const v1 = this.page.getByTestId(optIn ? 'marketing_yes_btn' : 'marketing_no_btn');
    // Note: HaloLynx v2 DOM uses the spelling "markeeting" on Step 3
    const v2 = this.page.locator(optIn ? 'label[for="markeeting-yes"]' : 'label[for="markeeting-no"]');
    return v1.or(v2).first();
  }

  private summaryRowValue(label: string | RegExp): Locator {
    return this.page
      .locator('div')
      .filter({ has: this.heading(label) })
      .last()
      .locator('.info-desc')
      .first();
  }

  private petSummaryHeading(petName: string): Locator {
    return this.heading(new RegExp(`(Cover for\\s+${petName}|${petName}.*cover)`, 'i'));
  }

  async verifyLoaded(petNames: string[] = []): Promise<void> {
    await this.waitForLoadersToSettle({ appearTimeout: 1000 });
    await expect(this.pageHeading).toBeVisible();
    await this.verifyActiveStep('Summary', /\/journey\/step3/);

    if (petNames.length > 0) {
      await this.verifyPetsInSummary(petNames);
    }
  }

  async verifyPetsInSummary(petNames: string[]): Promise<void> {
    if (petNames.length === 1) {
      const petText = this.page.getByText(new RegExp(petNames[0], 'i')).first();
      await expect(petText).toBeVisible();
      return;
    }

    for (const name of petNames) {
      await expect(this.petSummaryHeading(name).first()).toBeVisible();
    }
  }

  async getTotalMonthlyPriceText(): Promise<string> {
    if (await this.v2TotalSummaryValue.isVisible().catch(() => false)) {
      const text = ((await this.v2TotalSummaryValue.textContent()) ?? '').trim();
      const monthlyMatch = text.match(/([£€]\s?[\d,]+\.\d{2})\s*per month/i);
      if (monthlyMatch) {
        return monthlyMatch[1].replace(/\s+/g, '');
      }
      const fallbackMatch = text.match(/[£€]\s?[\d,]+\.\d{2}/);
      return fallbackMatch ? fallbackMatch[0].replace(/\s+/g, '') : text;
    }

    const priceLocator = this.summaryRowValue('Total Monthly Price');
    await expect(priceLocator).toBeVisible();
    return ((await priceLocator.textContent()) ?? '').trim();
  }

  async fillOwnerDetails(user: UserScenario): Promise<void> {
    if (await this.firstNameInput.first().isVisible().catch(() => false)) {
      const currentFirst = await this.firstNameInput.first().inputValue();
      if (!currentFirst) await this.firstNameInput.first().fill(user.firstName);
    }
    if (await this.lastNameInput.first().isVisible().catch(() => false)) {
      const currentLast = await this.lastNameInput.first().inputValue();
      if (!currentLast) await this.lastNameInput.first().fill(user.lastName);
    }
    if (await this.mobileInput.first().isVisible().catch(() => false)) {
      const currentMobile = await this.mobileInput.first().inputValue();
      if (!currentMobile) await this.mobileInput.first().fill(user.mobile);
    }
    if (await this.emailInput.first().isVisible().catch(() => false)) {
      const currentEmail = await this.emailInput.first().inputValue();
      if (!currentEmail) await this.emailInput.first().fill(user.email);
    }

    if (!(await this.dobField(0).inputValue())) await this.dobField(0).fill(user.dob.day);
    if (!(await this.dobField(1).inputValue())) await this.dobField(1).fill(user.dob.month);
    if (!(await this.dobField(2).inputValue())) await this.dobField(2).fill(user.dob.year);

    await this.marketingButton(user.marketing ?? false).click();

    if (await this.autoRenewAgreeButton.isVisible().catch(() => false)) {
      const alreadyPressed =
        (await this.autoRenewAgreeButton.getAttribute('aria-pressed')) === 'true';
      if (!alreadyPressed) {
        await this.autoRenewAgreeButton.click();
      }
    }

    await expect(this.agreeButton).toBeVisible();
    await this.agreeButton.click();
  }

  async proceedToPayment(): Promise<void> {
    await expect(this.nextButton.first()).toBeEnabled();
    await this.nextButton.first().click();
    await this.waitForLoadersToSettle({ appearTimeout: 1500 });
    await this.verifyActiveStep('Pay', /\/journey\/step4/);
  }
}
