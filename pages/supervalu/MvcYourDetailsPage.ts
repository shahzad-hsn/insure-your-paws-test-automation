import { expect, type Locator, type Page } from '@playwright/test';
import { TIMEOUTS } from '@config/timeouts';
import type { UserScenario } from '@typings/testData';
import { formatSlashDate } from '@utils/dates';
import { MvcBasePage } from './MvcBasePage';

const MVC_YOUR_DETAILS_LOCATORS = {
  form: '#CustomerForm',
  firstNameInput: '#Step2_FirstName',
  lastNameInput: '#Step2_LastName',
  mobileInput: '#Step2_Mobile',
  emailInput: '#Step2_Email',
  dobInput: '#Step2_DOB',
  addressSearchInput: '#Step2_SearchEircodeOrAddress',
  addressLine1Input: '#Step2_Address1',
  addressPostCodeInput: '#Step2_PostCode',
  addressSuggestions: '.ui-autocomplete:visible li, .address-list li:visible',
  realRewardsInput: '#Step2_RealRewardNo',
  nextButton: '#btnStep2',

  // Dynamic radio ID templates
  titleRadioId: (titleKey: string) => `title-choice-${titleKey}`,
} as const;

/**
 * SuperValu PetQuote MVC Step 2 — Your Details (`/Quote/Step2`, `#CustomerForm`).
 * Completed once per quote; multi-pet additions skip Step 2 automatically.
 */
export class MvcYourDetailsPage extends MvcBasePage {
  private readonly form: Locator;
  private readonly firstNameInput: Locator;
  private readonly lastNameInput: Locator;
  private readonly mobileInput: Locator;
  private readonly emailInput: Locator;
  private readonly dobInput: Locator;
  private readonly addressSearchInput: Locator;
  private readonly addressSuggestions: Locator;
  private readonly realRewardsInput: Locator;
  private readonly nextButton: Locator;

  constructor(page: Page) {
    super(page);
    this.form = page.locator(MVC_YOUR_DETAILS_LOCATORS.form);
    this.firstNameInput = page.locator(MVC_YOUR_DETAILS_LOCATORS.firstNameInput);
    this.lastNameInput = page.locator(MVC_YOUR_DETAILS_LOCATORS.lastNameInput);
    this.mobileInput = page.locator(MVC_YOUR_DETAILS_LOCATORS.mobileInput);
    this.emailInput = page.locator(MVC_YOUR_DETAILS_LOCATORS.emailInput);
    this.dobInput = page.locator(MVC_YOUR_DETAILS_LOCATORS.dobInput);
    this.addressSearchInput = page.locator(MVC_YOUR_DETAILS_LOCATORS.addressSearchInput);
    this.addressSuggestions = page.locator(MVC_YOUR_DETAILS_LOCATORS.addressSuggestions);
    this.realRewardsInput = page.locator(MVC_YOUR_DETAILS_LOCATORS.realRewardsInput);
    this.nextButton = page.locator(MVC_YOUR_DETAILS_LOCATORS.nextButton);
  }

  /** Verifies `/Quote/Step2` (`#CustomerForm`) is loaded and ready for policyholder input. */
  async verifyLoaded(): Promise<void> {
    await this.waitForLoadersToSettle({ appearTimeout: TIMEOUTS.loaderAppearBrief });
    await expect(this.page).toHaveURL(/\/Quote\/Step2/i);
    await expect(this.form).toBeVisible();
    await expect(this.firstNameInput).toBeVisible();
  }

  /** Fills policyholder title, contact details, DOB, Eircode lookup, marketing, and Real Rewards. */
  async fillCustomerDetails(user: UserScenario): Promise<void> {
    const titleKey = (user.title ?? 'mr').toLowerCase().replace(/[^a-z]/g, '');
    await this.clickStyledRadio(MVC_YOUR_DETAILS_LOCATORS.titleRadioId(titleKey));

    await this.firstNameInput.fill(user.firstName);
    await this.lastNameInput.fill(user.lastName);
    await this.mobileInput.fill(user.mobile);
    await this.emailInput.fill(user.email);

    await this.dobInput.fill(formatSlashDate(user.dob));
    await this.dobInput.press('Tab');

    if (user.eircode) {
      await this.lookupAndSelectAddress(user.eircode);
    }

    await this.clickStyledRadio(user.marketing ? 'MarketPrefYes' : 'MarketPrefNo');

    if (user.realRewardsNumber && (await this.realRewardsInput.isVisible().catch(() => false))) {
      await this.realRewardsInput.fill(user.realRewardsNumber);
    }
  }

  /**
   * Types an Irish Eircode or address query into `#Step2_SearchEircodeOrAddress` and handles
   * both PetQuote lookup outcomes without orphaned race timers:
   * - Exact Eircodes (e.g. `D02 X285`) often auto-populate `#Step2_Address1` / `#Step2_PostCode`
   *   directly without keeping a suggestion dropdown open.
   * - Multi-match queries open a suggestion list; clicking the first suggestion triggers `/LoadAddress`.
   */
  private async lookupAndSelectAddress(eircodeOrQuery: string): Promise<void> {
    await this.dismissCookieConsentIfPresent();
    await this.addressSearchInput.scrollIntoViewIfNeeded();

    // Retry typing once if an async OneTrust cookie modal pops up and steals focus mid-typing
    for (let attempt = 0; attempt < 2; attempt++) {
      await this.dismissCookieConsentIfPresent();
      await this.addressSearchInput.click();
      await this.addressSearchInput.fill('');

      try {
        await this.runWithApiAndLoader(
          async () => {
            await this.addressSearchInput.pressSequentially(eircodeOrQuery, { delay: 25 });
          },
          {
            urlPattern: /SearchAddress/i,
            apiTimeout: TIMEOUTS.ui,
            appearTimeout: 0,
          },
        );
      } catch (error) {
        if (error instanceof Error && /API request failed:/i.test(error.message)) {
          throw error;
        }
      }

      const typedValue = (await this.addressSearchInput.inputValue().catch(() => '')).trim();
      if (typedValue.length > 0) {
        break;
      }
    }

    const resultHandle = await this.page.waitForFunction(
      ({ addr1Sel, postCodeSel, searchSel }) => {
        const hasVisibleDropdown = Array.from(
          document.querySelectorAll<HTMLElement>('.ui-autocomplete li, .address-list li'),
        ).some((el) => el.offsetParent !== null && Boolean(el.textContent?.trim()));
        if (hasVisibleDropdown) {
          return 'dropdown';
        }
        const addr1 = document.querySelector<HTMLInputElement>(addr1Sel)?.value?.trim();
        const postCode = document.querySelector<HTMLInputElement>(postCodeSel)?.value?.trim();
        const searchVal = document.querySelector<HTMLInputElement>(searchSel)?.value?.trim() ?? '';
        if (addr1 || postCode || searchVal.includes(',')) {
          return 'auto-resolved';
        }
        return false;
      },
      {
        addr1Sel: MVC_YOUR_DETAILS_LOCATORS.addressLine1Input,
        postCodeSel: MVC_YOUR_DETAILS_LOCATORS.addressPostCodeInput,
        searchSel: MVC_YOUR_DETAILS_LOCATORS.addressSearchInput,
      },
      { timeout: TIMEOUTS.ui },
    );

    const outcome = await resultHandle.jsonValue();

    if (outcome === 'dropdown') {
      try {
        await this.runWithApiAndLoader(
          async () => {
            await this.addressSuggestions.first().click();
          },
          {
            urlPattern: /LoadAddress/i,
            apiTimeout: TIMEOUTS.ui,
            appearTimeout: 0,
          },
        );
      } catch (error) {
        if (error instanceof Error && /API request failed:/i.test(error.message)) {
          throw error;
        }
      }
    }

    await this.waitForLoadersToSettle({ appearTimeout: TIMEOUTS.loaderAppearBrief });
  }

  /** Submits Step 2 and waits for redirect to Step 3 (`/Quote/Step3`). */
  async submitToCoverStep(): Promise<void> {
    await this.nextButton.scrollIntoViewIfNeeded();
    await expect(this.nextButton).toBeEnabled();
    await this.nextButton.click({ timeout: TIMEOUTS.navigation });
    await this.settlePostNavigation(/\/Quote\/Step3/i);
  }
}
