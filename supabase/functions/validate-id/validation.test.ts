import { validateInput, type ValidationInput } from "./validation.ts";

const consistentCase: ValidationInput = {
  verificationScope: "both",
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
  heightInches: "68",
  weightPounds: "170",
  backLicenseNumber: "S35210092688",
  backFormSeriesCode: "ILSORL01",
  backRevDate: "01/01/2020",
  backDateOfBirth: "03/26/1992",
  backClassDescription: "Single Veh GVWR 16000 or Less Except Cycles",
  backEndorsements: "NONE",
  backRestrictions: "NONE",
  barcodeText: "DAQS35210092688\nDBB03261992\nDCSSIDDU MAGADI\nDACVENKATA\nDBA03262024\nDBD04012020\nDCAD\nDAJIL",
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

Deno.test("consistent sample passes every validation check", () => {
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

Deno.test("back-only mode reviews standalone back data", () => {
  const result = validateInput({ ...consistentCase, verificationScope: "back", barcodeText: "" }, new Date("2024-01-01T00:00:00.000Z"));
  if (result.status !== "review") throw new Error(`Expected review, got ${result.status}`);
  if (result.checks.some((check) => check.group === "front")) throw new Error("Front checks leaked into back-only mode");
  for (const check of result.checks) {
    if (check.group !== "barcode" && check.result === "fail") throw new Error(`${check.id} should not fail`);
  }
});

Deno.test("back-only mode fails on invalid back data", () => {
  const result = validateInput({ ...consistentCase, verificationScope: "back", backLicenseNumber: "12345", backRevDate: "01/01/2030", barcodeText: "" }, new Date("2024-01-01T00:00:00.000Z"));
  if (result.status !== "failed") throw new Error(`Expected failed, got ${result.status}`);
});

Deno.test("each consistency check identifies the incorrect sample", () => {
  const result = validateInput(inconsistentCase, new Date("2024-01-01T00:00:00.000Z"));
  if (result.status !== "failed") throw new Error(`Expected failed, got ${result.status}`);
  for (const id of ["first_letter", "name_code", "birth_sex_code", "secretary_of_state", "dd_prefix"]) {
    if (checkResult(inconsistentCase, id) !== "fail") throw new Error(`${id} should fail`);
  }
  if (checkResult(inconsistentCase, "license_format") !== "pass") throw new Error("format should pass");
  if (checkResult(inconsistentCase, "date_logic") !== "pass") throw new Error("date logic should pass");
  if (checkResult(inconsistentCase, "basic_plausibility") !== "pass") throw new Error("basic plausibility should pass");
});
