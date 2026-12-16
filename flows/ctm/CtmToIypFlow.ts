import type { Page } from '@playwright/test';
import type { BrandConfig } from '@config/brands';
import { recordParameters, step } from '@utils/reporting';
import { withIsolatedUserEmail } from '@utils/testDataFactory';
import {
  IypPaymentPage,
  IypPetDetailsPage,
  IypQuotePage,
  IypSummaryPage,
  type IPaymentPage,
} from '@pages/quote-journey';
import { DirectDebitFlow, PayByBankFlow } from '@flows/quote-journey';
import type { CtmJourneyPage, CtmResultsPage } from '@pages/ctm';
import type {
  CtmRiskScenarioConfig,
  DirectDebitPaymentData,
  PayByBankPaymentData,
  PetScenario,
  UserScenario,
} from '@typings/testData';

export interface CtmHandoffContext {
  iypPage: Page;
  paymentPage: IPaymentPage;
  directDebitFlow: DirectDebitFlow;
  payByBankFlow: PayByBankFlow;
  petNames: string[];
  quotedMonthly?: string;
}

/**
 * Orchestrates Compare the Market (CTM) UAT aggregator journey -> Insure Your Paws handoff ->
 * Quote Journey checkout (`DirectDebitFlow` / `PayByBankFlow`).
 */
export class CtmToIypFlow {
  constructor(
    private readonly brand: BrandConfig,
    private readonly ctmJourneyPage: CtmJourneyPage,
    private readonly ctmResultsPage: CtmResultsPage,
    private readonly testRunTag?: string,
  ) {}

  /**
   * Drives CTM UAT fastfill to results, clicks through the Insure Your Paws quote card,
   * and dynamically completes whichever Quote Journey steps (Step 2 and/or Step 3) appear
   * post-handoff until Step 4 (Payment) is active.
   */
  async completeCtmAndReachIypPayment(
    scenario: CtmRiskScenarioConfig,
    user: UserScenario,
  ): Promise<CtmHandoffContext> {
    await recordParameters({
      brand: this.brand.key,
      jiraStory: this.brand.jiraStory,
      ctmRiskScenario: scenario.riskScenarioName,
      petCount: scenario.petNames.length,
    });

    await step(
      `Open CTM UAT and populate risk scenario "${scenario.riskScenarioName}"`,
      async () => {
        await this.ctmJourneyPage.goto(this.brand.entryPath);
        await this.ctmJourneyPage.fastfillToResults(scenario.riskScenarioName);
      },
    );

    const iypPage = await step(
      'Wait for CTM Results and select Insure Your Paws quote card',
      async () => {
        await this.ctmResultsPage.verifyResultsLoaded();
        return await this.ctmResultsPage.selectInsureYourPawsAndHandoff();
      },
    );

    const petDetailsPage = new IypPetDetailsPage(iypPage);
    const quotePage = new IypQuotePage(iypPage, this.brand.currencySymbol);
    const summaryPage = new IypSummaryPage(iypPage);
    const paymentPage = new IypPaymentPage(iypPage);

    let quotedMonthly: string | undefined;
    let petNames = scenario.petNames;

    await step(
      'Complete remaining Quote Journey steps after CTM handoff to reach Payment',
      async () => {
        await paymentPage.dismissCookieConsentIfPresent();

        if (scenario.additionalPets?.length) {
          const multiPetResult = await this.addPetsAfterHandoff(
            iypPage,
            petDetailsPage,
            quotePage,
            paymentPage,
            petNames,
            scenario.additionalPets,
          );
          petNames = multiPetResult.petNames;
          quotedMonthly = multiPetResult.quotedMonthly;
        } else if (/\/journey\/step2/i.test(iypPage.url())) {
          await quotePage.verifyLoaded(petNames);
          quotedMonthly = await quotePage.getMonthlyTotalText();
          await quotePage.proceedToSummary();
        }

        if (/\/journey\/step3/i.test(iypPage.url())) {
          const isolatedUser = withIsolatedUserEmail(user, this.testRunTag);

          if (await paymentPage.isCombinedStepLoaded()) {
            quotedMonthly = quotedMonthly ?? (await paymentPage.getFrequencyPriceText('monthly'));
            await this.completeSummaryOwnerDetails(summaryPage, isolatedUser);
            return;
          }

          await summaryPage.verifyLoaded(petNames);
          quotedMonthly = quotedMonthly ?? (await summaryPage.getTotalMonthlyPriceText());
          await this.completeSummaryOwnerDetails(summaryPage, isolatedUser);
          await summaryPage.proceedToPayment();
        }

        await paymentPage.verifyLoaded();
      },
    );

    return {
      iypPage,
      paymentPage,
      directDebitFlow: new DirectDebitFlow(this.brand, paymentPage, this.testRunTag),
      payByBankFlow: new PayByBankFlow(this.brand, paymentPage, this.testRunTag),
      petNames,
      quotedMonthly,
    };
  }

  /**
   * Navigates from the CTM handoff screen (`Edit` -> Step 2 -> `Back` -> Step 1),
   * confirms Pet 1's cross-breed check if shown, adds `additionalPets`, and advances
   * through Step 2 back to Step 3.
   */
  private async addPetsAfterHandoff(
    iypPage: Page,
    petDetailsPage: IypPetDetailsPage,
    quotePage: IypQuotePage,
    paymentPage: IypPaymentPage,
    initialPetNames: string[],
    additionalPets: PetScenario[],
  ): Promise<{ petNames: string[]; quotedMonthly: string }> {
    return await step(
      `Edit CTM handoff quote to add ${additionalPets.length} additional pet(s)`,
      async () => {
        if (/\/journey\/step3/i.test(iypPage.url())) {
          await paymentPage.isCombinedStepLoaded();
          await paymentPage.clickEditToQuote();
        }

        await quotePage.goBackToPetDetails();
        await petDetailsPage.verifyLoaded();
        await petDetailsPage.ensureExcludedBreedConfirmed(0);

        const pet1Name = (await petDetailsPage.getPetName(0)) || initialPetNames[0];
        for (const [offset, pet] of additionalPets.entries()) {
          const petIndex = 1 + offset;
          await petDetailsPage.clickAddPet(petIndex);
          await petDetailsPage.fillPetDetails(pet, petIndex);
        }

        const allPetNames = [pet1Name, ...additionalPets.map((p) => p.name)];
        await petDetailsPage.submitAndProceedToQuote();
        await quotePage.verifyLoaded(allPetNames);
        const quotedMonthly = await quotePage.getMonthlyTotalText();
        await quotePage.proceedToSummary(true);

        return { petNames: allPetNames, quotedMonthly };
      },
    );
  }

  private async completeSummaryOwnerDetails(
    summaryPage: IypSummaryPage,
    user: UserScenario,
  ): Promise<void> {
    if (await summaryPage.hasPrefilledOwnerDetails()) {
      await summaryPage.verifyAndCompletePrefilledOwnerDetails(user);
      return;
    }
    await summaryPage.fillOwnerDetails(user);
  }

  async completeMonthlyDirectDebit(
    ctx: CtmHandoffContext,
    paymentData: DirectDebitPaymentData,
  ): Promise<void> {
    await ctx.directDebitFlow.completeAndVerifyMonthly(paymentData, {
      expectedQuotedMonthly: ctx.quotedMonthly,
      petNames: ctx.petNames,
    });
  }

  async completeAnnualDirectDebit(
    ctx: CtmHandoffContext,
    paymentData: DirectDebitPaymentData,
  ): Promise<void> {
    await ctx.directDebitFlow.completeAndVerifyAnnual(paymentData, {
      expectedQuotedMonthly: ctx.quotedMonthly,
      petNames: ctx.petNames,
    });
  }

  async completeAnnualPayByBank(
    ctx: CtmHandoffContext,
    paymentData: PayByBankPaymentData,
  ): Promise<void> {
    await ctx.payByBankFlow.completeAndVerifyAnnualPayByBank(paymentData, {
      expectedQuotedMonthly: ctx.quotedMonthly,
      petNames: ctx.petNames,
    });
  }
}
