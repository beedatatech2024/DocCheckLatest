import { georgiaRule } from "./GA.ts";
import { texasRule } from "./TX.ts";
import type { StateRule, SupportedState } from "./types.ts";

export const stateRules: Partial<Record<SupportedState, StateRule>> = {
  GA: georgiaRule,
  TX: texasRule,
};

export function getStateRule(state: SupportedState): StateRule | null {
  return stateRules[state] ?? null;
}
