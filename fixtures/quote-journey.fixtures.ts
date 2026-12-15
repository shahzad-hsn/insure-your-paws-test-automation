import {
  IypHomePage,
  IypPaymentPage,
  IypPetDetailsPage,
  IypQuotePage,
  IypSummaryPage,
  PetDirectHomePage,
  PetDirectPaymentPage,
  PetDirectPetDetailsPage,
  PetDirectQuotePage,
  PetDirectSummaryPage,
  type IHomePage,
  type IPaymentPage,
  type IPetDetailsPage,
  type IQuotePage,
  type ISummaryPage,
} from '@pages/quote-journey';
import {
  CardPaymentFlow,
  DirectDebitFlow,
  PayByBankFlow,
  QuoteJourneyFlow,
} from '@flows/quote-journey';
import { baseTest } from './base.fixtures';

export type QuoteJourneyFixtures = {
  homePage: IHomePage;
  petDetailsPage: IPetDetailsPage;
  quotePage: IQuotePage;
  summaryPage: ISummaryPage;
  paymentPage: IPaymentPage;
  journey: QuoteJourneyFlow;
  directDebitFlow: DirectDebitFlow;
  payByBankFlow: PayByBankFlow;
  cardPaymentFlow: CardPaymentFlow;
};

/**
 * Playwright fixtures wiring the brand-specific Quote Journey pages (`Iyp*Page` for UK,
 * `PetDirect*Page` for Ireland v2) behind shared interfaces into brand-agnostic checkout flows.
 */
export const quoteJourneyTest = baseTest.extend<QuoteJourneyFixtures>({
  homePage: async ({ page, brandKey }, use) => {
    await use(brandKey === 'pet-direct' ? new PetDirectHomePage(page) : new IypHomePage(page));
  },
  petDetailsPage: async ({ page, brandKey }, use) => {
    await use(
      brandKey === 'pet-direct' ? new PetDirectPetDetailsPage(page) : new IypPetDetailsPage(page),
    );
  },
  quotePage: async ({ page, brand }, use) => {
    await use(
      brand.key === 'pet-direct'
        ? new PetDirectQuotePage(page, brand.currencySymbol)
        : new IypQuotePage(page, brand.currencySymbol),
    );
  },
  summaryPage: async ({ page, brandKey }, use) => {
    await use(
      brandKey === 'pet-direct' ? new PetDirectSummaryPage(page) : new IypSummaryPage(page),
    );
  },
  paymentPage: async ({ page, brandKey }, use) => {
    await use(
      brandKey === 'pet-direct' ? new PetDirectPaymentPage(page) : new IypPaymentPage(page),
    );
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
