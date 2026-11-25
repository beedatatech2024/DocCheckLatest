import { z } from "npm:zod@3.25.76";
import { checkLicenseNumber, expectedNameCode, LICENSE_RE } from "./ilLicense.ts";
import { getStateRule, type StateRule, type SupportedState } from "./stateRules/index.ts";
import { stateForIin } from "./stateRules/iin.ts";
import { texasDirectorCheck, texasDdLengthCheck, texasExpiryCheck, texasPhotoCheck, texasStarCheck } from "./stateRules/TX.ts";

const stateCodes: [SupportedState, ...SupportedState[]] = [
  "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "DC", "FL",
  "GA", "HI", "IA", "ID", "IL", "IN", "KS", "KY", "LA", "ME",
  "MD", "MA", "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NH",
  "NJ", "NM", "NY", "NC", "ND", "OH", "OK", "OR", "PA", "RI",
  "SC", "SD", "TN", "TX", "UT", "VT", "VA", "WA", "WV", "WI",
  "WY",
];

export const validationConfig = {
  minimumAgeAtIssue: 15,
  heightInches: { min: 36, max: 96 },
  weightPounds: { min: 50, max: 500 },
  secretaryOfState: [
    { name: "Jesse White", from: "2000-01-01", through: "2023-01-08" },
    { name: "Alexi Giannoulias", from: "2023-01-09", through: null },
  ],
  classDescriptions: {
    D: "Single Veh GVWR 16000 or Less Except Cycles",
    A: "Any combination of vehicles with a GVWR over 26000 pounds",
    B: "Any single vehicle with a GVWR over 26000 pounds",
    C: "Any single vehicle with a GVWR of 16001 through 26000 pounds",
    M: "Motorcycle",
  },
} as const;

const optionalText = z.string().trim().max(120).optional().default("");
const optionalShortText = z.string().trim().max(40).optional().default("");

const baseInputSchema = z.object({
  issuingState: z.enum(stateCodes).default("IL"),
  verificationScope: z.enum(["front", "back", "both"]).default("both"),
  barcodeText: z.string().trim().max(4000).optional().default(""),
  lastName: optionalText,
  firstName: optionalText,
  licenseNumber: optionalShortText,
  dateOfBirth: optionalShortText,
  sex: z.enum(["M", "F"]).optional().default("M"),
  issueDate: optionalShortText,
  expirationDate: optionalShortText,
  documentDiscriminator: optionalShortText,
  secretaryOfState: optionalText,
  licenseClass: optionalShortText,
  frontEndorsements: optionalText,
  frontRestrictions: optionalText,
  limitedTerm: z.boolean().default(false),
  realId: z.boolean().default(false),
  txDirectorName: z.string().trim().max(80).optional().default(""),
  txStarColor: z.enum(["gold", "black", "none", "unknown"]).optional().default("unknown"),
  heightInches: optionalShortText,
  weightPounds: optionalShortText,
  backLicenseNumber: optionalShortText,
  backFormSeriesCode: optionalShortText,
  backRevDate: optionalShortText,
  backDateOfBirth: optionalShortText,
  backClassDescription: optionalText,
  backEndorsements: optionalText,
  backRestrictions: optionalText,
});

export const inputSchema = baseInputSchema.superRefine((input, context) => {
  const frontFields: Array<keyof ValidationInput> = [
    "lastName", "firstName", "licenseNumber", "dateOfBirth", "issueDate", "expirationDate",
    "licenseClass", "frontEndorsements", "frontRestrictions",
  ];
  if (input.issuingState === "IL") {
    frontFields.push("documentDiscriminator", "secretaryOfState");
  }
  const backFields: Array<keyof ValidationInput> = [
    "backLicenseNumber", "backFormSeriesCode", "backRevDate", "backDateOfBirth",
    "backClassDescription", "backEndorsements", "backRestrictions",
  ];
  const requiredFields = input.verificationScope === "front"
    ? frontFields
    : input.verificationScope === "back"
      ? backFields
      : [...frontFields, ...backFields];
  for (const field of requiredFields) {
    if (typeof input[field] === "string" && !input[field].trim()) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: [field], message: "Required for the selected verification mode." });
    }
  }
});

export type ValidationInput = z.infer<typeof baseInputSchema>;
export type VerificationScope = "front" | "back" | "both";
export type CheckResult = "pass" | "fail" | "skipped" | "review";
export type CheckGroup = "front" | "front_back";

export interface ValidationCheck {
  id: string;
  name: string;
  result: CheckResult;
  detail: string;
  group: CheckGroup;
  heuristic?: boolean;
}

export interface ValidationResponse {
  status: "passed" | "failed" | "review";
  checks: ValidationCheck[];
  coverage: "high" | "medium" | "low";
}

function normalizeLetters(value: string): string {
  return value.toUpperCase().replace(/[^A-Z]/g, "");
}

function normalizeText(value: string): string {
  return value.trim().replace(/\s+/g, " ").toUpperCase();
}

function normalizeLicense(value: string): string {
  return value.toUpperCase().replace(/[\s-]/g, "");
}

function parseIsoDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return null;
  if (formatIsoDate(date) !== value) return null;
  return date;
}

function parseUsDate(value: string): Date | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim());
  if (!match) return null;
  return parseIsoDate(`${match[3]}-${match[1]}-${match[2]}`);
}

function formatIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function formatUsDate(date: Date): string {
  return `${String(date.getUTCMonth() + 1).padStart(2, "0")}${String(date.getUTCDate()).padStart(2, "0")}${date.getUTCFullYear()}`;
}

function formatDdDate(date: Date): string {
  return `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, "0")}${String(date.getUTCDate()).padStart(2, "0")}`;
}

function getAgeAtDate(dateOfBirth: Date, dateOfIssue: Date): number {
  let age = dateOfIssue.getUTCFullYear() - dateOfBirth.getUTCFullYear();
  const birthdayThisYear = new Date(Date.UTC(
    dateOfIssue.getUTCFullYear(),
    dateOfBirth.getUTCMonth(),
    dateOfBirth.getUTCDate(),
  ));
  if (dateOfIssue < birthdayThisYear) age -= 1;
  return age;
}

function makeCheck(
  group: CheckGroup,
  id: string,
  name: string,
  result: CheckResult,
  detail: string,
  heuristic?: boolean,
): ValidationCheck {
  const base = { id, name, result, detail, group };
  return heuristic === undefined ? base : { ...base, heuristic };
}

function responseForChecks(checks: ValidationCheck[]): ValidationResponse {
  const status = checks.some((check) => check.result === "fail")
    ? "failed"
    : checks.some((check) => check.result === "skipped" || check.result === "review")
      ? "review"
      : "passed";
  const barcode = checks.find((check) => check.id === "barcode_iin");
  const coverage = !barcode || barcode.result === "skipped"
    ? "low"
    : barcode.result === "pass"
      ? "high"
      : "medium";
  return { status, checks, coverage };
}

// The AAMVA barcode compliance header carries the issuer's ISO IIN as its first
// six digits. Compare it with the state the user selected on the form.
function barcodeIinCheck(input: ValidationInput): ValidationCheck | null {
  const raw = input.barcodeText.trim();
  if (!raw) return null;
  const match = /636\d{3}/.exec(raw.slice(0, 80));
  if (!match) {
    return makeCheck("front", "barcode_iin", "Barcode issuer", "skipped", "No AAMVA issuer number was found in the pasted barcode text.");
  }
  const barcodeState = stateForIin(match[0]);
  if (!barcodeState) {
    return makeCheck("front", "barcode_iin", "Barcode issuer", "skipped", `The issuer number ${match[0]} is not in the configured AAMVA table.`);
  }
  return barcodeState === input.issuingState
    ? makeCheck("front", "barcode_iin", "Barcode issuer", "pass", `The barcode issuer (${barcodeState}) matches the selected state.`)
    : makeCheck("front", "barcode_iin", "Barcode issuer", "fail", "Barcode issuer does not match selected state.");
}

function validateBackOnly(input: ValidationInput, now: Date): ValidationResponse {
  const checks: ValidationCheck[] = [];
  const stateRule = getStateRule(input.issuingState);
  const compactNumber = normalizeLicense(input.backLicenseNumber);
  const numberPass = stateRule ? stateRule.licenseFormat.test(compactNumber) : /^[A-Z]\d{11}$/.test(compactNumber);
  const numberDetail = stateRule
    ? numberPass
      ? `The back license number matches the configured ${stateRule.code} format.`
      : `The back license number does not match the configured ${stateRule.code} format.`
    : numberPass
      ? "The back license number has the expected letter-plus-digit format."
      : "Expected the back number without dashes in a letter-plus-11-digit format.";
  checks.push(makeCheck("front_back", "back_license_number", "Printed license number", numberPass ? "pass" : stateRule && stateRule.formatMismatchResult === "review" ? "skipped" : "fail", numberDetail));

  const backDob = parseUsDate(input.backDateOfBirth);
  checks.push(makeCheck("front_back", "back_date_of_birth", "Printed date of birth", backDob ? "pass" : "fail", backDob ? "The back date of birth is a valid date." : "Expected the back DOB in MM/DD/YYYY format."));

  if (stateRule) {
    checks.push(makeCheck("front_back", "class_mapping", "Class description", "skipped", "No class-description mapping is configured for this state."));
  } else {
    const knownClass = Object.values(validationConfig.classDescriptions).some((description) => normalizeText(description) === normalizeText(input.backClassDescription));
    checks.push(makeCheck("front_back", "class_mapping", "Class description", knownClass ? "pass" : "skipped", knownClass ? "The back class description is recognized." : "The front class was not provided, so the back class mapping needs manual review."));
  }
  checks.push(makeCheck("front_back", "endorsements", "Endorsements", "pass", "The back endorsement value was recorded for standalone review."));
  checks.push(makeCheck("front_back", "restrictions", "Restrictions", "pass", "The back restriction value was recorded for standalone review."));

  if (stateRule) {
    checks.push(makeCheck("front_back", "form_series_code", "Form/series code", "skipped", "No form/series code rules are configured for this state."));
  } else {
    const formCodeMatches = /^ILSORL\d{2}$/.test(input.backFormSeriesCode.toUpperCase());
    checks.push(makeCheck("front_back", "form_series_code", "Form/series code", "pass", formCodeMatches ? "The form/series code matches ILSORL##." : `Warning: ${input.backFormSeriesCode} does not match the expected ILSORL## pattern.`));
  }
  const revDate = parseUsDate(input.backRevDate);
  const today = new Date(`${formatIsoDate(now)}T00:00:00.000Z`);
  const revDateIsPast = Boolean(revDate && revDate < today);
  checks.push(makeCheck("front_back", "revision_date", "Revision date", revDateIsPast ? "pass" : stateRule ? "skipped" : "fail", revDateIsPast ? "The revision date is valid and in the past." : stateRule ? "No revision-date rule is configured for this state." : "The revision date must be a valid date in the past."));

  const barcode = barcodeIinCheck(input);
  if (barcode) checks.push(barcode);

  return responseForChecks(checks);
}

export function validateInput(input: ValidationInput, now: Date = new Date()): ValidationResponse {
  if (input.verificationScope === "back") return validateBackOnly(input, now);

  const licenseNumber = input.licenseNumber.toUpperCase();
  const dateOfBirth = parseIsoDate(input.dateOfBirth);
  const issueDate = parseIsoDate(input.issueDate);
  const expirationDate = parseIsoDate(input.expirationDate);
  const checks: ValidationCheck[] = [];
  const stateRule = getStateRule(input.issuingState);
  const licenseFormat = stateRule ? stateRule.licenseFormat.test(licenseNumber) : LICENSE_RE.test(licenseNumber);
  const licenseChecks = !stateRule && dateOfBirth
    ? checkLicenseNumber(licenseNumber, input.lastName, input.dateOfBirth, input.sex)
    : [];
  const helperCheck = (id: string) => licenseChecks.find((check) => check.id === id);
  const formatCheck = helperCheck("format");
  const formatResult = stateRule
    ? licenseFormat ? "pass" : stateRule.formatMismatchResult === "review" ? "skipped" : "fail"
    : formatCheck?.result ?? (licenseFormat ? "pass" : "fail");
  const formatDetail = stateRule
    ? licenseFormat
      ? `Matches the configured ${stateRule.code} license number format.`
      : stateRule.code === "GA"
        ? "The number does not match the current 9-digit format; older formats are unverified and need manual review."
        : stateRule.code === "TX"
          ? "Expected the configured 8-digit Texas license number format."
          : `Expected the configured ${stateRule.code} license number format.`
    : formatCheck?.detail ?? (licenseFormat ? "Matches A123-4567-8901." : "Expected format A123-4567-8901.");
  checks.push(makeCheck("front", "license_format", "License number format", formatResult, formatDetail));

  if (stateRule) {
    checks.push(makeCheck("front", "number_rules", "State-specific number rules", "skipped", "No state-specific number rules configured."));
  } else {
    const expectedFirstLetter = normalizeLetters(input.lastName)[0];
    const firstLetterPass = Boolean(expectedFirstLetter && licenseNumber[0] === expectedFirstLetter);
    checks.push(makeCheck(
      "front",
      "first_letter",
      "Last-name initial",
      firstLetterPass ? "pass" : "fail",
      firstLetterPass
        ? `The license starts with ${expectedFirstLetter}, matching the last name.`
        : `Expected the license to start with ${expectedFirstLetter ?? "the last-name initial"}, found ${licenseNumber[0] ?? "no letter"}.`,
    ));

    const nameCheck = helperCheck("name_code");
    const expectedName = expectedNameCode(input.lastName);
    const actualName = licenseFormat ? licenseNumber.replace(/-/g, "").slice(0, 4) : "";
    const fallbackNamePass = licenseFormat && actualName === expectedName;
    checks.push(makeCheck(
      "front",
      "name_code",
      "Name code",
      nameCheck?.result ?? (licenseFormat ? (fallbackNamePass ? "pass" : "fail") : "skipped"),
      nameCheck?.detail ?? (licenseFormat
        ? fallbackNamePass
          ? `The license name code ${actualName} matches the last name.`
          : `Expected the name code ${expectedName}, found ${actualName}.`
        : `Expected the name code ${expectedName} after the license format is corrected.`),
    ));

    const birthCheck = helperCheck("birth_code");
    checks.push(makeCheck(
      "front",
      "birth_sex_code",
      "Birth and sex code",
      birthCheck?.result ?? "skipped",
      birthCheck?.detail ?? "The date of birth must be valid before the encoded value can be evaluated.",
    ));
  }

  if (input.issuingState === "IL") {
    if (!issueDate) {
      checks.push(makeCheck("front", "secretary_of_state", "Secretary of State", "skipped", "The issue date is not valid, so the officeholder could not be evaluated."));
    } else {
      const office = validationConfig.secretaryOfState.find((entry) => {
        const afterStart = input.issueDate >= entry.from;
        const beforeEnd = entry.through === null || input.issueDate <= entry.through;
        return afterStart && beforeEnd;
      });
      if (!office) {
        checks.push(makeCheck("front", "secretary_of_state", "Secretary of State", "skipped", "The issue date is outside the configured officeholder table."));
      } else {
        const statePass = normalizeLetters(input.secretaryOfState) === normalizeLetters(office.name);
        checks.push(makeCheck(
          "front",
          "secretary_of_state",
          "Secretary of State",
          statePass ? "pass" : "fail",
          statePass ? `${office.name} was in office on the issue date.` : `Expected ${office.name} for the issue date, found ${input.secretaryOfState}.`,
        ));
      }
    }

    if (!issueDate) {
      checks.push(makeCheck("front", "dd_prefix", "Document discriminator prefix", "skipped", "The issue date is not valid, so the DD prefix could not be evaluated.", true));
    } else {
      const expectedPrefix = formatDdDate(issueDate);
      const ddPass = input.documentDiscriminator.toUpperCase().startsWith(expectedPrefix);
      checks.push(makeCheck(
        "front",
        "dd_prefix",
        "Document discriminator prefix",
        ddPass ? "pass" : "fail",
        ddPass ? `The DD starts with the issue date ${expectedPrefix}.` : `Expected the DD to start with ${expectedPrefix}, found ${input.documentDiscriminator}.`,
        true,
      ));
    }
  }

  if (!dateOfBirth || !issueDate || !expirationDate) {
    checks.push(makeCheck("front", "date_logic", "Date logic", "skipped", "One or more dates are invalid, so the date relationships need manual review."));
  } else {
    const today = new Date(`${formatIsoDate(now)}T00:00:00.000Z`);
    const fifteenthBirthday = new Date(Date.UTC(issueDate.getUTCFullYear() - validationConfig.minimumAgeAtIssue, dateOfBirth.getUTCMonth(), dateOfBirth.getUTCDate()));
    const age = getAgeAtDate(dateOfBirth, issueDate);
    const failures: string[] = [];
    if (issueDate > today) failures.push("the issue date is in the future");
    if (expirationDate <= issueDate) failures.push("the expiration date is not after the issue date");
    if (age < validationConfig.minimumAgeAtIssue || issueDate < fifteenthBirthday) failures.push(`the holder was under ${validationConfig.minimumAgeAtIssue} at issue`);

    const birthdayWarning = !input.limitedTerm && (
      expirationDate.getUTCMonth() !== dateOfBirth.getUTCMonth() || expirationDate.getUTCDate() !== dateOfBirth.getUTCDate()
    );
    checks.push(makeCheck(
      "front",
      "date_logic",
      "Date logic",
      failures.length > 0 ? "fail" : "pass",
      failures.length > 0
        ? `${failures.join("; ")}.`
        : birthdayWarning
          ? "Dates are in a valid order. Warning: a non-limited-term expiration does not match the holder's birthday."
          : "The dates are valid, ordered correctly, and meet the minimum age rule.",
    ));
  }

  if (stateRule?.code === "TX") {
    const expiry = texasExpiryCheck({
      dateOfBirth,
      issueDate,
      expirationDate,
      limitedTerm: input.limitedTerm,
    });
    checks.push(makeCheck("front", "tx_expiration", "Expiration rule", expiry.result, expiry.detail));

    const director = texasDirectorCheck({ issueDate, directorName: input.txDirectorName });
    checks.push(makeCheck("front", "tx_director", "DPS director", director.result, director.detail));

    const star = texasStarCheck({ issueDate, starColor: input.txStarColor });
    checks.push(makeCheck("front", "tx_star", "REAL ID star color", star.result, star.detail));

    const ddLength = texasDdLengthCheck(input.documentDiscriminator);
    checks.push(makeCheck("front", "tx_dd_length", "Document discriminator length", ddLength.result, ddLength.detail));

    const photo = texasPhotoCheck();
    checks.push(makeCheck("front", "tx_photo", "Photo color", photo.result, photo.detail));
  }

  const height = input.heightInches ? Number(input.heightInches) : null;
  const weight = input.weightPounds ? Number(input.weightPounds) : null;
  if (!dateOfBirth || !issueDate || !expirationDate) {
    checks.push(makeCheck("front", "basic_plausibility", "Basic plausibility", "skipped", "Valid dates are required before plausibility can be evaluated."));
  } else if (height === null || weight === null) {
    checks.push(makeCheck("front", "basic_plausibility", "Basic plausibility", "skipped", "Height and weight were not supplied, so the physical-description ranges need manual review."));
  } else if (!Number.isInteger(height) || height < validationConfig.heightInches.min || height > validationConfig.heightInches.max) {
    checks.push(makeCheck("front", "basic_plausibility", "Basic plausibility", "fail", `Height must be between ${validationConfig.heightInches.min} and ${validationConfig.heightInches.max} inches.`));
  } else if (!Number.isInteger(weight) || weight < validationConfig.weightPounds.min || weight > validationConfig.weightPounds.max) {
    checks.push(makeCheck("front", "basic_plausibility", "Basic plausibility", "fail", `Weight must be between ${validationConfig.weightPounds.min} and ${validationConfig.weightPounds.max} pounds.`));
  } else {
    checks.push(makeCheck("front", "basic_plausibility", "Basic plausibility", "pass", "The dates are valid and the height and weight are within configured ranges."));
  }

  const backDateOfBirth = parseUsDate(input.backDateOfBirth);
  const backRevDate = parseUsDate(input.backRevDate);
  const frontCompactLicense = normalizeLicense(input.licenseNumber);
  const backCompactLicense = normalizeLicense(input.backLicenseNumber);
  const numberMatches = backCompactLicense === frontCompactLicense;
  checks.push(makeCheck(
    "front_back",
    "back_license_number",
    "Printed license number",
    numberMatches ? "pass" : "fail",
    numberMatches ? "The front and back license numbers match." : `Expected the back number to match ${frontCompactLicense}, found ${backCompactLicense}.`,
  ));

  const dobMatches = Boolean(dateOfBirth && backDateOfBirth && formatUsDate(dateOfBirth) === formatUsDate(backDateOfBirth));
  checks.push(makeCheck(
    "front_back",
    "back_date_of_birth",
    "Printed date of birth",
    dobMatches ? "pass" : "fail",
    dobMatches ? "The front and back dates of birth match." : `Expected the back DOB to match ${dateOfBirth ? formatUsDate(dateOfBirth) : input.dateOfBirth}, found ${input.backDateOfBirth}.`,
  ));

  const classKey = normalizeText(input.licenseClass);
  const expectedClassDescription = validationConfig.classDescriptions[classKey as keyof typeof validationConfig.classDescriptions];
  if (!expectedClassDescription) {
    checks.push(makeCheck("front_back", "class_mapping", "Class description", "skipped", `Class ${input.licenseClass} is not in the configured class mapping.`));
  } else {
    const classMatches = normalizeText(input.backClassDescription) === normalizeText(expectedClassDescription);
    checks.push(makeCheck(
      "front_back",
      "class_mapping",
      "Class description",
      classMatches ? "pass" : "fail",
      classMatches ? `The back description matches class ${classKey}.` : `Expected ${expectedClassDescription}, found ${input.backClassDescription}.`,
    ));
  }

  const endorsementsMatch = normalizeText(input.frontEndorsements) === normalizeText(input.backEndorsements);
  checks.push(makeCheck("front_back", "endorsements", "Endorsements", endorsementsMatch ? "pass" : "fail", endorsementsMatch ? "Front and back endorsements match." : `Expected ${input.frontEndorsements} on the back, found ${input.backEndorsements}.`));

  const restrictionsMatch = normalizeText(input.frontRestrictions) === normalizeText(input.backRestrictions);
  checks.push(makeCheck("front_back", "restrictions", "Restrictions", restrictionsMatch ? "pass" : "fail", restrictionsMatch ? "Front and back restrictions match." : `Expected ${input.frontRestrictions} on the back, found ${input.backRestrictions}.`));

  const formCodeMatches = /^ILSORL\d{2}$/.test(input.backFormSeriesCode.toUpperCase());
  checks.push(makeCheck(
    "front_back",
    "form_series_code",
    "Form/series code",
    "pass",
    formCodeMatches ? "The form/series code matches ILSORL##." : `Warning: ${input.backFormSeriesCode} does not match the expected ILSORL## pattern.`,
  ));

  const today = new Date(`${formatIsoDate(now)}T00:00:00.000Z`);
  const revDateIsPast = Boolean(backRevDate && backRevDate < today);
  checks.push(makeCheck(
    "front_back",
    "revision_date",
    "Revision date",
    revDateIsPast ? "pass" : "fail",
    revDateIsPast ? "The revision date is valid and in the past." : "The revision date must be a valid date in the past.",
  ));

  const barcode = barcodeIinCheck(input);
  if (barcode) checks.push(barcode);

  const scopedChecks = input.verificationScope === "front"
    ? checks.filter((check) => check.group === "front" || check.id === "barcode_iin")
    : checks;
  return responseForChecks(scopedChecks);
}
