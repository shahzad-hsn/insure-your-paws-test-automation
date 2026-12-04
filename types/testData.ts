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
  firstName: string;
  lastName: string;
  email: string;
  mobile: string;
  dob: DateParts;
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
  sortCode: string;
  accountNumber: string;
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

export interface PaymentDetailsData {
  directDebit: DirectDebitPaymentData;
  payByBank: PayByBankPaymentData;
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
