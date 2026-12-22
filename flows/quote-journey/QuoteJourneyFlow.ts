import { expect } from '@playwright/test';
import { priceRegex, type BrandConfig } from '@config/brands';
import { attachJson, recordParameters, step } from '@utils/reporting';
import { withIsolatedUserEmail } from '@utils/testDataFactory';
import type {
  IHomePage,
  IPaymentPage,
  IPetDetailsPage,
  IQuotePage,
  ISummaryPage,
} from '@pages/quote-journey';
import type { PetScenario, QuoteScenario, UserScenario } from '@typings/testData';

export interface JourneyContext {
  quotedMonthly: string;
  petNames: string[];
}

/**
 * Brand-agnostic Quote Journey SPA orchestrator (reused across IYP Direct UK,
 * IYP via CTM UK, and Pet Direct Ireland via shared page interfaces).
 */
export class QuoteJourneyFlow {
  constructor(
    private readonly brand: BrandConfig,
    private readonly homePage: IHomePage,
    private readonly petDetailsPage: IPetDetailsPage,
    private readonly quotePage: IQuotePage,
    private readonly summaryPage: ISummaryPage,
    private readonly paymentPage: IPaymentPage,
    private readonly testRunTag?: string,
  ) {}

  /** Opens the brand homepage, starts a new quote, and verifies Step 1 is ready. */
  async startQuoteJourney(): Promise<void> {
    await step(`Open ${this.brand.displayName} homepage and start quote journey`, async () => {
      await this.homePage.goto(this.brand.entryPath);
      await this.homePage.clickStartQuote();
      await this.petDetailsPage.verifyLoaded();
    });
  }

  /**
   * Completes Step 1 for 1 or more pets, logs brand/pet parameters to Allure,
   * submits the form, and verifies Step 2 (Quote) renders for all submitted pets.
   */
  async completePetDetailsToQuote(petsInput: PetScenario | PetScenario[]): Promise<string[]> {
    const pets = Array.isArray(petsInput) ? petsInput : [petsInput];
    if (pets.length === 0) {
      throw new Error('completePetDetailsToQuote requires at least one pet scenario.');
    }

    await this.startQuoteJourney();

    for (const [index, pet] of pets.entries()) {
      const stepLabel =
        index === 0
          ? `Fill Pet 1 details: "${pet.name}" (${pet.type}, ${pet.breedType})`
          : `Click Add Pet and fill Pet ${index + 1} details: "${pet.name}" (${pet.type}, ${pet.breedType})`;

      await step(stepLabel, async () => {
        if (index > 0) {
          await this.petDetailsPage.clickAddPet(index);
        }
        await this.petDetailsPage.fillPetDetails(pet, index);
      });
    }

    const petNames = pets.map((p) => p.name);
    await recordParameters({
      brand: this.brand.key,
      jiraStory: this.brand.jiraStory,
      currency: this.brand.currency,
      petCount: pets.length,
      pets: pets.map((p) => `${p.name} (${p.type})`).join(', '),
    });

    await step(`Submit ${pets.length} pet(s) and verify Quote step`, async () => {
      await this.petDetailsPage.submitAndProceedToQuote();
      await this.quotePage.verifyLoaded(petNames);
    });

    return petNames;
  }

  /**
   * Applies optional Step 2 cover customisations, captures initial vs repriced totals
   * for Allure diagnostics, advances to Step 3, and asserts Step 3 matches Step 2's total.
   */
  async proceedThroughQuoteToSummary(
    petNames: string[] = [],
    quotesInput?: QuoteScenario | QuoteScenario[],
  ): Promise<string> {
    const currencyPattern = priceRegex(this.brand.currencySymbol);
    const initialMonthlyTotal = await this.quotePage.getMonthlyTotalText();
    expect(initialMonthlyTotal).toMatch(currencyPattern);

    if (quotesInput) {
      const quotes = Array.isArray(quotesInput) ? quotesInput : [quotesInput];
      const count = Math.min(quotes.length, Math.max(petNames.length, 1));

      for (let index = 0; index < count; index++) {
        const quote = quotes[index];
        const petLabel = petNames[index] ? `"${petNames[index]}"` : `Pet ${index + 1}`;

        await step(`Customise Quote cover & extras for ${petLabel}`, async () => {
          await this.quotePage.customisePetQuote(quote, index, petNames[index]);
        });
      }
    }

    let finalMonthlyTotal = '';
    await step('Capture repriced Quote total and proceed to Summary', async () => {
      finalMonthlyTotal = await this.quotePage.getMonthlyTotalText();
      expect(finalMonthlyTotal).toMatch(currencyPattern);

      await attachJson('Quote Repricing Summary', {
        brand: this.brand.key,
        currency: this.brand.currency,
        pets: petNames,
        initialMonthlyTotal,
        repricedMonthlyTotal: finalMonthlyTotal,
        appliedQuotes: quotesInput ?? 'defaults',
      });

      await this.quotePage.proceedToSummary();
      await this.summaryPage.verifyLoaded(petNames);

      const summaryMonthlyTotal = await this.summaryPage.getTotalMonthlyPriceText();
      expect(summaryMonthlyTotal).toBe(finalMonthlyTotal);
    });

    return finalMonthlyTotal;
  }

  /** Fills policyholder details on Step 3 (with per-test isolated email unless `preserveEmail` is set) and advances to Step 4. */
  async completeSummaryToPayment(
    user: UserScenario,
    options: { preserveEmail?: boolean } = {},
  ): Promise<void> {
    const owner = options.preserveEmail ? user : withIsolatedUserEmail(user, this.testRunTag);
    await step(`Fill owner details (${owner.email}) and proceed to Payment`, async () => {
      await this.summaryPage.fillOwnerDetails(owner);
      await this.summaryPage.proceedToPayment();
      await this.paymentPage.verifyLoaded();
    });
  }

  /** Runs Steps 1 -> 2 -> 3 end-to-end and returns the Step 4 context (quoted monthly & pet names). */
  async reachPaymentStep(
    petsInput: PetScenario | PetScenario[],
    user: UserScenario,
    quotesInput?: QuoteScenario | QuoteScenario[],
    options: { preserveEmail?: boolean } = {},
  ): Promise<JourneyContext> {
    const petNames = await this.completePetDetailsToQuote(petsInput);
    const quotedMonthly = await this.proceedThroughQuoteToSummary(petNames, quotesInput);
    await this.completeSummaryToPayment(user, options);
    return { quotedMonthly, petNames };
  }
}
