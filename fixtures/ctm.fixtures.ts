import { CtmJourneyPage, CtmResultsPage } from '@pages/ctm';
import { CtmToIypFlow } from '@flows/ctm/CtmToIypFlow';
import { applyCtmUserAgent, modifyBrowserFingerprint } from '@utils/ctmStealth';
import { baseTest } from './base.fixtures';

export type CtmFixtures = {
  ctmJourneyPage: CtmJourneyPage;
  ctmResultsPage: CtmResultsPage;
  ctmFlow: CtmToIypFlow;
};

export const ctmTest = baseTest.extend<CtmFixtures>({
  context: async ({ context, brandKey }, use) => {
    if (brandKey === 'iyp-ctm') {
      await modifyBrowserFingerprint(context);
      await applyCtmUserAgent(context);
    }
    await use(context);
  },

  ctmJourneyPage: async ({ page }, use) => {
    await use(new CtmJourneyPage(page));
  },

  ctmResultsPage: async ({ page }, use) => {
    await use(new CtmResultsPage(page));
  },

  ctmFlow: async ({ brand, testRunTag, ctmJourneyPage, ctmResultsPage }, use) => {
    await use(new CtmToIypFlow(brand, ctmJourneyPage, ctmResultsPage, testRunTag));
  },
});
