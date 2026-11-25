import { georgiaRule } from "./GA.ts";
import { texasRule } from "./texasRule.ts";
import type { StateRule, SupportedState } from "./types.ts";

export type { StateRule, SupportedState } from "./types.ts";

// License number formats differ by state. Until a state-specific module is
// configured, use a permissive alphanumeric format and review any mismatch
// instead of failing.
function genericRule(code: Exclude<SupportedState, "IL">): StateRule {
  return {
    code,
    licenseFormat: /^[A-Z0-9]{4,14}$/,
    formatMismatchResult: "review",
  };
}

const stateRules: Partial<Record<SupportedState, StateRule>> = {
  GA: georgiaRule,
  TX: texasRule,
};

export function getStateRule(state: SupportedState): StateRule | null {
  if (state === "IL") return null;
  return stateRules[state] ?? genericRule(state);
}
