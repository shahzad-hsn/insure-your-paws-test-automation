import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from '../../../core/BasePage';
import type {
  Address,
  BreedType,
  PetGender,
  PetScenario,
  PetType,
  PolicyStart,
} from '../../../types/testData';

const BREED_TEST_ID: Record<BreedType, string> = {
  pedigree: 'type_of_animal_pedidree_btn',
  cross: 'type_of_animal_cross_btn',
  moggie: 'type_of_animal_mixed_btn',
};

const BREED_LABEL_V2: Record<BreedType, RegExp> = {
  pedigree: /^Pedigree$/i,
  cross: /^Cross$/i,
  moggie: /^(Moggie|Mixed)$/i,
};

/**
 * HaloLynx Step 1 — Pet Details.
 * Supports both HaloLynx v1 (`staging.insureyourpaws.co.uk`) and
 * HaloLynx v2 (`petie.ppr.halolynx.com`).
 */
export class HaloLynxPetDetailsPage extends BasePage {
  private readonly pageHeading: Locator;
  private readonly getQuoteButton: Locator;
  private readonly addPetButton: Locator;
  private readonly findAddressButton: Locator;
  private readonly manualAddressLink: Locator;
  private readonly v2AddressCombobox: Locator;

  constructor(page: Page) {
    super(page);
    this.pageHeading = this.heading('Tell us about your pet');
    this.getQuoteButton = page
      .getByTestId('get_quote2_btn')
      .or(page.locator('button.step1-submit-btn'));
    this.addPetButton = page
      .getByTestId('pet_add_btn')
      .or(page.locator('button.step1-add-pet-btn'));
    this.findAddressButton = page.getByTestId('find_address_btn');
    this.manualAddressLink = page.getByTestId('manual_address_lnk');
    this.v2AddressCombobox = page.locator('input#post_code[role="combobox"]');
  }

  private petNameInput(petIndex: number): Locator {
    return this.page.locator(`input[name="pets[${petIndex}].pet_name"]`);
  }

  private petCard(petIndex: number): Locator {
    return this.page.locator('.custom-card, .step1-pet-card', {
      has: this.petNameInput(petIndex),
    });
  }

  private amountPaidInput(petIndex: number): Locator {
    return this.page.locator(`input[name="pets[${petIndex}].amount_paid"]`);
  }

  private didntPayCheckbox(petIndex: number): Locator {
    return this.petCard(petIndex).getByTestId('no_pay_btn');
  }

  private speciesButton(type: PetType, petIndex: number): Locator {
    const v1 = this.petCard(petIndex).getByTestId(type === 'cat' ? 'cat_btn' : 'dog_btn');
    const v2 = this.page
      .locator(`fieldset#step1-field-pets-${petIndex}-pet label.step1-toggle-btn`)
      .filter({ hasText: type === 'cat' ? /^Cat$/i : /^Dog$/i });
    return v1.or(v2).first();
  }

  private breedTypeButton(breedType: BreedType, petIndex: number): Locator {
    const v1 = this.petCard(petIndex).getByTestId(BREED_TEST_ID[breedType]);
    const v2 = this.page
      .locator(`fieldset#step1-field-pets-${petIndex}-type label.step1-toggle-btn`)
      .filter({ hasText: BREED_LABEL_V2[breedType] });
    return v1.or(v2).first();
  }

  private excludedBreedConfirmCheckbox(petIndex: number): Locator {
    return this.page.locator(`input[name="pets[${petIndex}].confirmMix"]`);
  }

  private genderButton(gender: PetGender, petIndex: number): Locator {
    const v1 = this.petCard(petIndex).getByTestId(
      gender === 'male' ? 'pet_gender_male_btn' : 'pet_gender_female_btn',
    );
    const v2 = this.page
      .locator(`fieldset#step1-field-pets-${petIndex}-gender label.step1-toggle-btn`)
      .filter({ hasText: gender === 'male' ? /^Male$/i : /^Female$/i });
    return v1.or(v2).first();
  }

  private neuteredButton(neutered: boolean, petIndex: number): Locator {
    const v1 = this.petCard(petIndex).getByTestId(
      neutered ? 'pet_neutered_yes_btn' : 'pet_neutered_no_btn',
    );
    const v2 = this.page
      .locator(`fieldset#step1-field-pets-${petIndex}-neutered_spayed_status label.step1-toggle-btn`)
      .filter({ hasText: neutered ? /^Yes$/i : /^No$/i });
    return v1.or(v2).first();
  }

  private dobField(partIndex: 0 | 1 | 2, petIndex: number): Locator {
    return this.page.locator(`input[name="DOBMain${petIndex}-${partIndex}"]`);
  }

  private policyStartButton(policyStart: PolicyStart): Locator {
    const v1 = this.page.getByTestId(
      policyStart === 'today' ? 'policy_start_date_today_btn' : 'policy_start_date_tomorrow_btn',
    );
    const v2 = this.page
      .locator('fieldset#step1-field-start-date label.step1-toggle-btn')
      .filter({ hasText: policyStart === 'today' ? /^Today$/i : /^Tomorrow$/i });
    return v1.or(v2).first();
  }

  async verifyLoaded(): Promise<void> {
    await this.waitForLoadersToSettle({ appearTimeout: 1000 });
    await expect(this.pageHeading).toBeVisible();
    await this.verifyActiveStep('Your pet', /\/journey(?:\/step1)?(?:\?|$)/);
    await expect(this.petNameInput(0)).toBeVisible({ timeout: 45000 });
  }

  async fillPetDetails(pet: PetScenario, petIndex = 0): Promise<void> {
    const nameInput = this.petNameInput(petIndex);
    await expect(nameInput).toBeVisible();
    await nameInput.fill(pet.name);

    await this.speciesButton(pet.type, petIndex).click();

    const breedBtn = this.breedTypeButton(pet.breedType, petIndex);
    await expect(breedBtn).toBeVisible();
    await breedBtn.click();

    await this.selectBreedIfRequired(pet, petIndex);

    if (pet.didntPay) {
      const noPay = this.didntPayCheckbox(petIndex);
      if (!(await noPay.isChecked())) {
        await noPay.check();
      }
    } else if (pet.amount) {
      await this.amountPaidInput(petIndex).fill(pet.amount);
    }

    await this.genderButton(pet.gender, petIndex).click();
    await this.neuteredButton(pet.neutered, petIndex).click();

    const dob = pet.dob ?? this.getPastDate(pet.ageYears ?? 5);
    await this.dobField(0, petIndex).fill(dob.day);
    await this.dobField(1, petIndex).fill(dob.month);
    await this.dobField(2, petIndex).fill(dob.year);

    if (petIndex === 0) {
      if (pet.address) {
        await this.fillManualAddress(pet.address);
      } else if (pet.postcode) {
        await this.findAndSelectAddress(pet.postcode);
      }
      await this.policyStartButton(pet.policyStart).click();
    }

    await this.answerCoverMatchingQuestionsIfPresent(petIndex);
  }

  /**
   * HaloLynx v2 asks two cover-matching questions per pet to select Lifetime cover:
   * 1) `coverLongTerm` -> Yes
   * 2) `ongoingTreatmentCover` -> Yes
   */
  private async answerCoverMatchingQuestionsIfPresent(petIndex: number): Promise<void> {
    const longTermGroup = this.page.locator(`fieldset#step1-field-pets-${petIndex}-coverLongTerm`);
    if (!(await longTermGroup.isVisible().catch(() => false))) {
      return;
    }

    await longTermGroup.locator('label.step1-toggle-btn').filter({ hasText: /^Yes$/i }).click();

    const ongoingGroup = this.page.locator(
      `fieldset#step1-field-pets-${petIndex}-ongoingTreatmentCover`,
    );
    if (await ongoingGroup.waitFor({ state: 'visible', timeout: 5000 }).then(() => true).catch(() => false)) {
      await ongoingGroup.locator('label.step1-toggle-btn').filter({ hasText: /^Yes$/i }).click();
    }
  }

  async clickAddPet(expectedNewPetIndex: number): Promise<void> {
    await expect(this.addPetButton).toBeVisible();
    await expect(this.addPetButton).toBeEnabled();
    await this.addPetButton.click();
    await expect(this.petNameInput(expectedNewPetIndex)).toBeVisible();
  }

  private async selectBreedIfRequired(pet: PetScenario, petIndex: number): Promise<void> {
    const needsBreedDropdown = pet.type === 'dog' || pet.breedType !== 'moggie';
    if (!needsBreedDropdown) {
      return;
    }

    const v2BreedCombobox = this.page.locator(`input#pets-${petIndex}-breed[role="combobox"]`);
    if (await v2BreedCombobox.isVisible().catch(() => false)) {
      await v2BreedCombobox.click();
      if (pet.breed && pet.breed !== 'first') {
        await v2BreedCombobox.fill(pet.breed);
      }
      const listbox = this.page.locator(`#react-select-pets-${petIndex}-breed-listbox`);
      await expect(listbox).toBeVisible({ timeout: 15000 });
      const option =
        pet.breed && pet.breed !== 'first'
          ? listbox.getByRole('option', { name: new RegExp(pet.breed, 'i') }).first()
          : listbox.getByRole('option').first();
      await expect(option).toBeVisible({ timeout: 15000 });
      await option.click();
    } else {
      const breedFieldName = `pets[${petIndex}].breed`;
      const option = pet.breed && pet.breed !== 'first' ? new RegExp(pet.breed, 'i') : 0;
      await this.selectReactSelectOption(breedFieldName, option);
    }

    const confirmMix = this.excludedBreedConfirmCheckbox(petIndex);
    if (await confirmMix.isVisible().catch(() => false)) {
      if (!(await confirmMix.isChecked())) {
        await confirmMix.check();
      }
    }
  }

  async findAndSelectAddress(postcode: string, option: string | RegExp | number = 0): Promise<void> {
    // HaloLynx v2: React-Select async Eircode/address search combobox (`input#post_code`)
    if (await this.v2AddressCombobox.isVisible().catch(() => false)) {
      await this.dismissCookieConsentIfPresent();
      await this.v2AddressCombobox.scrollIntoViewIfNeeded();

      const listbox = this.page.locator('#react-select-post_code-listbox');
      const targetOption =
        typeof option === 'number'
          ? listbox.getByRole('option').nth(option)
          : listbox.getByRole('option').filter({ hasText: option }).first();

      for (let attempt = 0; attempt < 2; attempt++) {
        await this.v2AddressCombobox.click();
        await this.v2AddressCombobox.fill(postcode);

        const optionReady = await targetOption
          .waitFor({ state: 'visible', timeout: 10000 })
          .then(() => true)
          .catch(() => false);

        if (optionReady) {
          break;
        }
        // If an async overlay (e.g. OneTrust) blurred the combobox, clear and retry once
        await this.dismissCookieConsentIfPresent();
      }

      await expect(targetOption).toBeVisible({ timeout: 15000 });
      await targetOption.click();
      await expect(this.page.locator('#addressLine1')).toBeVisible({ timeout: 15000 });
      return;
    }

    // HaloLynx v1: Postcode text input + Find Address button + react-select dropdown
    const postcodeField = this.page.getByTestId('home_address_fld');
    await postcodeField.fill(postcode);

    await this.runWithApiAndLoader(
      async () => {
        await this.findAddressButton.click();
      },
      {
        urlPattern: /address|postcode|lookup|eircode/i,
        appearTimeout: 1000,
      },
    ).catch(async () => {
      await this.waitForLoadersToSettle({ appearTimeout: 1000 });
    });

    await this.selectReactSelectOption('selected_address', option);
  }

  async fillManualAddress(address: Address): Promise<void> {
    await this.manualAddressLink.click();
    await this.page.getByTestId('address_line1_fld').fill(address.line1);
    if (address.line2) {
      await this.page.getByTestId('address_line2_fld').fill(address.line2);
    }
    await this.page.getByTestId('city_fld').fill(address.town);
    if (address.county) {
      await this.page.getByTestId('county_fld').fill(address.county);
    }
    await this.page.getByTestId('manual_postcode_fld').fill(address.postcode);
  }

  async submitAndProceedToQuote(): Promise<void> {
    await expect(this.getQuoteButton).toBeEnabled();

    const quoteResponsePromise = this.page
      .waitForResponse(
        (res) =>
          /getnewquote/i.test(res.url()) &&
          res.request().method() === 'POST' &&
          res.status() >= 200 &&
          res.status() < 400,
        { timeout: 90000 },
      )
      .catch(() => null);

    await this.getQuoteButton.click();

    await Promise.race([
      quoteResponsePromise,
      this.page.waitForURL(/\/journey\/step2/i, { timeout: 90000 }),
    ]);

    await this.waitForLoadersToSettle({ appearTimeout: 1500, timeout: 90000 });
    await this.verifyActiveStep(/Quote|Cover/i, /\/journey\/step2/);
  }
}
