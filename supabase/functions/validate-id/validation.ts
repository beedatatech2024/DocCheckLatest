import { z } from "npm:zod@3.25.76";
import { checkLicenseNumber, expectedNameCode, LICENSE_RE } from "./ilLicense.ts";

export const validationConfig = {
  minimumAgeAtIssue: 15,
  heightInches: { min: 36, max: 96 },
  weightPounds: { min: 50, max: 500 },
  secretaryOfState: [
    { name: "Jesse White", from: "2000-01-01", through: "2023-01-08" },
    { name: "Alexi Giannoulias", from: "2023-01-09", through: null },
  ],
} as const;

const textField = z.string().trim().min(1).max(120);
const optionalTextField = z.string().trim().max(20).optional().default("");

export const inputSchema = z.object({
  lastName: textField,
  firstName: textField,
  licenseNumber: z.string().trim().max(40),
  dateOfBirth: z.string().trim().max(20),
  sex: z.enum(["M", "F"]),
  issueDate: z.string().trim().max(20),
  expirationDate: z.string().trim().max(20),
  documentDiscriminator: textField.max(40),
  secretaryOfState: textField,
  limitedTerm: z.boolean().default(false),
  heightInches: optionalTextField,
  weightPounds: optionalTextField,
});

export type ValidationInput = z.infer<typeof inputSchema>;
export type CheckResult = "pass" | "fail" | "skipped";

export interface ValidationCheck {
  id: string;
  name: string;
  result: CheckResult;
  detail: string;
  heuristic?: boolean;
}

export interface ValidationResponse {
  status: "passed" | "failed" | "review";
  checks: ValidationCheck[];
}

function normalizeLetters(value: string): string {
  return value.toUpperCase().replace(/[^A-Z]/g, "");
}

function parseIsoDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return null;
  if (formatIsoDate(date) !== value) return null;
  return date;
}

function formatIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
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
  id: string,
  name: string,
  result: CheckResult,
  detail: string,
  heuristic?: boolean,
): ValidationCheck {
  return heuristic === undefined ? { id, name, result, detail } : { id, name, result, detail, heuristic };
}

export function validateInput(input: ValidationInput, now: Date = new Date()): ValidationResponse {
  const licenseNumber = input.licenseNumber.toUpperCase();
  const dateOfBirth = parseIsoDate(input.dateOfBirth);
  const issueDate = parseIsoDate(input.issueDate);
  const expirationDate = parseIsoDate(input.expirationDate);
  const checks: ValidationCheck[] = [];
  const licenseFormat = LICENSE_RE.test(licenseNumber);
  const licenseChecks = dateOfBirth
    ? checkLicenseNumber(licenseNumber, input.lastName, input.dateOfBirth, input.sex)
    : [];
  const helperCheck = (id: string) => licenseChecks.find((check) => check.id === id);

  const formatCheck = helperCheck("format");
  checks.push(makeCheck(
    "license_format",
    "License number format",
    formatCheck?.result ?? (licenseFormat ? "pass" : "fail"),
    formatCheck?.detail ?? (licenseFormat ? "Matches A123-4567-8901." : "Expected format A123-4567-8901."),
  ));

  const expectedFirstLetter = normalizeLetters(input.lastName)[0];
  const firstLetterPass = Boolean(expectedFirstLetter && licenseNumber[0] === expectedFirstLetter);
  checks.push(makeCheck(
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
    "birth_sex_code",
    "Birth and sex code",
    birthCheck?.result ?? "skipped",
    birthCheck?.detail ?? "The date of birth must be valid before the encoded value can be evaluated.",
  ));

  if (!issueDate) {
    checks.push(makeCheck("secretary_of_state", "Secretary of State", "skipped", "The issue date is not valid, so the officeholder could not be evaluated."));
  } else {
    const office = validationConfig.secretaryOfState.find((entry) => {
      const afterStart = input.issueDate >= entry.from;
      const beforeEnd = entry.through === null || input.issueDate <= entry.through;
      return afterStart && beforeEnd;
    });
    if (!office) {
      checks.push(makeCheck("secretary_of_state", "Secretary of State", "skipped", "The issue date is outside the configured officeholder table."));
    } else {
      const statePass = normalizeLetters(input.secretaryOfState) === normalizeLetters(office.name);
      checks.push(
        makeCheck(
          "secretary_of_state",
          "Secretary of State",
          statePass ? "pass" : "fail",
          statePass
            ? `${office.name} was in office on the issue date.`
            : `Expected ${office.name} for the issue date, found ${input.secretaryOfState}.`,
        ),
      );
    }
  }

  if (!issueDate) {
    checks.push(makeCheck("dd_prefix", "Document discriminator prefix", "skipped", "The issue date is not valid, so the DD prefix could not be evaluated.", true));
  } else {
    const expectedPrefix = formatDdDate(issueDate);
    const ddPass = input.documentDiscriminator.toUpperCase().startsWith(expectedPrefix);
    checks.push(
      makeCheck(
        "dd_prefix",
        "Document discriminator prefix",
        ddPass ? "pass" : "fail",
        ddPass
          ? `The DD starts with the issue date ${expectedPrefix}.`
          : `Expected the DD to start with ${expectedPrefix}, found ${input.documentDiscriminator}.`,
        true,
      ),
    );
  }

  if (!dateOfBirth || !issueDate || !expirationDate) {
    checks.push(makeCheck("date_logic", "Date logic", "skipped", "One or more dates are invalid, so the date relationships need manual review."));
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
    if (failures.length > 0) {
      checks.push(makeCheck("date_logic", "Date logic", "fail", failures.join("; ") + "."));
    } else if (birthdayWarning) {
      checks.push(makeCheck("date_logic", "Date logic", "pass", "Dates are in a valid order. Warning: a non-limited-term expiration does not match the holder's birthday."));
    } else {
      checks.push(makeCheck("date_logic", "Date logic", "pass", "The dates are valid, ordered correctly, and meet the minimum age rule."));
    }
  }

  const height = input.heightInches ? Number(input.heightInches) : null;
  const weight = input.weightPounds ? Number(input.weightPounds) : null;
  if (!dateOfBirth || !issueDate || !expirationDate) {
    checks.push(makeCheck("basic_plausibility", "Basic plausibility", "skipped", "Valid dates are required before plausibility can be evaluated."));
  } else if (height === null || weight === null) {
    checks.push(makeCheck("basic_plausibility", "Basic plausibility", "skipped", "Height and weight were not supplied, so the physical-description ranges need manual review."));
  } else if (!Number.isInteger(height) || height < validationConfig.heightInches.min || height > validationConfig.heightInches.max) {
    checks.push(makeCheck("basic_plausibility", "Basic plausibility", "fail", `Height must be between ${validationConfig.heightInches.min} and ${validationConfig.heightInches.max} inches.`));
  } else if (!Number.isInteger(weight) || weight < validationConfig.weightPounds.min || weight > validationConfig.weightPounds.max) {
    checks.push(makeCheck("basic_plausibility", "Basic plausibility", "fail", `Weight must be between ${validationConfig.weightPounds.min} and ${validationConfig.weightPounds.max} pounds.`));
  } else {
    checks.push(makeCheck("basic_plausibility", "Basic plausibility", "pass", "The dates are valid and the height and weight are within configured ranges."));
  }

  const status = checks.some((check) => check.result === "fail")
    ? "failed"
    : checks.some((check) => check.result === "skipped")
      ? "review"
      : "passed";
  return { status, checks };
}
