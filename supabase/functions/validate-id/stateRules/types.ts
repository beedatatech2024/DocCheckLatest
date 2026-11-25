export type SupportedState = "IL" | "GA" | "TX";
export type FormatMismatchResult = "fail" | "review";

export interface StateRule {
  code: Exclude<SupportedState, "IL">;
  iin: string;
  licenseFormat: RegExp;
  formatMismatchResult: FormatMismatchResult;
  unreadableBarcodeResult: "fail" | "review";
  unreadableBarcodeReason: string;
  compareLimitedTerm: boolean;
  compareRealId: boolean;
  sourceNotes: string[];
}
