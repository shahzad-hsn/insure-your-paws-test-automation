import { expect } from '@playwright/test';
import { attachJson, recordParameters, step } from './reporting';
import { HomePage } from '../pages/HomePage';
import { PetDetailsPage } from '../pages/PetDetailsPage';
import { QuotePage } from '../pages/QuotePage';
import { SummaryPage } from '../pages/SummaryPage';
import { PaymentPage } from '../pages/PaymentPage';
import type { PetScenario, QuoteScenario, UserScenario } from '../types/testData';

/**
 * High-level journey orchestrator combining page objects with Allure steps
 * for both single-pet (`PetScenario`) and data-driven multi-pet (`PetScenario[]`) flows,
 * including dynamic Quote cover & optional extras customisation.
 */
export class JourneyHelper {
  constructor(
    private readonly homePage: HomePage,
    private readonly petDetailsPage: PetDetailsPage,
    private readonly quotePage: QuotePage,
    private readonly summaryPage: SummaryPage,
    private readonly paymentPage: PaymentPage,
  ) {}

  async startQuoteJourney(): Promise<void> {
    await step('Open homepage and start quote journey', async () => {
      await this.homePage.goto();
      await this.homePage.clickStartQuote();
      await this.petDetailsPage.verifyLoaded();
    });
  }

  /**
   * Populates 1..N pets dynamically based on the input (`PetScenario` or `PetScenario[]`),
   * submits the form, and verifies all pets appear on the Quote step.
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
   * Dynamically customises Quote options (`Vet fees`, `Excess`, `Bill share`,
   * `Optional extras`) for 1..N pets from data, verifies the repriced total,
   * and verifies the total carries over to Summary.
   */
  async proceedThroughQuoteToSummary(
    petNames: string[] = [],
    quotesInput?: QuoteScenario | QuoteScenario[],
  ): Promise<string> {
    const initialMonthlyTotal = await this.quotePage.getMonthlyTotalText();
    expect(initialMonthlyTotal).toMatch(/£[\d,]+\.\d{2}/);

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
      expect(finalMonthlyTotal).toMatch(/£[\d,]+\.\d{2}/);

      await attachJson('Quote Repricing Summary', {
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
  ): Promise<{ quotedMonthly: string; petNames: string[] }> {
    const petNames = await this.completePetDetailsToQuote(petsInput);
    const quotedMonthly = await this.proceedThroughQuoteToSummary(petNames, quotesInput);
    await this.completeSummaryToPayment(user);
    return { quotedMonthly, petNames };
  }
}
