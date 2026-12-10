import {
  HomePage,
  PaymentPage,
  PetDetailsPage,
  QuotePage,
  SummaryPage,
} from '../pages/quote-journey';
import {
  CardPaymentFlow,
  DirectDebitFlow,
  PayByBankFlow,
  QuoteJourneyFlow,
} from '../flows/quote-journey';
import { baseTest } from './base.fixtures';

export type QuoteJourneyFixtures = {
  homePage: HomePage;
  petDetailsPage: PetDetailsPage;
  quotePage: QuotePage;
  summaryPage: SummaryPage;
  paymentPage: PaymentPage;
  journey: QuoteJourneyFlow;
  directDebitFlow: DirectDebitFlow;
  payByBankFlow: PayByBankFlow;
  cardPaymentFlow: CardPaymentFlow;
};

/**
 * Playwright fixtures wiring the shared Quote Journey pages & checkout flows
 * (used by `iyp-direct`, `pet-direct`, and `iyp-ctm` post-handoff).
 */
export const quoteJourneyTest = baseTest.extend<QuoteJourneyFixtures>({
  homePage: async ({ page, brandKey }, use) => {
    await use(new HomePage(page, brandKey));
  },
  petDetailsPage: async ({ page, brandKey }, use) => {
    await use(new PetDetailsPage(page, brandKey));
  },
  quotePage: async ({ page, brand }, use) => {
    await use(new QuotePage(page, brand.key, brand.currencySymbol));
  },
  summaryPage: async ({ page, brandKey }, use) => {
    await use(new SummaryPage(page, brandKey));
  },
  paymentPage: async ({ page, brandKey }, use) => {
    await use(new PaymentPage(page, brandKey));
  },
  journey: async (
    { brand, testRunTag, homePage, petDetailsPage, quotePage, summaryPage, paymentPage },
    use,
  ) => {
    await use(
      new QuoteJourneyFlow(
        brand,
        homePage,
        petDetailsPage,
        quotePage,
        summaryPage,
        paymentPage,
        testRunTag,
      ),
    );
  },
  directDebitFlow: async ({ brand, paymentPage, testRunTag }, use) => {
    await use(new DirectDebitFlow(brand, paymentPage, testRunTag));
  },
  payByBankFlow: async ({ brand, paymentPage, testRunTag }, use) => {
    await use(new PayByBankFlow(brand, paymentPage, testRunTag));
  },
  cardPaymentFlow: async ({ brand, paymentPage }, use) => {
    await use(new CardPaymentFlow(brand, paymentPage));
  },
});
