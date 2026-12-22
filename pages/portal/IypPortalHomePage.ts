import { expect, type Locator, type Page } from '@playwright/test';
import { TIMEOUTS } from '@config/timeouts';
import { BasePage } from '@pages/BasePage';
import { extractPolicyNumbers } from '@utils/stringUtils';

const IYP_PORTAL_HOME_LOCATORS = {
  pageTitle: 'h1.page_title',
  portalMenu: '#yourpolicymenu',
  menuDropdownToggle: '#yourpolicymenu li.has-dropdown > a[href="#"]',
  profileLink: '#yourpolicymenu ul.dropdown a[href="/YourPolicy/Profile"]',
  logoutLink: '#yourpolicymenu ul.dropdown a[href="/YourPolicy/LogOff"]',
  activePoliciesTab: '#activeSection a[href="#panelActive"]',
  expiredPoliciesTab: '#expiredSection a[href="#panelExpired"]',
  activePoliciesList: 'ul#myactivePoliesUL',
  activePolicyItems: 'ul#myactivePoliesUL > li.accordion-navigation',
  policyTitleLink: 'a.accordion-title',
} as const;

/**
 * Insure Your Paws UK Customer Portal Dashboard (`https://staging-v2.insureyourpaws.co.uk/YourPolicy/YourPolicyHome`).
 * Verifies authenticated portal landing, active/expired policy tabs, visible active policies,
 * and authenticated account menu links (`Profile`, `Logout`).
 */
export class IypPortalHomePage extends BasePage {
  private readonly pageHeading: Locator;
  private readonly portalMenu: Locator;
  private readonly menuDropdownToggle: Locator;
  private readonly profileLink: Locator;
  private readonly logoutLink: Locator;
  private readonly activePoliciesTab: Locator;
  private readonly expiredPoliciesTab: Locator;
  private readonly activePoliciesList: Locator;
  private readonly activePolicyItems: Locator;

  constructor(page: Page) {
    super(page);
    this.pageHeading = page
      .locator(IYP_PORTAL_HOME_LOCATORS.pageTitle)
      .filter({ hasText: /Your Policy/i });
    this.portalMenu = page.locator(IYP_PORTAL_HOME_LOCATORS.portalMenu);
    this.menuDropdownToggle = page.locator(IYP_PORTAL_HOME_LOCATORS.menuDropdownToggle);
    this.profileLink = page.locator(IYP_PORTAL_HOME_LOCATORS.profileLink);
    this.logoutLink = page.locator(IYP_PORTAL_HOME_LOCATORS.logoutLink);
    this.activePoliciesTab = page.locator(IYP_PORTAL_HOME_LOCATORS.activePoliciesTab);
    this.expiredPoliciesTab = page.locator(IYP_PORTAL_HOME_LOCATORS.expiredPoliciesTab);
    this.activePoliciesList = page.locator(IYP_PORTAL_HOME_LOCATORS.activePoliciesList);
    this.activePolicyItems = page.locator(IYP_PORTAL_HOME_LOCATORS.activePolicyItems);
  }

  /**
   * Excludes `BasePage`'s generic `role="progressbar"` matcher because `YourPolicyHome` renders
   * permanent policy coverage meters (`div#active.progress[role="progressbar"]`) for every policy.
   */
  protected override getLoaderLocators(): Locator[] {
    return [];
  }

  /** Asserts that login succeeded and the "Your Policy" dashboard rendered completely. */
  async verifyDashboardLoaded(): Promise<void> {
    await expect(this.page).toHaveURL(/\/YourPolicy\/YourPolicyHome/i, {
      timeout: TIMEOUTS.navigation,
    });
    await this.waitForLoadersToSettle({ appearTimeout: TIMEOUTS.loaderAppearShort });
    await expect(this.pageHeading).toBeVisible({ timeout: TIMEOUTS.paymentUi });
    await expect(this.portalMenu).toBeVisible();
    await expect(this.activePoliciesTab).toBeVisible();
    await expect(this.activePoliciesTab).toHaveAttribute('aria-selected', 'true');
    await expect(this.expiredPoliciesTab).toBeVisible();
    await expect(this.activePoliciesList).toBeVisible();
  }

  /** Reads visible active policy accordion titles and asserts at least one active policy is shown. */
  async verifyAtLeastOneActivePolicyVisible(): Promise<string[]> {
    await expect(this.activePolicyItems.first()).toBeVisible({ timeout: TIMEOUTS.ui });
    const titleTexts = await this.activePolicyItems
      .locator(IYP_PORTAL_HOME_LOCATORS.policyTitleLink)
      .allInnerTexts();
    const policyNumbers = extractPolicyNumbers(titleTexts.join('\n'));

    expect(
      policyNumbers.length,
      `Expected at least 1 active policy number on the Your Policy dashboard, found 0 in: ${titleTexts.join(' | ')}`,
    ).toBeGreaterThan(0);

    return policyNumbers;
  }

  /** Asserts that a specific newly issued policy number is displayed in Active Policies. */
  async verifyPolicyVisible(expectedPolicyNumber: string): Promise<void> {
    const policyNumbers = await this.verifyAtLeastOneActivePolicyVisible();
    expect(
      policyNumbers,
      `Expected policy "${expectedPolicyNumber}" to appear in Active Policies on YourPolicyHome, found: ${policyNumbers.join(', ')}`,
    ).toContain(expectedPolicyNumber);
  }

  /** Opens the authenticated portal Menu dropdown and verifies `Profile` and `Logout` links are visible. */
  async verifyAccountMenuLinksVisible(): Promise<void> {
    await expect(this.menuDropdownToggle).toBeVisible();
    await this.menuDropdownToggle.hover();
    if (!(await this.logoutLink.isVisible().catch(() => false))) {
      await this.menuDropdownToggle.click();
    }
    await expect(this.profileLink).toBeVisible();
    await expect(this.logoutLink).toBeVisible();
  }
}
