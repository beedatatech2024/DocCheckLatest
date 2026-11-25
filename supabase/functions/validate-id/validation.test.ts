import { validateInput, type ValidationInput } from "./validation.ts";

const consistentCase: ValidationInput = {
  verificationScope: "both",
  portraitStats: { meanR: 205, meanG: 150, meanB: 120, warmFraction: 1, rMinusB: 85 },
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

Deno.test("photo color checks behave per thresholds", () => {
  const warm = validateInput({ ...consistentCase, verificationScope: "front" }, new Date("2024-01-01T00:00:00.000Z"));
  const portraitCheck = warm.checks.find((check) => check.id === "portrait_color");
  if (portraitCheck?.result !== "pass") throw new Error(`Expected portrait pass, got ${portraitCheck?.result}`);

  const teal = validateInput({ ...consistentCase, verificationScope: "front", portraitStats: { meanR: 65, meanG: 138, meanB: 136, warmFraction: 0, rMinusB: -71 } }, new Date("2024-01-01T00:00:00.000Z"));
  const tealCheck = teal.checks.find((check) => check.id === "portrait_color");
  if (tealCheck?.result !== "fail") throw new Error(`Expected portrait fail, got ${tealCheck?.result}`);
  if (!tealCheck.detail.includes("cyan/teal cast")) throw new Error("Expected cyan/teal reason");

  const mixed = validateInput({ ...consistentCase, verificationScope: "front", portraitStats: { meanR: 135, meanG: 144, meanB: 128, warmFraction: 0.5, rMinusB: 7 } }, new Date("2024-01-01T00:00:00.000Z"));
  const mixedCheck = mixed.checks.find((check) => check.id === "portrait_color");
  if (mixedCheck?.result !== "skipped") throw new Error(`Expected portrait review, got ${mixedCheck?.result}`);

  const noPhoto = validateInput({ ...consistentCase, verificationScope: "front", portraitStats: undefined, ghostStats: undefined }, new Date("2024-01-01T00:00:00.000Z"));
  const skippedCheck = noPhoto.checks.find((check) => check.id === "portrait_color");
  if (skippedCheck?.result !== "skipped") throw new Error(`Expected portrait skipped, got ${skippedCheck?.result}`);

  const ghostClose = validateInput({ ...consistentCase, verificationScope: "front", ghostStats: { meanR: 190, meanG: 145, meanB: 118, warmFraction: 0.85, rMinusB: 72 } }, new Date("2024-01-01T00:00:00.000Z"));
  const ghostPass = ghostClose.checks.find((check) => check.id === "ghost_portrait_color");
  if (ghostPass?.result !== "pass") throw new Error(`Expected ghost pass, got ${ghostPass?.result}`);

  const ghostFar = validateInput({ ...consistentCase, verificationScope: "front", ghostStats: { meanR: 70, meanG: 140, meanB: 138, warmFraction: 0.1, rMinusB: -68 } }, new Date("2024-01-01T00:00:00.000Z"));
  const ghostReview = ghostFar.checks.find((check) => check.id === "ghost_portrait_color");
  if (ghostReview?.result !== "skipped") throw new Error(`Expected ghost review, got ${ghostReview?.result}`);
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
