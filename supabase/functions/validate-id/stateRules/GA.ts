import type { StateRule } from "./types.ts";

// Sources:
// https://dds.georgia.gov/document/document/barcode-sheet-printed-after-october-2012pdf/download
// https://online.dds.ga.gov/ddsgeorgiagov/docs/ddsstore/brochure-barcode_explanation.pdf
export const georgiaRule: StateRule = {
  code: "GA",
  iin: "636055",
  licenseFormat: /^\d{9}$/,
  formatMismatchResult: "review",
  unreadableBarcodeResult: "review",
  unreadableBarcodeReason: "Older Georgia cards may use an encrypted barcode.",
  compareLimitedTerm: true,
  compareRealId: true,
  sourceNotes: ["Older Georgia cards may use an encrypted barcode."],
};
