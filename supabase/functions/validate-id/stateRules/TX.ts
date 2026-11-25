import type { StateRule } from "./types.ts";

// Sources:
// https://www.dps.texas.gov
// https://www.dps.texas.gov/section/service/newly-redesigned-texas-dlid-cards
export const texasRule: StateRule = {
  code: "TX",
  iin: "636015",
  licenseFormat: /^\d{8}$/,
  formatMismatchResult: "fail",
  unreadableBarcodeResult: "fail",
  unreadableBarcodeReason: "The barcode could not be read as standard AAMVA data.",
  compareLimitedTerm: false,
  compareRealId: false,
  sourceNotes: [],
};
