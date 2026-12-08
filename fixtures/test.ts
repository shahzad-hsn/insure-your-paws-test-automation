import { test as base, expect } from '@playwright/test';
import { getBrandConfig, type BrandConfig, type BrandKey } from '../config/brands';
import { applyAutoAllureMetadata, attachFailureDiagnostics } from '../core/reporting';

import { HaloLynxHomePage } from '../apps/halolynx/pages/HomePage';
import { HaloLynxPetDetailsPage } from '../apps/halolynx/pages/PetDetailsPage';
import { HaloLynxQuotePage } from '../apps/halolynx/pages/QuotePage';
import { HaloLynxSummaryPage } from '../apps/halolynx/pages/SummaryPage';
import { HaloLynxPaymentPage } from '../apps/halolynx/pages/PaymentPage';
import { HaloLynxJourneyFlow } from '../apps/halolynx/flows/HaloLynxJourneyFlow';
import { HaloLynxDirectDebitFlow } from '../apps/halolynx/flows/DirectDebitFlow';
import { HaloLynxPayByBankFlow } from '../apps/halolynx/flows/PayByBankFlow';
import { HaloLynxCardPaymentFlow } from '../apps/halolynx/flows/CardPaymentFlow';

import { MvcPetDetailsPage } from '../apps/petquote-mvc/pages/MvcPetDetailsPage';
import { MvcYourDetailsPage } from '../apps/petquote-mvc/pages/MvcYourDetailsPage';
import { MvcCoverPage } from '../apps/petquote-mvc/pages/MvcCoverPage';
import { MvcSummaryPaymentPage } from '../apps/petquote-mvc/pages/MvcSummaryPaymentPage';
import { SuperValuJourneyFlow } from '../apps/petquote-mvc/flows/SuperValuJourneyFlow';

import { CtmJourneyPage } from '../apps/ctm/pages/CtmJourneyPage';
import { CtmResultsPage } from '../apps/ctm/pages/CtmResultsPage';
import { CtmToIypFlow } from '../apps/ctm/flows/CtmToIypFlow';

export type BrandProjectOptions = {
  brandKey: BrandKey;
};

type TestFixtures = BrandProjectOptions & {
  brand: BrandConfig;

  // HaloLynx SPA (IYP Direct, IYP via CTM post-handoff, Pet Direct IE)
  homePage: HaloLynxHomePage;
  petDetailsPage: HaloLynxPetDetailsPage;
  quotePage: HaloLynxQuotePage;
  summaryPage: HaloLynxSummaryPage;
  paymentPage: HaloLynxPaymentPage;
  journey: HaloLynxJourneyFlow;
  directDebitFlow: HaloLynxDirectDebitFlow;
  payByBankFlow: HaloLynxPayByBankFlow;
  cardPaymentFlow: HaloLynxCardPaymentFlow;

  // PetQuote ASP.NET MVC (SuperValu IE)
  mvcPetDetailsPage: MvcPetDetailsPage;
  mvcYourDetailsPage: MvcYourDetailsPage;
  mvcCoverPage: MvcCoverPage;
  mvcSummaryPaymentPage: MvcSummaryPaymentPage;
  supervaluFlow: SuperValuJourneyFlow;

  // Compare the Market Aggregator (IYP via CTM UK)
  ctmJourneyPage: CtmJourneyPage;
  ctmResultsPage: CtmResultsPage;
  ctmFlow: CtmToIypFlow;

  _diagnosticsHook: void;
};

export const test = base.extend<TestFixtures>({
  brandKey: ['iyp-direct', { option: true }],

  brand: async ({ brandKey }, use) => {
    await use(getBrandConfig(brandKey));
  },

  // HaloLynx SPA
  homePage: async ({ page }, use) => {
    await use(new HaloLynxHomePage(page));
  },
  petDetailsPage: async ({ page }, use) => {
    await use(new HaloLynxPetDetailsPage(page));
  },
  quotePage: async ({ page, brand }, use) => {
    await use(new HaloLynxQuotePage(page, brand.currencySymbol));
  },
  summaryPage: async ({ page }, use) => {
    await use(new HaloLynxSummaryPage(page));
  },
  paymentPage: async ({ page }, use) => {
    await use(new HaloLynxPaymentPage(page));
  },
  journey: async (
    { brand, homePage, petDetailsPage, quotePage, summaryPage, paymentPage },
    use,
  ) => {
    await use(
      new HaloLynxJourneyFlow(
        brand,
        homePage,
        petDetailsPage,
        quotePage,
        summaryPage,
        paymentPage,
      ),
    );
  },
  directDebitFlow: async ({ brand, paymentPage }, use) => {
    await use(new HaloLynxDirectDebitFlow(brand, paymentPage));
  },
  payByBankFlow: async ({ brand, paymentPage }, use) => {
    await use(new HaloLynxPayByBankFlow(brand, paymentPage));
  },
  cardPaymentFlow: async ({ brand, paymentPage }, use) => {
    await use(new HaloLynxCardPaymentFlow(brand, paymentPage));
  },

  // PetQuote ASP.NET MVC (SuperValu IE)
  mvcPetDetailsPage: async ({ page }, use) => {
    await use(new MvcPetDetailsPage(page));
  },
  mvcYourDetailsPage: async ({ page }, use) => {
    await use(new MvcYourDetailsPage(page));
  },
  mvcCoverPage: async ({ page }, use) => {
    await use(new MvcCoverPage(page));
  },
  mvcSummaryPaymentPage: async ({ page }, use) => {
    await use(new MvcSummaryPaymentPage(page));
  },
  supervaluFlow: async (
    { brand, mvcPetDetailsPage, mvcYourDetailsPage, mvcCoverPage, mvcSummaryPaymentPage },
    use,
  ) => {
    await use(
      new SuperValuJourneyFlow(
        brand,
        mvcPetDetailsPage,
        mvcYourDetailsPage,
        mvcCoverPage,
        mvcSummaryPaymentPage,
      ),
    );
  },

  // Compare the Market Aggregator (IYP via CTM UK)
  ctmJourneyPage: async ({ page }, use) => {
    await use(new CtmJourneyPage(page));
  },
  ctmResultsPage: async ({ page }, use) => {
    await use(new CtmResultsPage(page));
  },
  ctmFlow: async ({ brand, ctmJourneyPage, ctmResultsPage }, use) => {
    await use(new CtmToIypFlow(brand, ctmJourneyPage, ctmResultsPage));
  },

  _diagnosticsHook: [
    async ({ page, brand }, use, testInfo) => {
      await applyAutoAllureMetadata(testInfo, brand);

      // Automatically dismiss OneTrust cookie banners whenever they appear asynchronously
      // on any page across any brand so they never intercept Playwright clicks.
      await page.addLocatorHandler(
        page.locator('#onetrust-banner-sdk, #onetrust-reject-all-handler').first(),
        async () => {
          const rejectBtn = page.locator('#onetrust-reject-all-handler');
          const acceptBtn = page.locator('#onetrust-accept-btn-handler');
          if (await rejectBtn.isVisible().catch(() => false)) {
            await rejectBtn.click({ force: true }).catch(() => undefined);
          } else if (await acceptBtn.isVisible().catch(() => false)) {
            await acceptBtn.click({ force: true }).catch(() => undefined);
          }
          await page
            .evaluate(() => {
              document.getElementById('onetrust-consent-sdk')?.remove();
              document.getElementById('onetrust-banner-sdk')?.remove();
              document.querySelector('.onetrust-pc-dark-filter')?.remove();
            })
            .catch(() => undefined);
        },
      );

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
