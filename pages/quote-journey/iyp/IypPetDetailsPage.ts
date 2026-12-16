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
import { IYP_BASE_SELECTORS } from './IypHomePage';

const IYP_PET_DETAILS_LOCATORS = {
  petCard: '.custom-card',
  addPetButton: '[data-id="pet_add_btn"]',
  getQuoteButton: '[data-id="get_quote2_btn"]',
  didntPayCheckbox: '[data-id="no_pay_btn"]',
  postcodeInput: '[data-id="home_address_fld"]',
  findAddressButton: '[data-id="find_address_btn"]',
  manualAddressLink: '[data-id="manual_address_lnk"]',
  addressLine1: '[data-id="address_line1_fld"]',
  addressLine2: '[data-id="address_line2_fld"]',
  city: '[data-id="city_fld"]',
  county: '[data-id="county_fld"]',
  manualPostcode: '[data-id="manual_postcode_fld"]',

  // Dynamic selector templates
  byDataId: (id: string) => `[data-id="${id}"]`,
  petNameInput: (petIndex: number) => `input[name="pets[${petIndex}].pet_name"]`,
  amountPaidInput: (petIndex: number) => `input[name="pets[${petIndex}].amount_paid"]`,
  dobField: (petIndex: number, partIndex: 0 | 1 | 2) =>
    `input[name="DOBMain${petIndex}-${partIndex}"]`,
  excludedBreedConfirm: (petIndex: number) => `input[name="pets[${petIndex}].confirmMix"]`,
} as const;

const IYP_BREED_DATA_ID: Record<BreedType, string> = {
  pedigree: 'type_of_animal_pedidree_btn',
  cross: 'type_of_animal_cross_btn',
  moggie: 'type_of_animal_mixed_btn',
};

/** Insure Your Paws UK (v1) Step 1 — Pet Details. */
export class IypPetDetailsPage extends QuoteJourneyBasePage implements IPetDetailsPage {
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

  constructor(page: Page) {
    super(page, IYP_BASE_SELECTORS);
    this.pageHeading = this.heading('Tell us about your pet');
    this.getQuoteButton = page.locator(IYP_PET_DETAILS_LOCATORS.getQuoteButton);
    this.addPetButton = page.locator(IYP_PET_DETAILS_LOCATORS.addPetButton);
    this.postcodeInput = page.locator(IYP_PET_DETAILS_LOCATORS.postcodeInput);
    this.findAddressButton = page.locator(IYP_PET_DETAILS_LOCATORS.findAddressButton);
    this.manualAddressLink = page.locator(IYP_PET_DETAILS_LOCATORS.manualAddressLink);
    this.addressLine1Input = page.locator(IYP_PET_DETAILS_LOCATORS.addressLine1);
    this.addressLine2Input = page.locator(IYP_PET_DETAILS_LOCATORS.addressLine2);
    this.cityInput = page.locator(IYP_PET_DETAILS_LOCATORS.city);
    this.countyInput = page.locator(IYP_PET_DETAILS_LOCATORS.county);
    this.manualPostcodeInput = page.locator(IYP_PET_DETAILS_LOCATORS.manualPostcode);
  }

  private petNameInput(petIndex: number): Locator {
    return this.page.locator(IYP_PET_DETAILS_LOCATORS.petNameInput(petIndex));
  }

  private petCard(petIndex: number): Locator {
    return this.page
      .locator(IYP_PET_DETAILS_LOCATORS.petCard)
      .filter({ has: this.petNameInput(petIndex) });
  }

  private amountPaidInput(petIndex: number): Locator {
    return this.page.locator(IYP_PET_DETAILS_LOCATORS.amountPaidInput(petIndex));
  }

  private didntPayCheckbox(petIndex: number): Locator {
    return this.petCard(petIndex).locator(IYP_PET_DETAILS_LOCATORS.didntPayCheckbox);
  }

  private speciesButton(type: PetType, petIndex: number): Locator {
    return this.petCard(petIndex).locator(
      IYP_PET_DETAILS_LOCATORS.byDataId(type === 'cat' ? 'cat_btn' : 'dog_btn'),
    );
  }

  private breedTypeButton(breedType: BreedType, petIndex: number): Locator {
    return this.petCard(petIndex).locator(
      IYP_PET_DETAILS_LOCATORS.byDataId(IYP_BREED_DATA_ID[breedType]),
    );
  }

  private excludedBreedConfirmCheckbox(petIndex: number): Locator {
    return this.page.locator(IYP_PET_DETAILS_LOCATORS.excludedBreedConfirm(petIndex));
  }

  private genderButton(gender: PetGender, petIndex: number): Locator {
    return this.petCard(petIndex).locator(
      IYP_PET_DETAILS_LOCATORS.byDataId(
        gender === 'male' ? 'pet_gender_male_btn' : 'pet_gender_female_btn',
      ),
    );
  }

  private neuteredButton(neutered: boolean, petIndex: number): Locator {
    return this.petCard(petIndex).locator(
      IYP_PET_DETAILS_LOCATORS.byDataId(neutered ? 'pet_neutered_yes_btn' : 'pet_neutered_no_btn'),
    );
  }

  private dobField(partIndex: 0 | 1 | 2, petIndex: number): Locator {
    return this.page.locator(IYP_PET_DETAILS_LOCATORS.dobField(petIndex, partIndex));
  }

  private policyStartButton(policyStart: PolicyStart): Locator {
    return this.page.locator(
      IYP_PET_DETAILS_LOCATORS.byDataId(
        policyStart === 'today' ? 'policy_start_date_today_btn' : 'policy_start_date_tomorrow_btn',
      ),
    );
  }

  async verifyLoaded(): Promise<void> {
    await this.waitForLoadersToSettle({ appearTimeout: TIMEOUTS.loaderAppearShort });
    await expect(this.pageHeading).toBeVisible();
    await this.verifyActiveStep('Your pet', /\/journey(?:\/step1)?(?:\?|$)/);
    await expect(this.petNameInput(0)).toBeVisible({ timeout: TIMEOUTS.dropinAppear });
  }

  /** Populates one IYP UK pet card, plus shared postcode & policy start date for Pet 1. */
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
  }

  async clickAddPet(expectedNewPetIndex: number): Promise<void> {
    await expect(this.addPetButton).toBeVisible();
    await expect(this.addPetButton).toBeEnabled();
    await this.addPetButton.click();
    await expect(this.petNameInput(expectedNewPetIndex)).toBeVisible();
  }

  /** Returns the current name input value for the pet card at `petIndex`. */
  async getPetName(petIndex = 0): Promise<string> {
    return (await this.petNameInput(petIndex).inputValue()).trim();
  }

  /** Checks the excluded-breed confirmation checkbox if shown for the pet at `petIndex`. */
  async ensureExcludedBreedConfirmed(petIndex = 0): Promise<void> {
    const confirmMix = this.excludedBreedConfirmCheckbox(petIndex);
    if (await confirmMix.isVisible().catch(() => false)) {
      if (!(await confirmMix.isChecked())) {
        await confirmMix.check();
      }
    }
  }

  private async selectBreedIfRequired(pet: PetScenario, petIndex: number): Promise<void> {
    const needsBreedDropdown = pet.type === 'dog' || pet.breedType !== 'moggie';
    if (!needsBreedDropdown) {
      return;
    }

    const option = pet.breed && pet.breed !== 'first' ? literalRegex(pet.breed) : 0;
    await this.selectReactSelectOption(`pets[${petIndex}].breed`, option);
    await this.ensureExcludedBreedConfirmed(petIndex);
  }

  /** Performs UK postcode lookup via "Find Address" and picks from `selected_address`. */
  async findAndSelectAddress(
    postcode: string,
    option: string | RegExp | number = 0,
  ): Promise<void> {
    await this.postcodeInput.fill(postcode);
    try {
      await this.runWithApiAndLoader(
        async () => {
          await this.findAddressButton.click();
        },
        {
          urlPattern: /address|postcode|lookup/i,
          appearTimeout: TIMEOUTS.loaderAppearShort,
        },
      );
    } catch (error) {
      if (error instanceof Error && /API request failed:/i.test(error.message)) {
        throw error;
      }
      await this.waitForLoadersToSettle({ appearTimeout: TIMEOUTS.loaderAppearShort });
    }

    await this.selectReactSelectOption('selected_address', option);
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

  /**
   * Submits Step 1, asserting `POST /getnewquote` succeeds and Step 2 activates.
   * Retries once if IYP staging transiently fails `getnewquote` (502/CORS or "experiencing
   * a technical issue" banner). Safe because no policy or payment is created on Step 1.
   */
  async submitAndProceedToQuote(): Promise<void> {
    const technicalIssueBanner = this.page.getByText(/experiencing a technical issue/i);

    for (let attempt = 0; attempt < 2; attempt++) {
      await expect(this.getQuoteButton).toBeEnabled();
      try {
        await this.runWithApiAndLoader(
          async () => {
            await this.getQuoteButton.click();
          },
          {
            urlPattern: /getnewquote/i,
            method: 'POST',
            apiTimeout: attempt === 0 ? TIMEOUTS.paymentUi : TIMEOUTS.api,
            appearTimeout: TIMEOUTS.loaderAppearMedium,
            assertOk: attempt === 1,
          },
        );
      } catch (error) {
        if (attempt === 1) {
          throw error;
        }
        await this.waitForLoadersToSettle({ appearTimeout: TIMEOUTS.loaderAppearShort });
      }

      const reachedStep2 = await this.page
        .waitForURL(/\/journey\/step2/i, { timeout: TIMEOUTS.shortUi })
        .then(() => true)
        .catch(() => false);

      if (reachedStep2) {
        break;
      }

      if (attempt === 1) {
        if (await technicalIssueBanner.isVisible().catch(() => false)) {
          throw new Error(
            'IYP staging returned "Sorry, we are currently experiencing a technical issue" on Step 1 after retry.',
          );
        }
        break;
      }
    }

    await this.verifyActiveStep('Quote', /\/journey\/step2/);
  }
}
