/*
 * ISO Issuer Identification Numbers (IIN) for U.S. jurisdictions, per the AAMVA
 * IIN table. The first six digits of an AAMVA barcode compliance header identify
 * the issuing jurisdiction.
 *
 * Source: https://www.aamva.org/identity/issuer-identification-numbers-(iin)
 * (archived table: https://web.archive.org/web/20170901150136/https://www.aamva.org/IIN-and-RID)
 */

import type { SupportedState } from "./types.ts";

export const iinToState: Record<string, SupportedState> = {
  "636000": "VA",
  "636001": "NY",
  "636002": "MA",
  "636003": "MD",
  "636004": "NC",
  "636005": "SC",
  "636006": "CT",
  "636007": "LA",
  "636008": "MT",
  "636009": "NM",
  "636010": "FL",
  "636011": "DE",
  "636014": "CA",
  "636015": "TX",
  "636018": "IA",
  "636020": "CO",
  "636021": "AR",
  "636022": "KS",
  "636023": "OH",
  "636024": "VT",
  "636025": "PA",
  "636026": "AZ",
  "636029": "OR",
  "636030": "MO",
  "636031": "WI",
  "636032": "MI",
  "636033": "AL",
  "636034": "ND",
  "636035": "IL",
  "636036": "NJ",
  "636037": "IN",
  "636038": "MN",
  "636039": "NH",
  "636040": "UT",
  "636041": "ME",
  "636042": "SD",
  "636043": "DC",
  "636045": "WA",
  "636046": "KY",
  "636047": "HI",
  "636049": "NV",
  "636050": "ID",
  "636051": "MS",
  "636052": "RI",
  "636053": "TN",
  "636054": "NE",
  "636055": "GA",
  "636058": "OK",
  "636059": "AK",
  "636060": "WY",
  "636061": "WV",
};

export function stateForIin(iin: string): SupportedState | null {
  return iinToState[iin] ?? null;
}
