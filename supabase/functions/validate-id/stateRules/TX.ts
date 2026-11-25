import type { CheckResult } from "./checkTypes.ts";
import { texasConfig } from "./txConfig.ts";

export interface TexasExpiryInput {
  dateOfBirth: Date | null;
  issueDate: Date | null;
  expirationDate: Date | null;
  limitedTerm: boolean;
}

function yearsBetween(issue: Date, expiry: Date): number {
  return (expiry.getTime() - issue.getTime()) / (365.2425 * 24 * 60 * 60 * 1000);
}

function sameMonthDay(a: Date, b: Date): boolean {
  return a.getUTCMonth() === b.getUTCMonth() && a.getUTCDate() === b.getUTCDate();
}

export function texasExpiryCheck(input: TexasExpiryInput): { result: CheckResult; detail: string } {
  const { dateOfBirth, issueDate, expirationDate } = input;
  if (input.limitedTerm) {
    return { result: "skipped", detail: "Expiry depends on lawful presence period." };
  }
  if (!dateOfBirth || !issueDate || !expirationDate) {
    return { result: "skipped", detail: "Valid dates of birth, issue, and expiry are required to evaluate the Texas expiration rule." };
  }

  const ageAtIssue = Math.floor((issueDate.getTime() - dateOfBirth.getTime()) / (365.2425 * 24 * 60 * 60 * 1000));

  if (ageAtIssue < texasConfig.minimumAgeAtIssue) {
    const eighteenth = new Date(dateOfBirth.getTime());
    eighteenth.setUTCFullYear(dateOfBirth.getUTCFullYear() + 18);
    const matches = eighteenth.getTime() === expirationDate.getTime();
    return {
      result: matches ? "pass" : "fail",
      detail: matches
        ? "The card expires on the holder's 18th birthday, as expected for a minor card."
        : "Under 18 at issue: the card must expire on the 18th birthday.",
    };
  }

  if (ageAtIssue >= 85) {
    const span = yearsBetween(issueDate, expirationDate);
    const { min, max } = texasConfig.seniorSpanYears;
    const inWindow = span >= min && span <= max;
    return {
      result: inWindow ? "pass" : "review",
      detail: inWindow
        ? `Age 85+ at issue: the ${span.toFixed(1)}-year span is within the expected 1-4 year window.`
        : `Age 85+ at issue: the ${span.toFixed(1)}-year span is outside the expected 1-4 year window and needs manual review.`,
    };
  }

  const birthdayMatches = sameMonthDay(expirationDate, dateOfBirth);
  const span = yearsBetween(issueDate, expirationDate);
  const { min, max } = texasConfig.standardSpanYears;
  const spanInWindow = span >= min && span <= max;

  if (birthdayMatches && spanInWindow) {
    return {
      result: "pass",
      detail: "The expiry month/day matches the date of birth and the span is inside the expected window.",
    };
  }

  const reasons: string[] = [];
  if (!birthdayMatches) reasons.push("the expiry month/day does not match the date of birth");
  if (!spanInWindow) {
    reasons.push(
      span < min
        ? `the span is ${span.toFixed(1)} years, shorter than expected`
        : `the span is ${span.toFixed(1)} years, longer than expected`,
    );
  }
  return {
    result: "review",
    detail: `Needs review: ${reasons.join("; ")}. A new Texas license expires about 8 years out; shorter spans are possible for late renewals.`,
  };
}

export interface TexasDirectorInput {
  issueDate: Date | null;
  directorName: string;
}

export function texasDirectorCheck(input: TexasDirectorInput): { result: CheckResult; detail: string } {
  if (!input.directorName.trim()) {
    return { result: "skipped", detail: "Director name not provided." };
  }
  if (!input.issueDate) {
    return { result: "skipped", detail: "A valid issue date is required to look up the DPS director." };
  }
  const issued = input.issueDate.toISOString().slice(0, 10);
  const office = texasConfig.directors.find((entry) => {
    const afterStart = issued >= entry.from;
    const beforeEnd = entry.through === null || issued <= entry.through;
    return afterStart && beforeEnd;
  });
  if (!office) {
    return { result: "skipped", detail: "The issue date is before the configured director table, so no comparison is possible." };
  }
  const matches = input.directorName.trim().toUpperCase() === office.name.toUpperCase();
  return {
    result: matches ? "pass" : "fail",
    detail: matches
      ? `${office.name} was the DPS director on the issue date.`
      : `Expected ${office.name} for the issue date, found ${input.directorName}.`,
  };
}

export interface TexasStarInput {
  issueDate: Date | null;
  starColor: "gold" | "black" | "none" | "unknown";
}

export function texasStarCheck(input: TexasStarInput): { result: CheckResult; detail: string } {
  if (input.starColor === "unknown") {
    return { result: "skipped", detail: "Star color not provided." };
  }
  if (input.issueDate && formatIso(input.issueDate) >= texasConfig.redesignDate && input.starColor === "gold") {
    return {
      result: "review",
      detail: "A gold star is unusual on cards issued on or after the August 18, 2025 redesign and needs manual review.",
    };
  }
  return { result: "pass", detail: "The REAL ID star marking is consistent with the issue date." };
}

export function texasDdLengthCheck(dd: string): { result: CheckResult; detail: string } {
  if (texasConfig.ddLength === null) {
    return { result: "skipped", detail: "DD length not configured; confirm on real cards first." };
  }
  const matches = dd.length === texasConfig.ddLength;
  return {
    result: matches ? "pass" : "review",
    detail: matches
      ? `The document discriminator has the configured ${texasConfig.ddLength}-character length.`
      : `Expected ${texasConfig.ddLength} characters in the document discriminator, found ${dd.length}.`,
  };
}

export function texasPhotoCheck(): { result: CheckResult; detail: string } {
  return { result: "skipped", detail: "Not calibrated for Texas portraits." };
}

function formatIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}
