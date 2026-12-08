import { expect } from '@playwright/test';
import { priceRegex, type BrandConfig } from '../../../config/brands';
import { attachJson, recordParameters, step } from '../../../core/reporting';
import type { HaloLynxHomePage } from '../pages/HomePage';
import type { HaloLynxPetDetailsPage } from '../pages/PetDetailsPage';
import type { HaloLynxQuotePage } from '../pages/QuotePage';
import type { HaloLynxSummaryPage } from '../pages/SummaryPage';
import type { HaloLynxPaymentPage } from '../pages/PaymentPage';
import type { PetScenario, QuoteScenario, UserScenario } from '../../../types/testData';

export interface JourneyContext {
  quotedMonthly: string;
  petNames: string[];
}

/**
 * Brand-agnostic HaloLynx SPA journey orchestrator (reused across IYP Direct UK,
 * IYP via CTM UK, and Pet Direct Ireland).
 */
export class HaloLynxJourneyFlow {
  constructor(
    private readonly brand: BrandConfig,
    private readonly homePage: HaloLynxHomePage,
    private readonly petDetailsPage: HaloLynxPetDetailsPage,
    private readonly quotePage: HaloLynxQuotePage,
    private readonly summaryPage: HaloLynxSummaryPage,
    private readonly paymentPage: HaloLynxPaymentPage,
  ) {}

  async startQuoteJourney(): Promise<void> {
    await step(`Open ${this.brand.displayName} homepage and start quote journey`, async () => {
      await this.homePage.goto(this.brand.entryPath);
      await this.homePage.clickStartQuote();
      await this.petDetailsPage.verifyLoaded();
    });
  }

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

  async completeSummaryToPayment(user: UserScenario): Promise<void> {
    await step(`Fill owner details (${user.email}) and proceed to Payment`, async () => {
      await this.summaryPage.fillOwnerDetails(user);
      await this.summaryPage.proceedToPayment();
      await this.paymentPage.verifyLoaded();
    });
  }

  async reachPaymentStep(
    petsInput: PetScenario | PetScenario[],
    user: UserScenario,
    quotesInput?: QuoteScenario | QuoteScenario[],
  ): Promise<JourneyContext> {
    const petNames = await this.completePetDetailsToQuote(petsInput);
    const quotedMonthly = await this.proceedThroughQuoteToSummary(petNames, quotesInput);
    await this.completeSummaryToPayment(user);
    return { quotedMonthly, petNames };
  }
}
