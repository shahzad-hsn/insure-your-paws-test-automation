import type { Page } from '@playwright/test';
import type { BrandConfig } from '../../../config/brands';
import { recordParameters, step } from '../../../core/reporting';
import { HaloLynxQuotePage } from '../../halolynx/pages/QuotePage';
import { HaloLynxSummaryPage } from '../../halolynx/pages/SummaryPage';
import { HaloLynxPaymentPage } from '../../halolynx/pages/PaymentPage';
import { HaloLynxDirectDebitFlow } from '../../halolynx/flows/DirectDebitFlow';
import { HaloLynxPayByBankFlow } from '../../halolynx/flows/PayByBankFlow';
import type { CtmJourneyPage } from '../pages/CtmJourneyPage';
import type { CtmResultsPage } from '../pages/CtmResultsPage';
import type {
  DirectDebitPaymentData,
  PayByBankPaymentData,
  QuoteScenario,
  UserScenario,
} from '../../../types/testData';

export interface CtmRiskScenarioConfig {
  riskScenarioName: string;
  petNames: string[];
  quotes?: QuoteScenario | QuoteScenario[];
}

export interface CtmHandoffContext {
  iypPage: Page;
  paymentPage: HaloLynxPaymentPage;
  directDebitFlow: HaloLynxDirectDebitFlow;
  payByBankFlow: HaloLynxPayByBankFlow;
  petNames: string[];
  quotedMonthly?: string;
}

/**
 * Orchestrates Compare the Market (CTM) UAT aggregator journey -> Insure Your Paws handoff ->
 * HaloLynx checkout (`DirectDebitFlow` / `PayByBankFlow`).
 *
 * Dynamically adapts to whichever HaloLynx step CTM lands on (`/journey/step2`, `step3`, or `step4`),
 * reusing 100% of the HaloLynx payment & GoCardless checkout layer.
 */
export class CtmToIypFlow {
  constructor(
    private readonly brand: BrandConfig,
    private readonly ctmJourneyPage: CtmJourneyPage,
    private readonly ctmResultsPage: CtmResultsPage,
  ) {}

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

    const quotePage = new HaloLynxQuotePage(iypPage, this.brand.currencySymbol);
    const summaryPage = new HaloLynxSummaryPage(iypPage);
    const paymentPage = new HaloLynxPaymentPage(iypPage);

    let quotedMonthly: string | undefined;

    await step('Complete remaining HaloLynx steps after CTM handoff to reach Payment', async () => {
      await paymentPage.dismissCookieConsentIfPresent();

      if (/\/journey\/step2/i.test(iypPage.url())) {
        await quotePage.verifyLoaded(scenario.petNames);
        quotedMonthly = await quotePage.getMonthlyTotalText();
        await quotePage.proceedToSummary();
      }

      if (/\/journey\/step3/i.test(iypPage.url())) {
        await summaryPage.verifyLoaded();
        quotedMonthly = quotedMonthly ?? (await summaryPage.getTotalMonthlyPriceText());
        await summaryPage.fillOwnerDetails(user);
        await summaryPage.proceedToPayment();
      }

      await paymentPage.verifyLoaded();
    });

    return {
      iypPage,
      paymentPage,
      directDebitFlow: new HaloLynxDirectDebitFlow(this.brand, paymentPage),
      payByBankFlow: new HaloLynxPayByBankFlow(this.brand, paymentPage),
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
      petNames: ctx.petNames,
    });
  }

  async completeAnnualPayByBank(
    ctx: CtmHandoffContext,
    paymentData: PayByBankPaymentData,
  ): Promise<void> {
    await ctx.payByBankFlow.completeAndVerifyAnnualPayByBank(paymentData, {
      petNames: ctx.petNames,
    });
  }
}
