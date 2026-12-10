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
  IePaymentDetailsData,
  PersonalDetailsData,
  PetDetailsData,
  QuoteDetailsData,
  SuperValuCoverData,
  UkPaymentDetailsData,
} from '../types/testData';

export const iypData = {
  pets: iypPetDetails as PetDetailsData,
  quotes: iypQuoteDetails as QuoteDetailsData,
  personal: iypPersonalDetails as PersonalDetailsData,
  payment: iypPaymentDetails as UkPaymentDetailsData,
  card: iypCardDetails as CardDetailsData,
};

export const ctmData = {
  scenarios: ctmScenarios as {
    singlePet: CtmRiskScenarioConfig;
    multiPets: CtmRiskScenarioConfig;
  },
  personal: iypPersonalDetails as PersonalDetailsData,
  payment: iypPaymentDetails as UkPaymentDetailsData,
};

export const petDirectData = {
  pets: petDirectPetDetails as PetDetailsData,
  quotes: petDirectQuoteDetails as QuoteDetailsData,
  personal: petDirectPersonalDetails as PersonalDetailsData,
  payment: petDirectPaymentDetails as IePaymentDetailsData,
};

export const supervaluData = {
  pets: supervaluPetDetails as PetDetailsData,
  cover: supervaluCoverDetails as SuperValuCoverData,
  personal: supervaluPersonalDetails as PersonalDetailsData,
  payment: supervaluPaymentDetails as IePaymentDetailsData,
};
