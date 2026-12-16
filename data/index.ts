import iypPetDetails from './iyp/petDetails.json';
import iypQuoteDetails from './iyp/quoteDetails.json';
import iypPersonalDetails from './iyp/personalDetails.json';
import iypPaymentDetails from './iyp/paymentDetails.json';
import iypCardDetails from './iyp/cardDetails.json';

import ctmScenarios from './ctm/scenarios.json';

import petDirectPetDetails from './pet-direct/petDetails.json';
import petDirectQuoteDetails from './pet-direct/quoteDetails.json';
import petDirectPersonalDetails from './pet-direct/personalDetails.json';
import petDirectPaymentDetails from './pet-direct/paymentDetails.json';

import supervaluPetDetails from './supervalu/petDetails.json';
import supervaluCoverDetails from './supervalu/coverDetails.json';
import supervaluPersonalDetails from './supervalu/personalDetails.json';
import supervaluPaymentDetails from './supervalu/paymentDetails.json';

import type {
  CardDetailsData,
  CtmRiskScenarioConfig,
  DirectDebitPaymentData,
  GoCardlessBillingDetails,
  IePaymentDetailsData,
  PersonalDetailsData,
  PetDetailsData,
  PetScenario,
  QuoteDetailsData,
  SuperValuCoverData,
  UkPaymentDetailsData,
  UserScenario,
} from '@typings/testData';

// ---------------------------------------------------------------------------
// Runtime JSON Schema Validators (catch typos/missing fields in raw JSON files)
// ---------------------------------------------------------------------------

const VALID_PET_TYPES = new Set(['cat', 'dog']);
const VALID_BREED_TYPES = new Set(['pedigree', 'cross', 'moggie']);
const VALID_GENDERS = new Set(['male', 'female']);
const VALID_POLICY_STARTS = new Set(['today', 'tomorrow']);
const VALID_SV_TIERS = new Set(['2000', '4000', '6000']);

function assertCondition(condition: unknown, source: string, message: string): asserts condition {
  if (!condition) {
    throw new Error(`Invalid test data in ${source}: ${message}`);
  }
}

function validatePetScenario(raw: unknown, source: string): PetScenario {
  const pet = raw as Record<string, unknown>;
  assertCondition(pet && typeof pet === 'object', source, 'pet must be an object');
  assertCondition(typeof pet.name === 'string' && pet.name.trim(), source, 'missing string "name"');
  assertCondition(
    VALID_PET_TYPES.has(String(pet.type)),
    source,
    `invalid "type" (${String(pet.type)}); expected "cat" | "dog"`,
  );
  assertCondition(
    VALID_BREED_TYPES.has(String(pet.breedType)),
    source,
    `invalid "breedType" (${String(pet.breedType)}); expected "pedigree" | "cross" | "moggie"`,
  );
  assertCondition(
    VALID_GENDERS.has(String(pet.gender)),
    source,
    `invalid "gender" (${String(pet.gender)}); expected "male" | "female"`,
  );
  assertCondition(typeof pet.neutered === 'boolean', source, '"neutered" must be boolean');
  assertCondition(
    VALID_POLICY_STARTS.has(String(pet.policyStart)),
    source,
    `invalid "policyStart" (${String(pet.policyStart)}); expected "today" | "tomorrow"`,
  );
  assertCondition(
    typeof pet.ageYears === 'number' || Boolean(pet.dob),
    source,
    'must provide either numeric "ageYears" or "dob"',
  );
  return pet as unknown as PetScenario;
}

function validatePetDetails(raw: unknown, source: string): PetDetailsData {
  const data = raw as Record<string, unknown>;
  assertCondition(data && typeof data === 'object', source, 'root must be an object');
  const singlePet = validatePetScenario(data.singlePet, `${source}.singlePet`);
  assertCondition(
    Array.isArray(data.multiPets) && data.multiPets.length >= 2,
    source,
    '"multiPets" must contain at least 2 pet entries',
  );
  const multiPets = (data.multiPets as unknown[]).map((pet, i) =>
    validatePetScenario(pet, `${source}.multiPets[${i}]`),
  );
  return { singlePet, multiPets };
}

function validatePersonalDetails(raw: unknown, source: string): PersonalDetailsData {
  const data = raw as Record<string, unknown>;
  const user = data?.policyholder as Record<string, unknown> | undefined;
  assertCondition(user && typeof user === 'object', source, 'missing "policyholder" object');
  for (const key of ['firstName', 'lastName', 'email', 'mobile'] as const) {
    assertCondition(
      typeof user[key] === 'string' && String(user[key]).trim(),
      source,
      `missing policyholder.${key}`,
    );
  }
  const dob = user.dob as Record<string, unknown> | undefined;
  assertCondition(
    dob &&
      typeof dob.day === 'string' &&
      typeof dob.month === 'string' &&
      typeof dob.year === 'string',
    source,
    'missing policyholder.dob { day, month, year }',
  );
  return { policyholder: user as unknown as UserScenario };
}

function validateBillingDetails(raw: unknown, source: string): GoCardlessBillingDetails {
  const billing = raw as Record<string, unknown>;
  assertCondition(
    billing && typeof billing === 'object',
    source,
    'billingDetails must be an object',
  );
  for (const key of ['email', 'addressLine1', 'city', 'postcode'] as const) {
    assertCondition(
      typeof billing[key] === 'string' && String(billing[key]).trim(),
      source,
      `missing billingDetails.${key}`,
    );
  }
  return billing as unknown as GoCardlessBillingDetails;
}

function validateDirectDebit(
  raw: unknown,
  region: 'uk' | 'ie',
  source: string,
): DirectDebitPaymentData {
  const dd = raw as Record<string, unknown>;
  assertCondition(dd && typeof dd === 'object', source, 'directDebit must be an object');
  assertCondition(typeof dd.monthlyPaymentDay === 'string', source, 'missing monthlyPaymentDay');
  assertCondition(typeof dd.sandboxBank === 'string', source, 'missing sandboxBank');
  validateBillingDetails(dd.billingDetails, `${source}.billingDetails`);

  const bank = dd.bankAccount as Record<string, unknown> | undefined;
  assertCondition(bank && typeof bank === 'object', source, 'missing bankAccount');
  if (region === 'uk') {
    assertCondition(
      typeof bank.sortCode === 'string' && typeof bank.accountNumber === 'string',
      source,
      'UK bankAccount requires sortCode and accountNumber',
    );
  } else {
    assertCondition(
      typeof bank.iban === 'string' && bank.iban.trim(),
      source,
      'IE bankAccount requires iban',
    );
  }
  return dd as unknown as DirectDebitPaymentData;
}

function validateUkPaymentDetails(raw: unknown, source: string): UkPaymentDetailsData {
  const data = raw as Record<string, unknown>;
  const directDebit = validateDirectDebit(data?.directDebit, 'uk', `${source}.directDebit`);
  const pbb = data?.payByBank as Record<string, unknown> | undefined;
  assertCondition(pbb && typeof pbb === 'object', source, 'missing payByBank');
  assertCondition(
    typeof pbb.sandboxBank === 'string',
    `${source}.payByBank`,
    'missing sandboxBank',
  );
  validateBillingDetails(pbb.billingDetails, `${source}.payByBank.billingDetails`);
  return { directDebit, payByBank: pbb as unknown as UkPaymentDetailsData['payByBank'] };
}

function validateIePaymentDetails(raw: unknown, source: string): IePaymentDetailsData {
  const data = raw as Record<string, unknown>;
  return {
    directDebit: validateDirectDebit(data?.directDebit, 'ie', `${source}.directDebit`),
  };
}

function validateCardDetails(raw: unknown, source: string): CardDetailsData {
  const card = (raw as Record<string, unknown>)?.validCard as Record<string, unknown> | undefined;
  assertCondition(card && typeof card === 'object', source, 'missing validCard');
  for (const key of ['cardNumber', 'securityCode', 'cardholderName'] as const) {
    assertCondition(
      typeof card[key] === 'string' && String(card[key]).trim(),
      source,
      `missing validCard.${key}`,
    );
  }
  return raw as CardDetailsData;
}

function validateSuperValuCover(raw: unknown, source: string): SuperValuCoverData {
  const data = raw as Record<string, unknown>;
  assertCondition(
    VALID_SV_TIERS.has(String(data?.singlePetVetFeeTier)),
    source,
    'invalid singlePetVetFeeTier; expected "2000" | "4000" | "6000"',
  );
  assertCondition(
    Array.isArray(data?.multiPetVetFeeTiers) &&
      (data.multiPetVetFeeTiers as unknown[]).every((t) => VALID_SV_TIERS.has(String(t))),
    source,
    'invalid multiPetVetFeeTiers; expected array of "2000" | "4000" | "6000"',
  );
  return data as unknown as SuperValuCoverData;
}

function validateCtmScenarios(
  raw: unknown,
  source: string,
): { singlePet: CtmRiskScenarioConfig; multiPets: CtmRiskScenarioConfig } {
  const data = raw as Record<string, unknown>;
  for (const key of ['singlePet', 'multiPets'] as const) {
    const scenario = data?.[key] as Record<string, unknown> | undefined;
    assertCondition(
      scenario && typeof scenario.riskScenarioName === 'string' && Array.isArray(scenario.petNames),
      `${source}.${key}`,
      'requires riskScenarioName (string) and petNames (string[])',
    );
    if (scenario.additionalPets !== undefined) {
      assertCondition(
        Array.isArray(scenario.additionalPets),
        `${source}.${key}.additionalPets`,
        'must be an array of pet scenarios',
      );
      (scenario.additionalPets as unknown[]).forEach((pet, i) =>
        validatePetScenario(pet, `${source}.${key}.additionalPets[${i}]`),
      );
    }
  }
  return data as { singlePet: CtmRiskScenarioConfig; multiPets: CtmRiskScenarioConfig };
}

// ---------------------------------------------------------------------------
// Validated Brand Data Bundles
// ---------------------------------------------------------------------------

export const iypData = {
  pets: validatePetDetails(iypPetDetails, 'data/iyp/petDetails.json'),
  quotes: iypQuoteDetails as QuoteDetailsData,
  personal: validatePersonalDetails(iypPersonalDetails, 'data/iyp/personalDetails.json'),
  payment: validateUkPaymentDetails(iypPaymentDetails, 'data/iyp/paymentDetails.json'),
  card: validateCardDetails(iypCardDetails, 'data/iyp/cardDetails.json'),
};

export const ctmData = {
  scenarios: validateCtmScenarios(ctmScenarios, 'data/ctm/scenarios.json'),
  personal: iypData.personal,
  payment: iypData.payment,
};

export const petDirectData = {
  pets: validatePetDetails(petDirectPetDetails, 'data/pet-direct/petDetails.json'),
  quotes: petDirectQuoteDetails as QuoteDetailsData,
  personal: validatePersonalDetails(
    petDirectPersonalDetails,
    'data/pet-direct/personalDetails.json',
  ),
  payment: validateIePaymentDetails(petDirectPaymentDetails, 'data/pet-direct/paymentDetails.json'),
};

export const supervaluData = {
  pets: validatePetDetails(supervaluPetDetails, 'data/supervalu/petDetails.json'),
  cover: validateSuperValuCover(supervaluCoverDetails, 'data/supervalu/coverDetails.json'),
  personal: validatePersonalDetails(
    supervaluPersonalDetails,
    'data/supervalu/personalDetails.json',
  ),
  payment: validateIePaymentDetails(supervaluPaymentDetails, 'data/supervalu/paymentDetails.json'),
};
