import type { StateRule } from "./types.ts";

export const texasRule: StateRule = {
  code: "TX",
  licenseFormat: /^\d{8}$/,
  formatMismatchResult: "fail",
};
