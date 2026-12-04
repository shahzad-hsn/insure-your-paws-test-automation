import { test as base, expect } from '@playwright/test';
import { HomePage } from '../pages/HomePage';
import { PetDetailsPage } from '../pages/PetDetailsPage';
import { QuotePage } from '../pages/QuotePage';
import { SummaryPage } from '../pages/SummaryPage';
import { PaymentPage } from '../pages/PaymentPage';
import { JourneyHelper } from '../helpers/journey';
import { DirectDebitFlow } from '../helpers/directDebitFlow';
import { CardPaymentFlow } from '../helpers/cardPaymentFlow';
import { PayByBankFlow } from '../helpers/payByBankFlow';
import { applyAutoAllureMetadata, attachFailureDiagnostics } from '../helpers/reporting';

type TestFixtures = {
  homePage: HomePage;
  petDetailsPage: PetDetailsPage;
  quotePage: QuotePage;
  summaryPage: SummaryPage;
  paymentPage: PaymentPage;
  journey: JourneyHelper;
  directDebitFlow: DirectDebitFlow;
  cardPaymentFlow: CardPaymentFlow;
  payByBankFlow: PayByBankFlow;
  _diagnosticsHook: void;
};

export const test = base.extend<TestFixtures>({
  homePage: async ({ page }, use) => {
    await use(new HomePage(page));
  },
  petDetailsPage: async ({ page }, use) => {
    await use(new PetDetailsPage(page));
  },
  quotePage: async ({ page }, use) => {
    await use(new QuotePage(page));
  },
  summaryPage: async ({ page }, use) => {
    await use(new SummaryPage(page));
  },
  paymentPage: async ({ page }, use) => {
    await use(new PaymentPage(page));
  },
  journey: async ({ homePage, petDetailsPage, quotePage, summaryPage, paymentPage }, use) => {
    await use(new JourneyHelper(homePage, petDetailsPage, quotePage, summaryPage, paymentPage));
  },
  directDebitFlow: async ({ paymentPage }, use) => {
    await use(new DirectDebitFlow(paymentPage));
  },
  cardPaymentFlow: async ({ paymentPage }, use) => {
    await use(new CardPaymentFlow(paymentPage));
  },
  payByBankFlow: async ({ paymentPage }, use) => {
    await use(new PayByBankFlow(paymentPage));
  },
  _diagnosticsHook: [
    async ({ page }, use, testInfo) => {
      await applyAutoAllureMetadata(testInfo);

      const consoleErrors: string[] = [];
      const onConsole = (msg: { type: () => string; text: () => string }) => {
        if (msg.type() === 'error') {
          consoleErrors.push(msg.text());
        }
      };
      page.on('console', onConsole);

      await use();

      page.off('console', onConsole);
      await attachFailureDiagnostics(page, testInfo, consoleErrors);
    },
    { auto: true },
  ],
});

export { expect };
