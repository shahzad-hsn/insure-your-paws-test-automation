import {
  MvcCoverPage,
  MvcPetDetailsPage,
  MvcSummaryPaymentPage,
  MvcYourDetailsPage,
} from '@pages/supervalu';
import { SuperValuJourneyFlow } from '@flows/supervalu/SuperValuJourneyFlow';
import { baseTest } from './base.fixtures';

export type SuperValuFixtures = {
  mvcPetDetailsPage: MvcPetDetailsPage;
  mvcYourDetailsPage: MvcYourDetailsPage;
  mvcCoverPage: MvcCoverPage;
  mvcSummaryPaymentPage: MvcSummaryPaymentPage;
  supervaluFlow: SuperValuJourneyFlow;
};

export const supervaluTest = baseTest.extend<SuperValuFixtures>({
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
    {
      brand,
      testRunTag,
      mvcPetDetailsPage,
      mvcYourDetailsPage,
      mvcCoverPage,
      mvcSummaryPaymentPage,
    },
    use,
  ) => {
    await use(
      new SuperValuJourneyFlow(
        brand,
        mvcPetDetailsPage,
        mvcYourDetailsPage,
        mvcCoverPage,
        mvcSummaryPaymentPage,
        testRunTag,
      ),
    );
  },
});
