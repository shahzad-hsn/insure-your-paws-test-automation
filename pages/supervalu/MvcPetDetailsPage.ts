import { expect, type Locator, type Page } from '@playwright/test';
import { TIMEOUTS } from '@config/timeouts';
import type { PetScenario } from '@typings/testData';
import { formatSlashDate, getFutureDateFormatted, getPastDate } from '@utils/dates';
import { escapeRegex } from '@utils/stringUtils';
import { MvcBasePage } from './MvcBasePage';

const MVC_PET_DETAILS_LOCATORS = {
  form: '#PetForm',
  petNameInput: '#Step1_PetName',
  petDobInput: '#Step1_PetDOB',
  breedInput: '#BreedName',
  breedIdHidden: '#Step1_BreedId',
  breedSuggestions: '.ui-autocomplete:visible li',
  valueRangeSelect: '#Step1_PetValueRangeId',
  policyStartTodayRadio: '#PolicyStartDateToday',
  policyStartTomorrowRadio: '#PolicyStartDateTomorrow',
  policyStartDateInput: '#PolicyStartDate, #Step1_RequestedStartDate',
  nextButton: '#btnStep1',
} as const;

const MVC_SUBTYPE_RADIO_ID: Record<PetScenario['breedType'], string> = {
  pedigree: 'AnimalTypePedigree',
  cross: 'AnimalTypeCross',
  moggie: 'AnimalTypeMixed',
};

/**
 * SuperValu PetQuote MVC Step 1 — Pet Details (`/Quote/Step1?affiliateNo=...`).
 * Reused both for Pet 1 and Pet 2..N (`Add Pet` from Step 3 with `petIndex=1..N`).
 */
export class MvcPetDetailsPage extends MvcBasePage {
  private readonly form: Locator;
  private readonly petNameInput: Locator;
  private readonly petDobInput: Locator;
  private readonly breedInput: Locator;
  private readonly breedIdHidden: Locator;
  private readonly breedSuggestions: Locator;
  private readonly valueRangeSelect: Locator;
  private readonly policyStartTodayRadio: Locator;
  private readonly policyStartTomorrowRadio: Locator;
  private readonly policyStartDateInput: Locator;
  private readonly nextButton: Locator;

  constructor(page: Page) {
    super(page);
    this.form = page.locator(MVC_PET_DETAILS_LOCATORS.form);
    this.petNameInput = page.locator(MVC_PET_DETAILS_LOCATORS.petNameInput);
    this.petDobInput = page.locator(MVC_PET_DETAILS_LOCATORS.petDobInput);
    this.breedInput = page.locator(MVC_PET_DETAILS_LOCATORS.breedInput);
    this.breedIdHidden = page.locator(MVC_PET_DETAILS_LOCATORS.breedIdHidden);
    this.breedSuggestions = page.locator(MVC_PET_DETAILS_LOCATORS.breedSuggestions);
    this.valueRangeSelect = page.locator(MVC_PET_DETAILS_LOCATORS.valueRangeSelect);
    this.policyStartTodayRadio = page.locator(MVC_PET_DETAILS_LOCATORS.policyStartTodayRadio);
    this.policyStartTomorrowRadio = page.locator(MVC_PET_DETAILS_LOCATORS.policyStartTomorrowRadio);
    this.policyStartDateInput = page.locator(MVC_PET_DETAILS_LOCATORS.policyStartDateInput).first();
    this.nextButton = page.locator(MVC_PET_DETAILS_LOCATORS.nextButton);
  }

  /** Navigates directly to the SuperValu affiliate Step 1 entry URL and verifies readiness. */
  async goto(entryPath: string): Promise<void> {
    await this.navigate(entryPath);
    await this.dismissCookieConsentIfPresent();
    await this.verifyLoaded();
  }

  /** Verifies `#PetForm` and the pet name input are visible. */
  async verifyLoaded(): Promise<void> {
    await this.waitForLoadersToSettle({ appearTimeout: TIMEOUTS.loaderAppearBrief });
    await expect(this.form).toBeVisible({ timeout: TIMEOUTS.paymentUi });
    await expect(this.petNameInput).toBeVisible();
  }

  /**
   * Completes all Step 1 pet fields: name, DOB, species, subtype, jQuery autocomplete breed,
   * gender, neutered status, purchase value range, and policy start date.
   */
  async fillPetDetails(pet: PetScenario): Promise<void> {
    await this.petNameInput.fill(pet.name);

    const dobParts = pet.dob ?? getPastDate(pet.ageYears ?? 5);
    await this.petDobInput.fill(formatSlashDate(dobParts));
    await this.petDobInput.press('Tab');

    await this.clickStyledRadio(pet.type === 'dog' ? 'PetTypeDog' : 'PetTypeCat');
    await this.clickStyledRadio(MVC_SUBTYPE_RADIO_ID[pet.breedType]);

    if (!pet.breed) {
      throw new Error(`SuperValu pet scenario "${pet.name}" must specify a "breed" value in JSON.`);
    }
    await expect(this.breedInput).toBeVisible();
    await this.selectBreedAutocomplete(pet.breed);

    await this.clickStyledRadio(pet.gender === 'male' ? 'PetGenderMale' : 'PetGenderFemale');
    await this.clickStyledRadio(pet.neutered ? 'NeuteredSpayedYes' : 'NeuteredSpayedNo');

    if (!pet.valueRangeLabel) {
      throw new Error(
        `SuperValu pet scenario "${pet.name}" must specify a "valueRangeLabel" value in JSON.`,
      );
    }
    await expect(this.valueRangeSelect).toBeVisible();
    await this.valueRangeSelect.selectOption({ label: pet.valueRangeLabel });

    await this.selectPolicyStartDate(pet.policyStart);
  }

  /**
   * Drives the jQuery UI breed autocomplete (`POST /SearchBreedType`), chooses an exact
   * match when available (or the first suggestion otherwise), and asserts `#Step1_BreedId`
   * is populated before moving on so form validation never fails silently.
   * Retries once if an async OneTrust cookie banner pops up mid-typing and blurs `#BreedName`,
   * which closes jQuery UI's `.ui-autocomplete` dropdown.
   */
  private async selectBreedAutocomplete(breedQuery: string): Promise<void> {
    await this.breedInput.scrollIntoViewIfNeeded();

    for (let attempt = 0; attempt < 2; attempt++) {
      await this.dismissCookieConsentIfPresent();
      await this.breedInput.click();
      await this.breedInput.fill('');

      try {
        await this.runWithApiAndLoader(
          async () => {
            await this.breedInput.pressSequentially(breedQuery, { delay: 30 });
          },
          {
            urlPattern: /SearchBreedType/i,
            method: 'POST',
            apiTimeout: TIMEOUTS.ui,
            appearTimeout: 0,
          },
        );
      } catch (error) {
        if (error instanceof Error && /API request failed:/i.test(error.message)) {
          throw error;
        }
      }

      const dropdownOpen = await this.breedSuggestions
        .first()
        .waitFor({ state: 'visible', timeout: attempt === 0 ? TIMEOUTS.shortUi : TIMEOUTS.ui })
        .then(() => true)
        .catch(() => false);

      if (dropdownOpen) {
        break;
      }
      if (attempt === 1) {
        await expect(this.breedSuggestions.first()).toBeVisible({ timeout: TIMEOUTS.ui });
      }
    }

    const exactMatch = this.breedSuggestions.filter({
      hasText: new RegExp(`^\\s*${escapeRegex(breedQuery)}\\s*$`, 'i'),
    });

    if ((await exactMatch.count()) > 0) {
      await exactMatch.first().click();
    } else {
      await this.breedSuggestions.first().click();
    }

    await expect(this.breedIdHidden).not.toHaveValue('', { timeout: TIMEOUTS.ui });
  }

  /** Selects policy start date via Foundation radio buttons when present, or the date text input. */
  private async selectPolicyStartDate(policyStart: PetScenario['policyStart']): Promise<void> {
    if (policyStart === 'today' && (await this.policyStartTodayRadio.count()) > 0) {
      await this.clickStyledRadio('PolicyStartDateToday');
      return;
    }

    if (policyStart === 'tomorrow' && (await this.policyStartTomorrowRadio.count()) > 0) {
      await this.clickStyledRadio('PolicyStartDateTomorrow');
      return;
    }

    if (await this.policyStartDateInput.isVisible().catch(() => false)) {
      await this.policyStartDateInput.fill(getFutureDateFormatted(policyStart === 'today' ? 0 : 1));
      await this.policyStartDateInput.press('Tab');
    }
  }

  /** Submits Step 1 and waits for redirect to Step 2 (Pet 1) or Step 3 (Pet 2..N). */
  async submitToNextStep(expectedStep: 'step2' | 'step3'): Promise<void> {
    await this.nextButton.scrollIntoViewIfNeeded();
    await expect(this.nextButton).toBeEnabled();
    await this.nextButton.click({ timeout: TIMEOUTS.navigation });

    await this.settlePostNavigation(
      expectedStep === 'step2' ? /\/Quote\/Step2/i : /\/Quote\/Step3/i,
    );
  }
}
