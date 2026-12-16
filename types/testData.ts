import type { SuperValuVetFeeTier } from './domain';

export type PetType = 'cat' | 'dog';
export type BreedType = 'pedigree' | 'cross' | 'moggie';
export type PetGender = 'male' | 'female';
export type PolicyStart = 'today' | 'tomorrow';
export type OptionalExtraName = 'Find My Pet' | 'Saying Goodbye' | 'Away From Home';

export interface DateParts {
  day: string;
  month: string;
  year: string;
}

export interface Address {
  line1: string;
  line2?: string;
  town: string;
  county?: string;
  postcode: string;
}

export interface PetScenario {
  name: string;
  type: PetType;
  breedType: BreedType;
  breed?: string;
  gender: PetGender;
  amount?: string;
  /** Used by PetQuote MVC (SuperValu IE) Purchase Value dropdown, e.g. "€250 - €499". */
  valueRangeLabel?: string;
  didntPay?: boolean;
  neutered: boolean;
  postcode?: string;
  ageYears?: number;
  dob?: DateParts;
  policyStart: PolicyStart;
  address?: Address;
}

export interface PetDetailsData {
  singlePet: PetScenario;
  multiPets: PetScenario[];
}

export interface QuoteScenario {
  vetFees?: string;
  excess?: string;
  billShare?: string;
  optionalExtras?: OptionalExtraName[];
}

export interface QuoteDetailsData {
  singlePetQuote: QuoteScenario;
  multiPetQuotes: QuoteScenario[];
}

export interface UserScenario {
  title?: string;
  firstName: string;
  lastName: string;
  email: string;
  mobile: string;
  dob: DateParts;
  eircode?: string;
  realRewardsNumber?: string;
  marketing?: boolean;
}

export interface PersonalDetailsData {
  policyholder: UserScenario;
}

export interface GoCardlessBillingDetails {
  email: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  postcode: string;
  country?: string;
}

export interface BankAccountDetails {
  sortCode?: string;
  accountNumber?: string;
  /** Used by SEPA / Ireland Direct Debit mandates (e.g. DE89370400440532013000). */
  iban?: string;
}

export interface DirectDebitPaymentData {
  monthlyPaymentDay: string;
  sandboxBank: string;
  billingDetails: GoCardlessBillingDetails;
  bankAccount: BankAccountDetails;
}

export interface PayByBankPaymentData {
  sandboxBank: string;
  billingDetails: GoCardlessBillingDetails;
}

/** UK brands (IYP Direct & IYP via CTM) support Direct Debit + Annual Pay by Bank. */
export interface UkPaymentDetailsData {
  directDebit: DirectDebitPaymentData;
  payByBank: PayByBankPaymentData;
}

/** Ireland brands (Pet Direct IE & SuperValu IE) support SEPA Direct Debit. */
export interface IePaymentDetailsData {
  directDebit: DirectDebitPaymentData;
}

export interface CardPaymentDetails {
  cardNumber: string;
  securityCode: string;
  cardholderName: string;
  expiry?: string;
  expiryMonthsAhead?: number;
}

export interface CardDetailsData {
  validCard: CardPaymentDetails;
}

export interface SuperValuCoverData {
  /** Vet fee tier IDs on Step 3 ("2000" | "4000" | "6000"). */
  singlePetVetFeeTier: SuperValuVetFeeTier;
  multiPetVetFeeTiers: SuperValuVetFeeTier[];
}

export interface CtmRiskScenarioConfig {
  riskScenarioName: string;
  petNames: string[];
  additionalPets?: PetScenario[];
}
