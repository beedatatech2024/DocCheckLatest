export type CheckResult = "pass" | "fail" | "skipped";
export type ValidationStatus = "passed" | "failed" | "review";
export type CheckGroup = "front" | "front_back" | "barcode" | "photo";

export interface ValidationCheck {
  id: string;
  name: string;
  result: CheckResult;
  detail: string;
  group: CheckGroup;
  heuristic?: boolean;
}

export interface ValidationResponse {
  status: ValidationStatus;
  checks: ValidationCheck[];
  coverage?: "low" | "medium";
}

export interface ValidationForm {
  issuingState: "IL" | "GA" | "TX";
  verificationScope: "front" | "back" | "both";
  lastName: string;
  firstName: string;
  licenseNumber: string;
  dateOfBirth: string;
  sex: "M" | "F";
  issueDate: string;
  expirationDate: string;
  documentDiscriminator: string;
  secretaryOfState: string;
  licenseClass: string;
  frontEndorsements: string;
  frontRestrictions: string;
  limitedTerm: boolean;
  realId: boolean;
  heightInches: string;
  weightPounds: string;
  backLicenseNumber: string;
  backFormSeriesCode: string;
  backRevDate: string;
  backDateOfBirth: string;
  backClassDescription: string;
  backEndorsements: string;
  backRestrictions: string;
  barcodeText: string;
}

function isValidationResponse(value: unknown): value is ValidationResponse {
  if (!value || typeof value !== "object") return false;
  const candidate = value as { status?: unknown; checks?: unknown; coverage?: unknown };
  if (!( ["passed", "failed", "review"] as unknown[]).includes(candidate.status)) return false;
  if (!Array.isArray(candidate.checks)) return false;
  if (candidate.coverage !== undefined && !( ["low", "medium"] as unknown[]).includes(candidate.coverage)) return false;
  return candidate.checks.every((check: unknown) => {
    if (!check || typeof check !== "object") return false;
    const item = check as Record<string, unknown>;
    return typeof item.id === "string"
      && typeof item.name === "string"
      && typeof item.detail === "string"
      && (["pass", "fail", "skipped"] as unknown[]).includes(item.result)
      && (["front", "front_back", "barcode", "photo"] as unknown[]).includes(item.group);
  });
}

export async function validateId(
  form: ValidationForm,
  portraitStats?: { meanR: number; meanG: number; meanB: number; warmFraction: number; rMinusB: number } | null,
  ghostStats?: { meanR: number; meanG: number; meanB: number; warmFraction: number; rMinusB: number } | null,
): Promise<ValidationResponse> {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) throw new Error("The validation service is not configured.");

  const response = await fetch(`${supabaseUrl}/functions/v1/validate-id`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${anonKey}`,
      Apikey: anonKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      ...form,
      portraitStats: portraitStats ?? undefined,
      ghostStats: ghostStats ?? undefined,
    }),
  });

  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = body && typeof body === "object" && "error" in body && typeof body.error === "string"
      ? body.error
      : "The validation service could not process this request.";
    throw new Error(message);
  }
  if (!isValidationResponse(body)) throw new Error("The validation service returned an invalid result.");
  return body;
}
