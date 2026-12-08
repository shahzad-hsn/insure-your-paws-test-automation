import { expect, type Locator, type Page } from '@playwright/test';
import { MvcBasePage } from './MvcBasePage';
import type { PetScenario } from '../../../types/testData';

/**
 * PetQuote MVC Step 1 — Pet Details (`/Quote/Step1?affiliateNo=...`).
 * Reused both for Pet 1 (initial visit) and Pet 2..N (`Add Pet` from Step 3 with `petIndex=1..N`).
 */
export class MvcPetDetailsPage extends MvcBasePage {
  private readonly form: Locator;
  private readonly petNameInput: Locator;
  private readonly petDobInput: Locator;
  private readonly breedInput: Locator;
  private readonly breedIdHidden: Locator;
  private readonly breedSuggestions: Locator;
  private readonly valueRangeSelect: Locator;
  private readonly policyStartDateInput: Locator;
  private readonly nextButton: Locator;

  constructor(page: Page) {
    super(page);
    this.form = page.locator('#PetForm');
    this.petNameInput = page.locator('#Step1_PetName');
    this.petDobInput = page.locator('#Step1_PetDOB');
    this.breedInput = page.locator('#BreedName');
    this.breedIdHidden = page.locator('#Step1_BreedId');
    this.breedSuggestions = page.locator('.ui-autocomplete:visible li');
    this.valueRangeSelect = page.locator('#Step1_PetValueRangeId');
    this.policyStartDateInput = page.locator('#PolicyStartDate, #Step1_RequestedStartDate').first();
    this.nextButton = page.locator('#btnStep1');
  }

  async goto(entryPath: string): Promise<void> {
    await this.page.goto(entryPath, { waitUntil: 'domcontentloaded' });
    await this.waitForLoadersToSettle({ appearTimeout: 1000 });
    await this.dismissCookieConsentIfPresent();
    await this.verifyLoaded();
  }

  async verifyLoaded(): Promise<void> {
    await this.waitForLoadersToSettle({ appearTimeout: 500 });
    await this.dismissCookieConsentIfPresent();
    await expect(this.form).toBeVisible({ timeout: 30000 });
    await expect(this.petNameInput).toBeVisible();
  }

  async fillPetDetails(pet: PetScenario): Promise<void> {
    await this.petNameInput.fill(pet.name);

    const dobParts = pet.dob ?? this.getPastDate(pet.ageYears ?? 5);
    const dobText = this.formatSlashDate(dobParts.day, dobParts.month, dobParts.year);
    await this.petDobInput.fill(dobText);
    await this.petDobInput.press('Tab');

    await this.clickStyledRadio(pet.type === 'dog' ? 'PetTypeDog' : 'PetTypeCat');

    const subTypeMap: Record<PetScenario['breedType'], string> = {
      pedigree: 'AnimalTypePedigree',
      cross: 'AnimalTypeCross',
      moggie: 'AnimalTypeMixed',
    };
    await this.clickStyledRadio(subTypeMap[pet.breedType]);

    if (await this.breedInput.isVisible().catch(() => false)) {
      const targetBreed =
        pet.breed ?? (pet.breedType === 'moggie' ? 'Moggie' : pet.type === 'dog' ? 'Labrador' : 'Domestic');
      await this.selectBreedAutocomplete(targetBreed);
    }

    await this.clickStyledRadio(pet.gender === 'male' ? 'PetGenderMale' : 'PetGenderFemale');
    await this.clickStyledRadio(pet.neutered ? 'NeuteredSpayedYes' : 'NeuteredSpayedNo');

    if (await this.valueRangeSelect.isVisible().catch(() => false)) {
      if (pet.valueRangeLabel) {
        await this.valueRangeSelect.selectOption({ label: pet.valueRangeLabel });
      } else {
        await this.valueRangeSelect.selectOption({ index: 1 });
      }
    }

    await this.selectPolicyStartDate(pet.policyStart);
  }

  private async selectBreedAutocomplete(breedQuery: string): Promise<void> {
    await this.breedInput.scrollIntoViewIfNeeded();
    await this.breedInput.click();
    await this.breedInput.fill('');

    const searchPromise = this.page
      .waitForResponse(
        (res) =>
          /SearchBreedType/i.test(res.url()) &&
          res.request().method() === 'POST' &&
          res.status() >= 200 &&
          res.status() < 400,
        { timeout: 15000 },
      )
      .catch(() => null);

    await this.breedInput.pressSequentially(breedQuery, { delay: 30 });
    await searchPromise;

    await expect(this.breedSuggestions.first()).toBeVisible({ timeout: 15000 });
    const exactMatch = this.breedSuggestions.filter({
      hasText: new RegExp(`^\\s*${breedQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'i'),
    });

    if ((await exactMatch.count()) > 0) {
      await exactMatch.first().click();
    } else {
      await this.breedSuggestions.first().click();
    }

    await expect(this.breedIdHidden).not.toHaveValue('', { timeout: 10000 });
  }

  private async selectPolicyStartDate(policyStart: PetScenario['policyStart']): Promise<void> {
    if (policyStart === 'today') {
      const todayRadio = this.page.locator('#PolicyStartDateToday');
      if ((await todayRadio.count()) > 0) {
        await this.clickStyledRadio('PolicyStartDateToday');
        return;
      }
    }

    const tomorrowRadio = this.page.locator('#PolicyStartDateTomorrow');
    if (policyStart === 'tomorrow' && (await tomorrowRadio.count()) > 0) {
      await this.clickStyledRadio('PolicyStartDateTomorrow');
      return;
    }

    if (await this.policyStartDateInput.isVisible().catch(() => false)) {
      const targetDate = this.getFutureDateFormatted(policyStart === 'today' ? 0 : 1);
      await this.policyStartDateInput.fill(targetDate);
      await this.policyStartDateInput.press('Tab');
    }
  }

  async submitToNextStep(expectedStep: 'step2' | 'step3'): Promise<void> {
    await this.dismissCookieConsentIfPresent();
    await this.nextButton.scrollIntoViewIfNeeded();
    await expect(this.nextButton).toBeEnabled();
    await this.nextButton.click();

    const targetUrl = expectedStep === 'step2' ? /\/Quote\/Step2/i : /\/Quote\/Step3/i;
    await this.settlePostNavigation(targetUrl);
  }
}
