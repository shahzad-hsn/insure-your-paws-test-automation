import { expect, type Locator, type Page } from '@playwright/test';
import { TIMEOUTS } from '@config/timeouts';
import type {
  Address,
  BreedType,
  PetGender,
  PetScenario,
  PetType,
  PolicyStart,
} from '@typings/testData';
import { getPastDate } from '@utils/dates';
import { literalRegex } from '@utils/stringUtils';
import type { IPetDetailsPage } from '../contracts';
import { QuoteJourneyBasePage } from '../QuoteJourneyBasePage';
import { PET_DIRECT_BASE_SELECTORS } from './PetDirectHomePage';

const PET_DIRECT_PET_DETAILS_LOCATORS = {
  petCard: '.step1-pet-card',
  addPetButton: 'button.step1-add-pet-btn',
  getQuoteButton: 'button.step1-submit-btn',
  didntPayCheckbox: '[data-id="no_pay_btn"]',
  postcodeInput: 'input#post_code[role="combobox"]',
  manualAddressLink: '[data-id="manual_address_lnk"]',
  addressLine1: '#addressLine1',
  addressLine2: '#addressLine2',
  city: '#city',
  county: '#country',
  manualPostcode: 'input[name="post_code"]',
  addressSearchListbox: '#react-select-post_code-listbox',
  startDateToggle: 'fieldset#step1-field-start-date label.step1-toggle-btn',

  // Dynamic selector templates
  petNameInput: (petIndex: number) => `input[name="pets[${petIndex}].pet_name"]`,
  amountPaidInput: (petIndex: number) => `input[name="pets[${petIndex}].amount_paid"]`,
  dobField: (petIndex: number, partIndex: 0 | 1 | 2) =>
    `input[name="DOBMain${petIndex}-${partIndex}"]`,
  breedCombobox: (petIndex: number) => `input#pets-${petIndex}-breed[role="combobox"]`,
  breedListbox: (petIndex: number) => `#react-select-pets-${petIndex}-breed-listbox`,
  excludedBreedConfirm: (petIndex: number) => `input[name="pets[${petIndex}].confirmMix"]`,
  fieldsetToggle: (petIndex: number, field: string) =>
    `fieldset#step1-field-pets-${petIndex}-${field} label.step1-toggle-btn`,
} as const;

const BREED_LABEL: Record<BreedType, RegExp> = {
  pedigree: /^Pedigree$/i,
  cross: /^Cross$/i,
  moggie: /^(Moggie|Mixed)$/i,
};

/** Pet Direct Ireland (v2) Step 1 — Pet Details (async Eircode combobox & cover-matching questions). */
export class PetDirectPetDetailsPage extends QuoteJourneyBasePage implements IPetDetailsPage {
  private readonly pageHeading: Locator;
  private readonly getQuoteButton: Locator;
  private readonly addPetButton: Locator;
  private readonly postcodeInput: Locator;
  private readonly manualAddressLink: Locator;
  private readonly addressLine1Input: Locator;
  private readonly addressLine2Input: Locator;
  private readonly cityInput: Locator;
  private readonly countyInput: Locator;
  private readonly manualPostcodeInput: Locator;
  private readonly addressSearchListbox: Locator;

  constructor(page: Page) {
    super(page, PET_DIRECT_BASE_SELECTORS);
    this.pageHeading = this.heading('Tell us about your pet');
    this.getQuoteButton = page.locator(PET_DIRECT_PET_DETAILS_LOCATORS.getQuoteButton);
    this.addPetButton = page.locator(PET_DIRECT_PET_DETAILS_LOCATORS.addPetButton);
    this.postcodeInput = page.locator(PET_DIRECT_PET_DETAILS_LOCATORS.postcodeInput);
    this.manualAddressLink = page.locator(PET_DIRECT_PET_DETAILS_LOCATORS.manualAddressLink);
    this.addressLine1Input = page.locator(PET_DIRECT_PET_DETAILS_LOCATORS.addressLine1);
    this.addressLine2Input = page.locator(PET_DIRECT_PET_DETAILS_LOCATORS.addressLine2);
    this.cityInput = page.locator(PET_DIRECT_PET_DETAILS_LOCATORS.city);
    this.countyInput = page.locator(PET_DIRECT_PET_DETAILS_LOCATORS.county);
    this.manualPostcodeInput = page.locator(PET_DIRECT_PET_DETAILS_LOCATORS.manualPostcode);
    this.addressSearchListbox = page.locator(PET_DIRECT_PET_DETAILS_LOCATORS.addressSearchListbox);
  }

  private petNameInput(petIndex: number): Locator {
    return this.page.locator(PET_DIRECT_PET_DETAILS_LOCATORS.petNameInput(petIndex));
  }

  private petCard(petIndex: number): Locator {
    return this.page
      .locator(PET_DIRECT_PET_DETAILS_LOCATORS.petCard)
      .filter({ has: this.petNameInput(petIndex) });
  }

  private amountPaidInput(petIndex: number): Locator {
    return this.page.locator(PET_DIRECT_PET_DETAILS_LOCATORS.amountPaidInput(petIndex));
  }

  private didntPayCheckbox(petIndex: number): Locator {
    return this.petCard(petIndex).locator(PET_DIRECT_PET_DETAILS_LOCATORS.didntPayCheckbox);
  }

  private toggleOption(petIndex: number, field: string, labelPattern: RegExp): Locator {
    return this.page
      .locator(PET_DIRECT_PET_DETAILS_LOCATORS.fieldsetToggle(petIndex, field))
      .filter({ hasText: labelPattern });
  }

  private speciesButton(type: PetType, petIndex: number): Locator {
    return this.toggleOption(petIndex, 'pet', type === 'cat' ? /^Cat$/i : /^Dog$/i);
  }

  private breedTypeButton(breedType: BreedType, petIndex: number): Locator {
    return this.toggleOption(petIndex, 'type', BREED_LABEL[breedType]);
  }

  private genderButton(gender: PetGender, petIndex: number): Locator {
    return this.toggleOption(petIndex, 'gender', gender === 'male' ? /^Male$/i : /^Female$/i);
  }

  private neuteredButton(neutered: boolean, petIndex: number): Locator {
    return this.toggleOption(petIndex, 'neutered_spayed_status', neutered ? /^Yes$/i : /^No$/i);
  }

  private dobField(partIndex: 0 | 1 | 2, petIndex: number): Locator {
    return this.page.locator(PET_DIRECT_PET_DETAILS_LOCATORS.dobField(petIndex, partIndex));
  }

  private policyStartButton(policyStart: PolicyStart): Locator {
    return this.page
      .locator(PET_DIRECT_PET_DETAILS_LOCATORS.startDateToggle)
      .filter({ hasText: policyStart === 'today' ? /^Today$/i : /^Tomorrow$/i });
  }

  async verifyLoaded(): Promise<void> {
    await this.waitForLoadersToSettle({ appearTimeout: TIMEOUTS.loaderAppearShort });
    await expect(this.pageHeading).toBeVisible();
    await this.verifyActiveStep('Your pet', /\/journey(?:\/step1)?(?:\?|$)/);
    await expect(this.petNameInput(0)).toBeVisible({ timeout: TIMEOUTS.dropinAppear });
  }

  /** Populates one Pet Direct IE pet card, shared Eircode + start date (Pet 1), and cover-matching answers. */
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

    const dob = pet.dob ?? getPastDate(pet.ageYears ?? 5);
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

    await this.answerCoverMatchingQuestions(petIndex);
  }

  async clickAddPet(expectedNewPetIndex: number): Promise<void> {
    await expect(this.addPetButton).toBeVisible();
    await expect(this.addPetButton).toBeEnabled();
    await this.addPetButton.click();
    await expect(this.petNameInput(expectedNewPetIndex)).toBeVisible();
  }

  /** Answers Ireland v2 cover-matching questions ("cover long-term" + "ongoing treatment"). */
  private async answerCoverMatchingQuestions(petIndex: number): Promise<void> {
    const longTermYes = this.toggleOption(petIndex, 'coverLongTerm', /^Yes$/i);
    await expect(longTermYes).toBeVisible({ timeout: TIMEOUTS.ui });
    await longTermYes.click();

    const ongoingYes = this.toggleOption(petIndex, 'ongoingTreatmentCover', /^Yes$/i);
    await expect(ongoingYes).toBeVisible({ timeout: TIMEOUTS.shortUi });
    await ongoingYes.click();
  }

  private async selectBreedIfRequired(pet: PetScenario, petIndex: number): Promise<void> {
    const needsBreedDropdown = pet.type === 'dog' || pet.breedType !== 'moggie';
    if (!needsBreedDropdown) {
      return;
    }

    const combobox = this.page.locator(PET_DIRECT_PET_DETAILS_LOCATORS.breedCombobox(petIndex));
    await expect(combobox).toBeVisible();
    await combobox.click();
    if (pet.breed && pet.breed !== 'first') {
      await combobox.fill(pet.breed);
    }

    const listbox = this.page.locator(PET_DIRECT_PET_DETAILS_LOCATORS.breedListbox(petIndex));
    await expect(listbox).toBeVisible({ timeout: TIMEOUTS.ui });
    const option =
      pet.breed && pet.breed !== 'first'
        ? listbox.getByRole('option', { name: literalRegex(pet.breed) }).first()
        : listbox.getByRole('option').first();
    await expect(option).toBeVisible({ timeout: TIMEOUTS.ui });
    await option.click();

    const confirmMix = this.page.locator(
      PET_DIRECT_PET_DETAILS_LOCATORS.excludedBreedConfirm(petIndex),
    );
    if (await confirmMix.isVisible().catch(() => false)) {
      if (!(await confirmMix.isChecked())) {
        await confirmMix.check();
      }
    }
  }

  /** Searches Ireland Eircode via the async `#post_code` combobox and selects the target address. */
  async findAndSelectAddress(
    postcode: string,
    option: string | RegExp | number = 0,
  ): Promise<void> {
    await this.postcodeInput.scrollIntoViewIfNeeded();

    const targetOption =
      typeof option === 'number'
        ? this.addressSearchListbox.getByRole('option').nth(option)
        : this.addressSearchListbox.getByRole('option').filter({ hasText: option }).first();

    for (let attempt = 0; attempt < 2; attempt++) {
      await this.postcodeInput.click();
      await this.postcodeInput.fill(postcode);

      const ready = await targetOption
        .waitFor({ state: 'visible', timeout: TIMEOUTS.ui })
        .then(() => true)
        .catch(() => false);
      if (ready) break;
      await this.dismissCookieConsentIfPresent();
    }

    await expect(targetOption).toBeVisible({ timeout: TIMEOUTS.ui });
    await targetOption.click();
    await expect(this.addressLine1Input).toBeVisible({ timeout: TIMEOUTS.ui });
  }

  async fillManualAddress(address: Address): Promise<void> {
    await this.manualAddressLink.click();
    await this.addressLine1Input.fill(address.line1);
    if (address.line2) {
      await this.addressLine2Input.fill(address.line2);
    }
    await this.cityInput.fill(address.town);
    if (address.county) {
      await this.countyInput.fill(address.county);
    }
    await this.manualPostcodeInput.fill(address.postcode);
  }

  /** Submits Step 1 and waits for Pet Direct IE Step 2 (`/journey/step2`) to activate. */
  async submitAndProceedToQuote(): Promise<void> {
    await expect(this.getQuoteButton).toBeEnabled();
    await this.getQuoteButton.click();
    await expect(this.page).toHaveURL(/\/journey\/step2/i, { timeout: TIMEOUTS.api });
    await this.waitForLoadersToSettle({
      appearTimeout: TIMEOUTS.loaderAppearMedium,
      timeout: TIMEOUTS.loader,
    });
    await this.verifyActiveStep(/Quote|Cover/i, /\/journey\/step2/);
  }
}
