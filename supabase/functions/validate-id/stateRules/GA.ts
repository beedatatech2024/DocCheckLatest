import type { StateRule } from "./types.ts";

export const georgiaRule: StateRule = {
  code: "GA",
  licenseFormat: /^\d{9}$/,
  formatMismatchResult: "review",
};
