import type {
  BluePaymentsCardForm,
  GoCardlessDropin,
  GoCardlessLaunchResult,
  MentionMeModal,
} from '@components';
import type { AnnualPaymentMethod, PaymentFrequency } from '@typings/domain';
import type {
  Address,
  CardPaymentDetails,
  PetScenario,
  QuoteScenario,
  UserScenario,
} from '@typings/testData';

export type { AnnualPaymentMethod, PaymentFrequency };

/** Shared contract for brand marketing homepages (`IypHomePage`, `PetDirectHomePage`). */
export interface IHomePage {
  goto(entryPath?: string): Promise<void>;
  clickStartQuote(): Promise<void>;
}

/** Shared contract for Step 1 Pet Details pages (`IypPetDetailsPage`, `PetDirectPetDetailsPage`). */
export interface IPetDetailsPage {
  verifyLoaded(): Promise<void>;
  fillPetDetails(pet: PetScenario, petIndex?: number): Promise<void>;
  clickAddPet(expectedNewPetIndex: number): Promise<void>;
  findAndSelectAddress(postcode: string, option?: string | RegExp | number): Promise<void>;
  fillManualAddress(address: Address): Promise<void>;
  submitAndProceedToQuote(): Promise<void>;
}

/** Shared contract for Step 2 Quote / Cover pages (`IypQuotePage`, `PetDirectQuotePage`). */
export interface IQuotePage {
  verifyLoaded(petNames?: string[]): Promise<void>;
  getMonthlyTotalText(): Promise<string>;
  customisePetQuote(quote: QuoteScenario, petIndex?: number, petName?: string): Promise<void>;
  proceedToSummary(): Promise<void>;
}

/** Shared contract for Step 3 Summary & Owner pages (`IypSummaryPage`, `PetDirectSummaryPage`). */
export interface ISummaryPage {
  verifyLoaded(petNames?: string[]): Promise<void>;
  verifyPetsInSummary(petNames: string[]): Promise<void>;
  getTotalMonthlyPriceText(): Promise<string>;
  fillOwnerDetails(user: UserScenario): Promise<void>;
  verifyAndCompletePrefilledOwnerDetails(user: UserScenario): Promise<void>;
  proceedToPayment(): Promise<void>;
}

/** Shared contract for Step 4 Payment pages (`IypPaymentPage`, `PetDirectPaymentPage`). */
export interface IPaymentPage {
  readonly goCardless: GoCardlessDropin;
  readonly cardForm: BluePaymentsCardForm;
  readonly mentionMe: MentionMeModal;
  dismissCookieConsentIfPresent(): Promise<void>;
  verifyLoaded(): Promise<void>;
  getFrequencyPriceText(frequency: PaymentFrequency): Promise<string>;
  selectFrequency(frequency: PaymentFrequency): Promise<void>;
  selectMonthlyPaymentDate(option?: string | RegExp | number): Promise<string>;
  verifyMonthlyScheduleMatches(monthlyPrice: string): Promise<void>;
  selectAnnualMethod(method: AnnualPaymentMethod): Promise<void>;
  fillAndSubmitCardPayment(card: CardPaymentDetails): Promise<string>;
  launchDirectDebitDropin(frequency: PaymentFrequency): Promise<GoCardlessLaunchResult>;
  launchPayByBankDropin(): Promise<GoCardlessLaunchResult>;
  verifyPolicyIssuedSuccess(expectedPetCount?: number): Promise<string[]>;
}
