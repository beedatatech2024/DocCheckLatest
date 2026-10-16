import { BrowserMultiFormatReader } from "@zxing/browser";
import { BarcodeFormat, DecodeHintType } from "@zxing/library";

const barcodeFields: Record<string, string> = {
  DAQ: "license number",
  DCS: "last name",
  DAC: "first name",
  DAD: "middle name",
  DBB: "dob",
  DBA: "expiration date",
  DBD: "iss",
  DAU: "hgt",
  DAW: "wgt",
  DAY: "eye",
  DCA: "class",
  DAG: "address",
  DAJ: "state",
};

function extractField(text: string, code: string, nextCodes: string): string | null {
  const match = text.match(new RegExp(`${code}([^\\n]*?)(?=\\n|${nextCodes}|$)`, "i"));
  return match?.[1].replace(/[\r\u001e]+/g, " ").trim() || null;
}

export function normalizePdf417Text(text: string): string {
  const codes = Object.keys(barcodeFields);
  const nextCodes = codes.join("|");
  const lines = Object.entries(barcodeFields).reduce<string[]>((result, [code, label]) => {
    const value = extractField(text, code, nextCodes);
    if (value) result.push(`${label}: ${value}`);
    return result;
  }, []);
  return lines.join("\n");
}

export async function decodePdf417(file: File): Promise<string | null> {
  if (!file.type.startsWith("image/")) return null;

  const hints = new Map<DecodeHintType, unknown>([
    [DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.PDF_417]],
    [DecodeHintType.TRY_HARDER, true],
  ]);
  const reader = new BrowserMultiFormatReader(hints);
  const url = URL.createObjectURL(file);

  try {
    const result = await reader.decodeFromImageUrl(url);
    const text = normalizePdf417Text(result.getText());
    return text || null;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
