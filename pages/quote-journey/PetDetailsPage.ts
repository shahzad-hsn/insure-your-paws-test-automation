import { expect, type Locator, type Page, type Response } from '@playwright/test';
import type { BrandKey } from '../../config/brands';
import { TIMEOUTS } from '../../config/timeouts';
import type {
  Address,
  BreedType,
  PetGender,
  PetScenario,
  PetType,
  PolicyStart,
} from '../../types/testData';
import { literalRegex } from '../../utils/stringUtils';
import { QuoteJourneyBasePage } from './QuoteJourneyBasePage';

/**
 * Single-source locator registry for Step 1 (Pet Details).
 * - Plain strings are shared identically by UK (`iyp`) and Ireland (`pet-direct`).
 * - `{ iyp, 'pet-direct' }` objects document every brand-specific selector difference.
 * - Template functions encapsulate all dynamic per-pet selectors.
 */
const PET_DETAILS_LOCATORS = {
  // Static locators
  petCard: {
    iyp: '.custom-card',
    'pet-direct': '.step1-pet-card',
  },
  addPetButton: {
    iyp: '[data-id="pet_add_btn"]',
    'pet-direct': 'button.step1-add-pet-btn',
  },
  getQuoteButton: {
    iyp: '[data-id="get_quote2_btn"]',
    'pet-direct': 'button.step1-submit-btn',
  },
  didntPayCheckbox: '[data-id="no_pay_btn"]',
  postcodeInput: {
    iyp: '[data-id="home_address_fld"]',
    'pet-direct': 'input#post_code[role="combobox"]',
  },
  findAddressButton: '[data-id="find_address_btn"]',
  manualAddressLink: '[data-id="manual_address_lnk"]',
  addressLine1: {
    iyp: '[data-id="address_line1_fld"]',
    'pet-direct': '#addressLine1',
  },
  addressLine2: {
    iyp: '[data-id="address_line2_fld"]',
    'pet-direct': '#addressLine2',
  },
  city: {
    iyp: '[data-id="city_fld"]',
    'pet-direct': '#city',
  },
  county: {
    iyp: '[data-id="county_fld"]',
    'pet-direct': '#country',
  },
  manualPostcode: {
    iyp: '[data-id="manual_postcode_fld"]',
    'pet-direct': 'input[name="post_code"]',
  },
  addressSearchListbox: {
    iyp: '[role="listbox"]',
    'pet-direct': '#react-select-post_code-listbox',
  },
  v2StartDateToggle: 'fieldset#step1-field-start-date label.step1-toggle-btn',

  // Dynamic selector templates
  byDataId: (id: string) => `[data-id="${id}"]`,
  petNameInput: (petIndex: number) => `input[name="pets[${petIndex}].pet_name"]`,
  amountPaidInput: (petIndex: number) => `input[name="pets[${petIndex}].amount_paid"]`,
  dobField: (petIndex: number, partIndex: 0 | 1 | 2) =>
    `input[name="DOBMain${petIndex}-${partIndex}"]`,
  breedComboboxV2: (petIndex: number) => `input#pets-${petIndex}-breed[role="combobox"]`,
  breedListboxV2: (petIndex: number) => `#react-select-pets-${petIndex}-breed-listbox`,
  excludedBreedConfirm: (petIndex: number) => `input[name="pets[${petIndex}].confirmMix"]`,
  v2PetFieldsetToggle: (petIndex: number, field: string) =>
    `fieldset#step1-field-pets-${petIndex}-${field} label.step1-toggle-btn`,
} as const;

const IYP_BREED_DATA_ID: Record<BreedType, string> = {
  pedigree: 'type_of_animal_pedidree_btn',
  cross: 'type_of_animal_cross_btn',
  moggie: 'type_of_animal_mixed_btn',
};

const PET_DIRECT_BREED_LABEL: Record<BreedType, RegExp> = {
  pedigree: /^Pedigree$/i,
  cross: /^Cross$/i,
  moggie: /^(Moggie|Mixed)$/i,
};

/**
 * Quote Journey Step 1 — Pet Details.
 * Resolves UK vs Ireland selectors via `PET_DETAILS_LOCATORS` and handles
 * Ireland v2 flow differences (async Eircode combobox & cover-matching questions).
 */
export class PetDetailsPage extends QuoteJourneyBasePage {
  private readonly pageHeading: Locator;
  private readonly getQuoteButton: Locator;
  private readonly addPetButton: Locator;
  private readonly postcodeInput: Locator;
  private readonly findAddressButton: Locator;
  private readonly manualAddressLink: Locator;
  private readonly addressLine1Input: Locator;
  private readonly addressLine2Input: Locator;
  private readonly cityInput: Locator;
  private readonly countyInput: Locator;
  private readonly manualPostcodeInput: Locator;
  private readonly addressSearchListbox: Locator;

  constructor(page: Page, brandKey: BrandKey = 'iyp-direct') {
    super(page, brandKey);
    this.pageHeading = this.heading('Tell us about your pet');
    this.getQuoteButton = this.byBrand(PET_DETAILS_LOCATORS.getQuoteButton);
    this.addPetButton = this.byBrand(PET_DETAILS_LOCATORS.addPetButton);
    this.postcodeInput = this.byBrand(PET_DETAILS_LOCATORS.postcodeInput);
    this.findAddressButton = this.byBrand(PET_DETAILS_LOCATORS.findAddressButton);
    this.manualAddressLink = this.byBrand(PET_DETAILS_LOCATORS.manualAddressLink);
    this.addressLine1Input = this.byBrand(PET_DETAILS_LOCATORS.addressLine1);
    this.addressLine2Input = this.byBrand(PET_DETAILS_LOCATORS.addressLine2);
    this.cityInput = this.byBrand(PET_DETAILS_LOCATORS.city);
    this.countyInput = this.byBrand(PET_DETAILS_LOCATORS.county);
    this.manualPostcodeInput = this.byBrand(PET_DETAILS_LOCATORS.manualPostcode);
    this.addressSearchListbox = this.byBrand(PET_DETAILS_LOCATORS.addressSearchListbox);
  }

  // ---------------------------------------------------------------------------
  // Dynamic Per-Pet Locator Factories
  // ---------------------------------------------------------------------------

  private petNameInput(petIndex: number): Locator {
    return this.page.locator(PET_DETAILS_LOCATORS.petNameInput(petIndex));
  }

  private petCard(petIndex: number): Locator {
    return this.byBrand(PET_DETAILS_LOCATORS.petCard).filter({ has: this.petNameInput(petIndex) });
  }

  private amountPaidInput(petIndex: number): Locator {
    return this.page.locator(PET_DETAILS_LOCATORS.amountPaidInput(petIndex));
  }

  private didntPayCheckbox(petIndex: number): Locator {
    return this.petCard(petIndex).locator(this.selector(PET_DETAILS_LOCATORS.didntPayCheckbox));
  }

  /**
   * Resolves a labelled toggle option inside an Ireland v2 per-pet `<fieldset>`
   * (`pet`, `type`, `gender`, `neutered_spayed_status`, `coverLongTerm`, `ongoingTreatmentCover`).
   */
  private v2ToggleOption(petIndex: number, field: string, labelPattern: RegExp): Locator {
    return this.page
      .locator(PET_DETAILS_LOCATORS.v2PetFieldsetToggle(petIndex, field))
      .filter({ hasText: labelPattern });
  }

  private speciesButton(type: PetType, petIndex: number): Locator {
    if (this.isPetDirect) {
      return this.v2ToggleOption(petIndex, 'pet', type === 'cat' ? /^Cat$/i : /^Dog$/i);
    }
    return this.petCard(petIndex).locator(
      PET_DETAILS_LOCATORS.byDataId(type === 'cat' ? 'cat_btn' : 'dog_btn'),
    );
  }

  private breedTypeButton(breedType: BreedType, petIndex: number): Locator {
    if (this.isPetDirect) {
      return this.v2ToggleOption(petIndex, 'type', PET_DIRECT_BREED_LABEL[breedType]);
    }
    return this.petCard(petIndex).locator(
      PET_DETAILS_LOCATORS.byDataId(IYP_BREED_DATA_ID[breedType]),
    );
  }

  private breedComboboxV2(petIndex: number): Locator {
    return this.page.locator(PET_DETAILS_LOCATORS.breedComboboxV2(petIndex));
  }

  private breedListboxV2(petIndex: number): Locator {
    return this.page.locator(PET_DETAILS_LOCATORS.breedListboxV2(petIndex));
  }

  private excludedBreedConfirmCheckbox(petIndex: number): Locator {
    return this.page.locator(PET_DETAILS_LOCATORS.excludedBreedConfirm(petIndex));
  }

  private genderButton(gender: PetGender, petIndex: number): Locator {
    if (this.isPetDirect) {
      return this.v2ToggleOption(petIndex, 'gender', gender === 'male' ? /^Male$/i : /^Female$/i);
    }
    return this.petCard(petIndex).locator(
      PET_DETAILS_LOCATORS.byDataId(
        gender === 'male' ? 'pet_gender_male_btn' : 'pet_gender_female_btn',
      ),
    );
  }

  private neuteredButton(neutered: boolean, petIndex: number): Locator {
    if (this.isPetDirect) {
      return this.v2ToggleOption(petIndex, 'neutered_spayed_status', neutered ? /^Yes$/i : /^No$/i);
    }
    return this.petCard(petIndex).locator(
      PET_DETAILS_LOCATORS.byDataId(neutered ? 'pet_neutered_yes_btn' : 'pet_neutered_no_btn'),
    );
  }

  private dobField(partIndex: 0 | 1 | 2, petIndex: number): Locator {
    return this.page.locator(PET_DETAILS_LOCATORS.dobField(petIndex, partIndex));
  }

  private policyStartButton(policyStart: PolicyStart): Locator {
    if (this.isPetDirect) {
      return this.page
        .locator(PET_DETAILS_LOCATORS.v2StartDateToggle)
        .filter({ hasText: policyStart === 'today' ? /^Today$/i : /^Tomorrow$/i });
    }
    return this.page.locator(
      PET_DETAILS_LOCATORS.byDataId(
        policyStart === 'today' ? 'policy_start_date_today_btn' : 'policy_start_date_tomorrow_btn',
      ),
    );
  }

  // ---------------------------------------------------------------------------
  // Page Actions
  // ---------------------------------------------------------------------------

  /** Verifies Step 1 is rendered, active in the stepper, and ready for Pet 1 input. */
  async verifyLoaded(): Promise<void> {
    await this.waitForLoadersToSettle({ appearTimeout: TIMEOUTS.loaderAppearShort });
    await expect(this.pageHeading).toBeVisible();
    await this.verifyActiveStep('Your pet', /\/journey(?:\/step1)?(?:\?|$)/);
    await expect(this.petNameInput(0)).toBeVisible({ timeout: TIMEOUTS.dropinAppear });
  }

  /**
   * Populates a single pet card (`petIndex` 0 for Pet 1, 1 for Pet 2, etc.).
   * For Pet 1 only, also fills the shared policyholder address and policy start date.
   * On Ireland v2 (`pet-direct`), additionally answers the cover-matching questions.
   */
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

    if (this.isPetDirect) {
      await this.answerCoverMatchingQuestions(petIndex);
    }
  }

  /** Appends a new pet card on multi-pet journeys and waits for its name input to render. */
  async clickAddPet(expectedNewPetIndex: number): Promise<void> {
    await expect(this.addPetButton).toBeVisible();
    await expect(this.addPetButton).toBeEnabled();
    await this.addPetButton.click();
    await expect(this.petNameInput(expectedNewPetIndex)).toBeVisible();
  }

  /**
   * Answers the Ireland v2 cover-matching questions ("cover long-term conditions" and
   * conditional "ongoing treatment cover") when rendered on the pet card.
   */
  private async answerCoverMatchingQuestions(petIndex: number): Promise<void> {
    const longTermYes = this.v2ToggleOption(petIndex, 'coverLongTerm', /^Yes$/i);
    if (!(await longTermYes.isVisible().catch(() => false))) {
      return;
    }
    await longTermYes.click();

    const ongoingYes = this.v2ToggleOption(petIndex, 'ongoingTreatmentCover', /^Yes$/i);
    if (
      await ongoingYes
        .waitFor({ state: 'visible', timeout: TIMEOUTS.shortUi })
        .then(() => true)
        .catch(() => false)
    ) {
      await ongoingYes.click();
    }
  }

  /**
   * Selects a specific breed whenever required (all dogs, plus pedigree/cross cats).
   * Handles both Ireland v2 searchable combobox and UK v1 React-Select dropdowns,
   * and checks the excluded-breed confirmation checkbox if prompted.
   */
  private async selectBreedIfRequired(pet: PetScenario, petIndex: number): Promise<void> {
    const needsBreedDropdown = pet.type === 'dog' || pet.breedType !== 'moggie';
    if (!needsBreedDropdown) {
      return;
    }

    if (this.isPetDirect) {
      const combobox = this.breedComboboxV2(petIndex);
      await expect(combobox).toBeVisible();
      await combobox.click();
      if (pet.breed && pet.breed !== 'first') {
        await combobox.fill(pet.breed);
      }
      const listbox = this.breedListboxV2(petIndex);
      await expect(listbox).toBeVisible({ timeout: TIMEOUTS.ui });
      const option =
        pet.breed && pet.breed !== 'first'
          ? listbox.getByRole('option', { name: literalRegex(pet.breed) }).first()
          : listbox.getByRole('option').first();
      await expect(option).toBeVisible({ timeout: TIMEOUTS.ui });
      await option.click();
    } else {
      const option = pet.breed && pet.breed !== 'first' ? literalRegex(pet.breed) : 0;
      await this.selectReactSelectOption(`pets[${petIndex}].breed`, option);
    }

    const confirmMix = this.excludedBreedConfirmCheckbox(petIndex);
    if (await confirmMix.isVisible().catch(() => false)) {
      if (!(await confirmMix.isChecked())) {
        await confirmMix.check();
      }
    }
  }

  /**
   * Performs postcode / Eircode address lookup and selects the requested address result.
   * - On Ireland v2 (`pet-direct`), types into the async React-Select combobox with one retry.
   * - On UK v1 (`iyp`), clicks "Find Address", waits for the lookup API (propagating any
   *   HTTP 4xx/5xx error immediately), and selects from `selected_address`.
   */
  async findAndSelectAddress(
    postcode: string,
    option: string | RegExp | number = 0,
  ): Promise<void> {
    if (this.isPetDirect) {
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
      return;
    }

    await this.postcodeInput.fill(postcode);
    try {
      await this.runWithApiAndLoader(
        async () => {
          await this.findAddressButton.click();
        },
        {
          urlPattern: /address|postcode|lookup|eircode/i,
          appearTimeout: TIMEOUTS.loaderAppearShort,
        },
      );
    } catch (error) {
      // Only tolerate missing/cached lookup responses; surface real HTTP 4xx/5xx failures immediately
      if (error instanceof Error && /API request failed:/i.test(error.message)) {
        throw error;
      }
      await this.waitForLoadersToSettle({ appearTimeout: TIMEOUTS.loaderAppearShort });
    }

    await this.selectReactSelectOption('selected_address', option);
  }

  /** Enters a full address manually via the "Enter address manually" link. */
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

  /**
   * Submits Step 1 and advances to Step 2 (`/journey/step2`).
   * Monitors `POST /getnewquote` during navigation so a backend HTTP 4xx/5xx fails
   * immediately with status details rather than waiting out the full 90s API ceiling.
   */
  async submitAndProceedToQuote(): Promise<void> {
    await expect(this.getQuoteButton).toBeEnabled();

    let apiFailure: string | undefined;
    let resolveApiFailure: (() => void) | undefined;

    const apiFailurePromise = new Promise<'api-error'>((resolve) => {
      resolveApiFailure = () => resolve('api-error');
    });

    const onResponse = (res: Response) => {
      if (
        /getnewquote/i.test(res.url()) &&
        res.request().method() === 'POST' &&
        res.status() >= 400
      ) {
        apiFailure = `Quote calculation failed: POST ${res.url()} -> HTTP ${res.status()}`;
        resolveApiFailure?.();
      }
    };

    this.page.on('response', onResponse);
    try {
      await this.getQuoteButton.click();

      const outcome = await Promise.race([
        this.page.waitForURL(/\/journey\/step2/i, { timeout: TIMEOUTS.api }).then(() => 'step2'),
        apiFailurePromise,
      ]);

      if (outcome === 'api-error') {
        throw new Error(apiFailure ?? 'Quote calculation API returned an error response.');
      }
    } finally {
      this.page.off('response', onResponse);
    }

    await this.waitForLoadersToSettle({
      appearTimeout: TIMEOUTS.loaderAppearMedium,
      timeout: TIMEOUTS.loader,
    });
    await this.verifyActiveStep(/Quote|Cover/i, /\/journey\/step2/);
  }
}
