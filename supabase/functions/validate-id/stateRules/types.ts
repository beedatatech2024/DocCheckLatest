export type SupportedState = "IL" | "GA" | "TX";
export type FormatMismatchResult = "fail" | "review";

export interface StateRule {
  code: Exclude<SupportedState, "IL">;
  licenseFormat: RegExp;
  formatMismatchResult: FormatMismatchResult;
}
