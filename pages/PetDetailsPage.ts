import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from './BasePage';
import type { Address, BreedType, PetGender, PetScenario, PetType, PolicyStart } from '../types/testData';

const BREED_TEST_ID: Record<BreedType, string> = {
  pedigree: 'type_of_animal_pedidree_btn',
  cross: 'type_of_animal_cross_btn',
  moggie: 'type_of_animal_mixed_btn',
};

export class PetDetailsPage extends BasePage {
  private readonly pageHeading: Locator;
  private readonly getQuoteButton: Locator;
  private readonly addPetButton: Locator;
  private readonly findAddressButton: Locator;
  private readonly manualAddressLink: Locator;

  constructor(page: Page) {
    super(page);
    this.pageHeading = this.heading('Tell us about your pet');
    this.getQuoteButton = page.getByTestId('get_quote2_btn');
    this.addPetButton = page.getByTestId('pet_add_btn');
    this.findAddressButton = page.getByTestId('find_address_btn');
    this.manualAddressLink = page.getByTestId('manual_address_lnk');
  }

  // ---------------------------------------------------------------------------
  // Dynamic Per-Pet & Policy-Level Locators (Indexed by petIndex, 0..N-1)
  // ---------------------------------------------------------------------------

  private petNameInput(petIndex: number): Locator {
    return this.page.locator(`input[name="pets[${petIndex}].pet_name"]`);
  }

  /** Resolves the specific card block owning pet `petIndex`. */
  private petCard(petIndex: number): Locator {
    return this.page.locator('.custom-card', {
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
    return this.petCard(petIndex).getByTestId(type === 'cat' ? 'cat_btn' : 'dog_btn');
  }

  private breedTypeButton(breedType: BreedType, petIndex: number): Locator {
    return this.petCard(petIndex).getByTestId(BREED_TEST_ID[breedType]);
  }

  private excludedBreedConfirmCheckbox(petIndex: number): Locator {
    return this.page.locator(`input[name="pets[${petIndex}].confirmMix"]`);
  }

  private genderButton(gender: PetGender, petIndex: number): Locator {
    return this.petCard(petIndex).getByTestId(
      gender === 'male' ? 'pet_gender_male_btn' : 'pet_gender_female_btn',
    );
  }

  private neuteredButton(neutered: boolean, petIndex: number): Locator {
    return this.petCard(petIndex).getByTestId(
      neutered ? 'pet_neutered_yes_btn' : 'pet_neutered_no_btn',
    );
  }

  private dobField(partIndex: 0 | 1 | 2, petIndex: number): Locator {
    return this.page.locator(`input[name="DOBMain${petIndex}-${partIndex}"]`);
  }

  private policyStartButton(policyStart: PolicyStart): Locator {
    return this.page.getByTestId(
      policyStart === 'today' ? 'policy_start_date_today_btn' : 'policy_start_date_tomorrow_btn',
    );
  }

  // ---------------------------------------------------------------------------
  // Actions
  // ---------------------------------------------------------------------------

  async verifyLoaded(): Promise<void> {
    await expect(this.pageHeading).toBeVisible();
    await this.verifyActiveStep('Your pet', /\/journey(?:\/step1)?(?:\?|$)/);
  }

  /**
   * Populates a single pet card at `petIndex`.
   * Policy-level fields (postcode/address and policy start date) are rendered
   * only once on the page inside Pet 0's card, so they are filled when `petIndex === 0`.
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
  }

  /**
   * Dynamically adds and fills 1..N pets driven by `pets.length`.
   */
  async fillPets(pets: PetScenario[]): Promise<void> {
    if (pets.length === 0) {
      throw new Error('PetDetailsPage.fillPets requires at least one pet in the array.');
    }

    for (let index = 0; index < pets.length; index++) {
      if (index > 0) {
        await this.clickAddPet(index);
      }
      await this.fillPetDetails(pets[index], index);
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

    const breedFieldName = `pets[${petIndex}].breed`;
    const option =
      pet.breed && pet.breed !== 'first' ? new RegExp(pet.breed, 'i') : 0;

    await this.selectReactSelectOption(breedFieldName, option);

    const confirmMix = this.excludedBreedConfirmCheckbox(petIndex);
    if (await confirmMix.isVisible().catch(() => false)) {
      if (!(await confirmMix.isChecked())) {
        await confirmMix.check();
      }
    }
  }

  async findAndSelectAddress(postcode: string, option: string | RegExp | number = 0): Promise<void> {
    const postcodeField = this.page.getByTestId('home_address_fld');
    await postcodeField.fill(postcode);

    await this.runWithApiAndLoader(
      async () => {
        await this.findAddressButton.click();
      },
      {
        urlPattern: /address|postcode|lookup/i,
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
    await this.runWithApiAndLoader(
      async () => {
        await this.getQuoteButton.click();
      },
      {
        urlPattern: /getnewquote/i,
        method: 'POST',
      },
    );
    await this.verifyActiveStep('Quote', /\/journey\/step2/);
  }
}
