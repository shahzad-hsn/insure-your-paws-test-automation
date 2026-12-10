import type { FrameLocator, Locator, Page } from '@playwright/test';
import { TIMEOUTS } from '../config/timeouts';

const MENTION_ME_LOCATORS = {
  modal: '#mmModalReferrerStage1',
  iframe: 'iframe#mmContentReferrerStage1',
  mask: '#mmMaskReferrerStage1',
} as const;

/**
 * Reusable Mention Me referral popup modal shown on post-payment confirmation pages.
 * Designed to dismiss cleanly without ever failing an already-issued policy confirmation.
 */
export class MentionMeModal {
  private readonly modal: Locator;
  private readonly dialog: Locator;
  private readonly frame: FrameLocator;
  private readonly mask: Locator;
  private readonly closeButton: Locator;

  constructor(private readonly page: Page) {
    this.modal = page.locator(MENTION_ME_LOCATORS.modal);
    this.dialog = this.modal.or(page.getByRole('dialog', { name: /Mention Me/i }));
    this.frame = page.frameLocator(MENTION_ME_LOCATORS.iframe);
    this.mask = page.locator(MENTION_ME_LOCATORS.mask);
    this.closeButton = this.frame.getByRole('button', { name: /Close/i }).or(
      page
        .getByRole('dialog', { name: /Mention Me/i })
        .frameLocator('iframe')
        .getByRole('button', { name: /Close/i }),
    );
  }

  /**
   * Watches briefly for the post-checkout Mention Me referral modal and closes it via
   * its iframe Close button, mask click, or Escape key fallback so it never blocks confirmation reads.
   */
  async dismissIfShown(): Promise<void> {
    const appeared = await this.dialog
      .first()
      .waitFor({ state: 'visible', timeout: TIMEOUTS.shortUi })
      .then(() => true)
      .catch(() => false);

    if (!appeared) return;

    const closeBtnReady = await this.closeButton
      .first()
      .waitFor({ state: 'visible', timeout: TIMEOUTS.shortUi })
      .then(() => true)
      .catch(() => false);

    if (closeBtnReady) {
      await this.closeButton
        .first()
        .click()
        .catch(() => undefined);
    } else if (await this.mask.isVisible().catch(() => false)) {
      await this.mask.click({ position: { x: 5, y: 5 } }).catch(() => undefined);
    } else {
      await this.page.keyboard.press('Escape').catch(() => undefined);
    }

    await this.dialog
      .first()
      .waitFor({ state: 'hidden', timeout: TIMEOUTS.shortUi })
      .catch(() => undefined);
  }
}
