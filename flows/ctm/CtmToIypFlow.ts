import type { Page } from '@playwright/test';
import type { BrandConfig } from '@config/brands';
import { recordParameters, step } from '@utils/reporting';
import { withIsolatedUserEmail } from '@utils/testDataFactory';
import {
  IypPaymentPage,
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

    const quotePage = new IypQuotePage(iypPage, this.brand.currencySymbol);
    const summaryPage = new IypSummaryPage(iypPage);
    const paymentPage = new IypPaymentPage(iypPage);

    let quotedMonthly: string | undefined;

    await step(
      'Complete remaining Quote Journey steps after CTM handoff to reach Payment',
      async () => {
        await paymentPage.dismissCookieConsentIfPresent();

        if (/\/journey\/step2/i.test(iypPage.url())) {
          await quotePage.verifyLoaded(scenario.petNames);
          quotedMonthly = await quotePage.getMonthlyTotalText();
          await quotePage.proceedToSummary();
        }

        if (/\/journey\/step3/i.test(iypPage.url())) {
          if (await paymentPage.isCombinedStepLoaded()) {
            quotedMonthly = quotedMonthly ?? (await paymentPage.getFrequencyPriceText('monthly'));
            await summaryPage.verifyAndCompletePrefilledOwnerDetails(
              withIsolatedUserEmail(user, this.testRunTag),
            );
            return;
          }

          await summaryPage.verifyLoaded();
          quotedMonthly = quotedMonthly ?? (await summaryPage.getTotalMonthlyPriceText());
          await summaryPage.verifyAndCompletePrefilledOwnerDetails(
            withIsolatedUserEmail(user, this.testRunTag),
          );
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
      petNames: scenario.petNames,
      quotedMonthly,
    };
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
