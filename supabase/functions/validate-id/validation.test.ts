import { validateInput, type ValidationInput } from "./validation.ts";

const consistentCase: ValidationInput = {
  issuingState: "IL",
  verificationScope: "both",
  barcodeText: "",
  lastName: "SIDDU MAGADI",
  firstName: "VENKATA",
  licenseNumber: "S352-1009-2688",
  dateOfBirth: "1992-03-26",
  sex: "F",
  issueDate: "2020-04-01",
  expirationDate: "2024-03-26",
  documentDiscriminator: "20200401-IL-01",
  secretaryOfState: "Jesse White",
  licenseClass: "D",
  frontEndorsements: "NONE",
  frontRestrictions: "NONE",
  limitedTerm: false,
  realId: false,
  heightInches: "68",
  weightPounds: "170",
  backLicenseNumber: "S35210092688",
  backFormSeriesCode: "ILSORL01",
  backRevDate: "01/01/2020",
  backDateOfBirth: "03/26/1992",
  backClassDescription: "Single Veh GVWR 16000 or Less Except Cycles",
  backEndorsements: "NONE",
  backRestrictions: "NONE",
};

const inconsistentCase: ValidationInput = {
  ...consistentCase,
  licenseNumber: "A123-1000-0000",
  documentDiscriminator: "20190101-IL-01",
  secretaryOfState: "Alexi Giannoulias",
};

function checkResult(input: ValidationInput, id: string): string {
  const check = validateInput(input, new Date("2024-01-01T00:00:00.000Z")).checks.find((item) => item.id === id);
  if (!check) throw new Error(`Missing check: ${id}`);
  return check.result;
}

Deno.test("consistent sample passes every printed-field check", () => {
  const result = validateInput(consistentCase, new Date("2024-01-01T00:00:00.000Z"));
  if (result.status !== "passed") throw new Error(`Expected passed, got ${result.status}`);
  for (const check of result.checks) {
    if (check.result !== "pass") throw new Error(`${check.id} did not pass`);
  }
});

Deno.test("front-only mode passes on front checks alone", () => {
  const result = validateInput({ ...consistentCase, verificationScope: "front" }, new Date("2024-01-01T00:00:00.000Z"));
  if (result.status !== "passed") throw new Error(`Expected passed, got ${result.status}`);
  if (result.checks.some((check) => check.group !== "front")) throw new Error("Non-front checks leaked into front-only mode");
});

Deno.test("back-only mode passes standalone back data", () => {
  const result = validateInput({ ...consistentCase, verificationScope: "back" }, new Date("2024-01-01T00:00:00.000Z"));
  if (result.status !== "passed") throw new Error(`Expected passed, got ${result.status}`);
  if (result.checks.some((check) => check.group === "front")) throw new Error("Front checks leaked into back-only mode");
});

Deno.test("back-only mode fails on invalid back data", () => {
  const result = validateInput({ ...consistentCase, verificationScope: "back", backLicenseNumber: "12345", backRevDate: "01/01/2030" }, new Date("2024-01-01T00:00:00.000Z"));
  if (result.status !== "failed") throw new Error(`Expected failed, got ${result.status}`);
});

Deno.test("each Illinois consistency check identifies the incorrect sample", () => {
  const result = validateInput(inconsistentCase, new Date("2024-01-01T00:00:00.000Z"));
  if (result.status !== "failed") throw new Error(`Expected failed, got ${result.status}`);
  for (const id of ["first_letter", "name_code", "birth_sex_code", "secretary_of_state", "dd_prefix"]) {
    if (checkResult(inconsistentCase, id) !== "fail") throw new Error(`${id} should fail`);
  }
  if (checkResult(inconsistentCase, "license_format") !== "pass") throw new Error("format should pass");
  if (checkResult(inconsistentCase, "date_logic") !== "pass") throw new Error("date logic should pass");
  if (checkResult(inconsistentCase, "basic_plausibility") !== "pass") throw new Error("basic plausibility should pass");
});

const gaCase: ValidationInput = {
  ...consistentCase,
  issuingState: "GA",
  licenseNumber: "123456789",
  documentDiscriminator: "",
  secretaryOfState: "",
  backLicenseNumber: "123456789",
  backFormSeriesCode: "GASORL01",
  backClassDescription: "Class C",
};

const txCase: ValidationInput = {
  ...gaCase,
  issuingState: "TX",
  licenseNumber: "12345678",
  backLicenseNumber: "12345678",
  txDirectorName: "",
  txStarColor: "black",
  documentDiscriminator: "",
  secretaryOfState: "",
};

function checkResultFor(input: ValidationInput, id: string): { result: string; detail: string } {
  const check = validateInput(input, new Date("2024-01-01T00:00:00.000Z")).checks.find((item) => item.id === id);
  if (!check) throw new Error(`Missing check: ${id}`);
  return { result: check.result, detail: check.detail };
}

Deno.test("Georgia uses its nine-digit format and no Illinois-only checks", () => {
  const result = validateInput(gaCase, new Date("2024-01-01T00:00:00.000Z"));
  if (checkResult(gaCase, "license_format") !== "pass") throw new Error("GA format should pass");
  if (checkResult(gaCase, "number_rules") !== "skipped") throw new Error("GA number rules should be skipped");
  if (result.checks.some((check) => check.id === "secretary_of_state" || check.id === "dd_prefix")) throw new Error("Illinois-only checks should not run for GA");
});

Deno.test("Georgia wrong digit count reviews instead of failing", () => {
  const input = { ...gaCase, licenseNumber: "12345", backLicenseNumber: "12345" };
  const result = validateInput(input, new Date("2024-01-01T00:00:00.000Z"));
  if (checkResult(input, "license_format") !== "skipped") throw new Error("GA format mismatch should review");
  if (result.status !== "review") throw new Error(`Expected review, got ${result.status}`);
});

Deno.test("Texas uses its eight-digit format and no Illinois-only checks", () => {
  const result = validateInput(txCase, new Date("2024-01-01T00:00:00.000Z"));
  if (checkResult(txCase, "license_format") !== "pass") throw new Error("TX format should pass");
  if (checkResult(txCase, "number_rules") !== "skipped") throw new Error("TX number rules should be skipped");
  if (result.checks.some((check) => check.id === "secretary_of_state" || check.id === "dd_prefix")) throw new Error("Illinois-only checks should not run for TX");
});

Deno.test("Texas wrong digit count fails", () => {
  const input = { ...txCase, licenseNumber: "123456789", backLicenseNumber: "123456789" };
  if (checkResult(input, "license_format") !== "fail") throw new Error("TX format mismatch should fail");
});

Deno.test("Texas standard card passes all Texas checks", () => {
  const result = validateInput(txCase, new Date("2024-01-01T00:00:00.000Z"));
  for (const id of ["tx_expiration", "tx_director", "tx_star", "tx_dd_length", "tx_photo"]) {
    if (checkResult(txCase, id) === "fail") throw new Error(`${id} should not fail on a standard card`);
  }
  if (checkResult(txCase, "tx_photo") !== "skipped") throw new Error("TX photo check should be skipped");
  if (result.status !== "passed") throw new Error(`Expected passed, got ${result.status}`);
});

Deno.test("Texas expiry not on birthday reviews", () => {
  const input = { ...txCase, expirationDate: "2026-04-01" };
  if (checkResultFor(input, "tx_expiration").result !== "review") throw new Error("Non-birthday expiry should review");
});

Deno.test("Texas 12-year expiry span reviews", () => {
  const input = { ...txCase, expirationDate: "2032-03-26" };
  const outcome = checkResultFor(input, "tx_expiration");
  if (outcome.result !== "review") throw new Error("12-year span should review");
  if (!outcome.detail.includes("A new Texas license expires about 8 years out")) throw new Error("Expected span reason text");
});

Deno.test("Texas McCraw on a 2025-03-01 issue date fails", () => {
  const input = { ...txCase, issueDate: "2025-03-01", txDirectorName: "Steven C. McCraw" };
  if (checkResultFor(input, "tx_director").result !== "fail") throw new Error("McCraw in 2025 should fail");
});

Deno.test("Texas Martin on a 2025-03-01 issue date passes", () => {
  const input = { ...txCase, issueDate: "2025-03-01", txDirectorName: "Freeman F. Martin" };
  if (checkResultFor(input, "tx_director").result !== "pass") throw new Error("Martin in 2025 should pass");
});

Deno.test("Texas gold star after redesign reviews", () => {
  const input = { ...txCase, issueDate: "2025-09-01", txStarColor: "gold" };
  if (checkResultFor(input, "tx_star").result !== "review") throw new Error("Gold star after redesign should review");
});

Deno.test("Texas director omitted is skipped", () => {
  if (checkResultFor(txCase, "tx_director").result !== "skipped") throw new Error("Omitted director should be skipped");
});

Deno.test("Texas DD length stays skipped while unconfigured", () => {
  const outcome = checkResultFor(txCase, "tx_dd_length");
  if (outcome.result !== "skipped") throw new Error("DD length should be skipped");
  if (!outcome.detail.includes("confirm on real cards first")) throw new Error("Expected DD-length skip reason");
});

Deno.test("no barcode means low coverage", () => {
  const result = validateInput(txCase, new Date("2024-01-01T00:00:00.000Z"));
  if (result.coverage !== "low") throw new Error(`Expected low coverage, got ${result.coverage}`);
});

Deno.test("matching barcode issuer gives high coverage", () => {
  const input = { ...txCase, barcodeText: "@\n\u001e\rANSI 636015020001DL00410290ZV03200028DLDAQT64235789" };
  const result = validateInput(input, new Date("2024-01-01T00:00:00.000Z"));
  if (checkResultFor(input, "barcode_iin").result !== "pass") throw new Error("TX IIN 636015 should pass for Texas");
  if (result.coverage !== "high") throw new Error(`Expected high coverage, got ${result.coverage}`);
});

Deno.test("barcode issuer from another state fails with exact message", () => {
  const input = { ...txCase, barcodeText: "@\n\u001e\rANSI 636055020001DL00410290ZV03200028DLDAQT64235789" };
  const outcome = checkResultFor(input, "barcode_iin");
  if (outcome.result !== "fail") throw new Error("GA IIN 636055 should fail for Texas");
  if (outcome.detail !== "Barcode issuer does not match selected state.") throw new Error(`Unexpected detail: ${outcome.detail}`);
  const result = validateInput(input, new Date("2024-01-01T00:00:00.000Z"));
  if (result.status !== "failed") throw new Error(`Expected failed, got ${result.status}`);
  if (result.coverage !== "medium") throw new Error(`Expected medium coverage, got ${result.coverage}`);
});

Deno.test("unknown IIN is skipped and keeps coverage low", () => {
  const input = { ...txCase, barcodeText: "@\n\u001e\rANSI 636999020001DL00410290DLDAQT64235789" };
  const outcome = checkResultFor(input, "barcode_iin");
  if (outcome.result !== "skipped") throw new Error("Unknown IIN should be skipped");
  const result = validateInput(input, new Date("2024-01-01T00:00:00.000Z"));
  if (result.coverage !== "low") throw new Error(`Expected low coverage, got ${result.coverage}`);
});

Deno.test("non-IL jurisdictions use a permissive format and review mismatches", () => {
  const input: ValidationInput = { ...txCase, issuingState: "CA", licenseNumber: "X", backLicenseNumber: "X", documentDiscriminator: "", secretaryOfState: "" };
  if (checkResultFor(input, "license_format").result !== "skipped") throw new Error("CA format mismatch should review");
});
