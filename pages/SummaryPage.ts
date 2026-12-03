import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from './BasePage';
import type { UserScenario } from '../types/testData';

export class SummaryPage extends BasePage {
  private readonly pageHeading: Locator;
  private readonly firstNameInput: Locator;
  private readonly lastNameInput: Locator;
  private readonly mobileInput: Locator;
  private readonly emailInput: Locator;
  private readonly agreeButton: Locator;
  private readonly nextButton: Locator;

  constructor(page: Page) {
    super(page);
    this.pageHeading = this.heading('Summary of cover');
    this.firstNameInput = page.getByTestId('first_name_fld');
    this.lastNameInput = page.getByTestId('surname_fld');
    this.mobileInput = page.getByTestId('mobile_number_fld');
    this.emailInput = page.getByTestId('email_address_fld');
    this.agreeButton = page.getByTestId('assumptions_btn');
    this.nextButton = page.getByTestId('next1_btn');
  }

  private dobField(partIndex: 0 | 1 | 2): Locator {
    return this.page.locator(`input[name="DOBInsurer-${partIndex}"]`);
  }

  private marketingButton(optIn: boolean): Locator {
    return this.page.getByTestId(optIn ? 'marketing_yes_btn' : 'marketing_no_btn');
  }

  private summaryRowValue(label: string | RegExp): Locator {
    return this.page
      .locator('div')
      .filter({ has: this.heading(label) })
      .last()
      .locator('.info-desc')
      .first();
  }

  private multiPetSummaryHeading(petName: string): Locator {
    return this.heading(new RegExp(`Cover for\\s+${petName}`, 'i'));
  }

  async verifyLoaded(petNames: string[] = []): Promise<void> {
    await this.waitForLoadersToSettle({ appearTimeout: 1000 });
    await expect(this.pageHeading).toBeVisible();
    await this.verifyActiveStep('Summary', /\/journey\/step3/);

    if (petNames.length > 0) {
      await this.verifyPetsInSummary(petNames);
    }
  }

  /**
   * Dynamically verifies all pets from the input data appear in Policy Summary:
   * - 1 pet: verifies `Pet name:` row value
   * - N pets: verifies `Cover for <PetName>` heading for every pet
   */
  async verifyPetsInSummary(petNames: string[]): Promise<void> {
    if (petNames.length === 1) {
      await expect(this.page.getByText(petNames[0], { exact: true }).first()).toBeVisible();
      return;
    }

    for (const name of petNames) {
      await expect(this.multiPetSummaryHeading(name)).toBeVisible();
    }
  }

  async getTotalMonthlyPriceText(): Promise<string> {
    const priceLocator = this.summaryRowValue('Total Monthly Price');
    await expect(priceLocator).toBeVisible();
    return ((await priceLocator.textContent()) ?? '').trim();
  }

  async fillOwnerDetails(user: UserScenario): Promise<void> {
    await this.firstNameInput.fill(user.firstName);
    await this.lastNameInput.fill(user.lastName);
    await this.mobileInput.fill(user.mobile);
    await this.emailInput.fill(user.email);

    await this.dobField(0).fill(user.dob.day);
    await this.dobField(1).fill(user.dob.month);
    await this.dobField(2).fill(user.dob.year);

    await this.marketingButton(user.marketing ?? false).click();

    await expect(this.agreeButton).toBeVisible();
    await this.agreeButton.click();
  }

  async proceedToPayment(): Promise<void> {
    await expect(this.nextButton).toBeEnabled();
    await this.nextButton.click();
    await this.waitForLoadersToSettle({ appearTimeout: 1500 });
    await this.verifyActiveStep('Pay', /\/journey\/step4/);
  }
}
