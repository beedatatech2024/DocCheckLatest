import { useState, type FormEvent } from "react";
import { validateId, type CheckResult, type ValidationForm, type ValidationResponse } from "./validationApi";

const initialForm: ValidationForm = {
  lastName: "",
  firstName: "",
  licenseNumber: "",
  dateOfBirth: "",
  sex: "M",
  issueDate: "",
  expirationDate: "",
  documentDiscriminator: "",
  secretaryOfState: "",
  limitedTerm: false,
  heightInches: "",
  weightPounds: "",
};

const textInputClass = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-blue-600 focus:ring-4 focus:ring-blue-100";
const labelClass = "mb-1.5 block text-sm font-medium text-slate-800";

type TextField = "lastName" | "firstName" | "licenseNumber" | "dateOfBirth" | "issueDate" | "expirationDate" | "documentDiscriminator" | "secretaryOfState" | "heightInches" | "weightPounds";

function maskLicenseNumber(value: string): string {
  if (value.length <= 5) return value;
  return `${value[0]}••••${value.slice(-4)}`;
}

function StatusIcon({ result }: { result: CheckResult }) {
  if (result === "pass") return <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">✓</span>;
  if (result === "fail") return <span className="flex h-7 w-7 items-center justify-center rounded-full bg-red-100 text-red-700">×</span>;
  return <span className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-100 text-amber-700">!</span>;
}

function ResultPanel({ result }: { result: ValidationResponse }) {
  const status = result.status === "passed"
    ? { title: "Passed consistency checks", tone: "border-emerald-200 bg-emerald-50 text-emerald-950", icon: "✓" }
    : result.status === "failed"
      ? { title: "Failed: inconsistencies found", tone: "border-red-200 bg-red-50 text-red-950", icon: "×" }
      : { title: "Needs manual review", tone: "border-amber-200 bg-amber-50 text-amber-950", icon: "!" };

  return (
    <section className="space-y-4" aria-live="polite">
      <div className={`rounded-2xl border p-5 ${status.tone}`}>
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/80 text-xl font-semibold">{status.icon}</span>
          <div>
            <h2 className="text-lg font-semibold">{status.title}</h2>
            <p className="mt-1 text-sm leading-6 opacity-90">This is a screening aid, not proof of authenticity.</p>
          </div>
        </div>
        {result.status === "passed" && (
          <p className="mt-4 border-t border-emerald-200 pt-4 text-sm font-medium leading-6">
            This does not prove the ID is authentic. Scan the barcode on the back and verify through an authoritative source.
          </p>
        )}
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">Consistency checks</h2>
          <p className="mt-1 text-sm text-slate-500">Every rule is shown, including checks that need manual review.</p>
        </div>
        <div className="divide-y divide-slate-100">
          {result.checks.map((check) => (
            <div key={check.id} className="grid gap-3 px-5 py-4 sm:grid-cols-[auto_170px_1fr] sm:items-start">
              <StatusIcon result={check.result} />
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                {check.name}
                {check.heuristic && <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">Heuristic</span>}
              </div>
              <div>
                <p className={`text-xs font-semibold uppercase tracking-wide ${check.result === "pass" ? "text-emerald-700" : check.result === "fail" ? "text-red-700" : "text-amber-700"}`}>
                  {check.result === "pass" ? "Pass" : check.result === "fail" ? "Fail" : "Skipped"}
                </p>
                <p className="mt-1 text-sm leading-6 text-slate-600">{check.detail}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export default function App() {
  const [form, setForm] = useState<ValidationForm>(initialForm);
  const [result, setResult] = useState<ValidationResponse | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const updateText = (field: TextField, value: string): void => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setIsSubmitting(true);
    setError(null);
    setResult(null);
    try {
      const response = await validateId(form);
      setResult(response);
      setSubmitted(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The validation service could not process this request.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClear = (): void => {
    setForm(initialForm);
    setResult(null);
    setSubmitted(false);
    setError(null);
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-700 text-xl font-bold text-white">ID</div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">ID Consistency Checker</h1>
              <p className="text-sm text-slate-500">Illinois driver's license screening aid</p>
            </div>
          </div>
          <div className="hidden items-center gap-2 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-600 sm:flex">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            No data stored
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:px-8">
        <section>
          <div className="mb-5">
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-blue-700">Front-of-card review</p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-950">Enter the printed license fields</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">The secure service checks relationships between the values. Enter only what is printed on the front of the card.</p>
          </div>

          <form onSubmit={handleSubmit} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelClass} htmlFor="lastName">Last name <span className="text-red-600">*</span></label>
                <input id="lastName" value={form.lastName} onChange={(event) => updateText("lastName", event.target.value)} className={textInputClass} autoComplete="off" required />
                <p className="mt-1 text-xs text-slate-500">Line 1 on the card</p>
              </div>
              <div>
                <label className={labelClass} htmlFor="firstName">First name <span className="text-red-600">*</span></label>
                <input id="firstName" value={form.firstName} onChange={(event) => updateText("firstName", event.target.value)} className={textInputClass} autoComplete="off" required />
                <p className="mt-1 text-xs text-slate-500">Line 2 on the card</p>
              </div>
              <div className="sm:col-span-2">
                <label className={labelClass} htmlFor="licenseNumber">License number <span className="text-red-600">*</span></label>
                {submitted ? (
                  <div className={`${textInputClass} bg-slate-50 font-mono`} aria-label="Masked license number">{maskLicenseNumber(form.licenseNumber)}</div>
                ) : (
                  <input id="licenseNumber" value={form.licenseNumber} onChange={(event) => updateText("licenseNumber", event.target.value.toUpperCase())} className={`${textInputClass} font-mono`} placeholder="A123-4567-8901" autoComplete="off" required />
                )}
                <p className="mt-1 text-xs text-slate-500">Format: one letter, then 3-4-4 digits</p>
              </div>
              <div>
                <label className={labelClass} htmlFor="dateOfBirth">Date of birth <span className="text-red-600">*</span></label>
                <input id="dateOfBirth" type="date" value={form.dateOfBirth} onChange={(event) => updateText("dateOfBirth", event.target.value)} className={textInputClass} required />
              </div>
              <div>
                <label className={labelClass} htmlFor="sex">Sex <span className="text-red-600">*</span></label>
                <select id="sex" value={form.sex} onChange={(event) => setForm((current) => ({ ...current, sex: event.target.value as "M" | "F" }))} className={textInputClass}>
                  <option value="M">M</option>
                  <option value="F">F</option>
                </select>
              </div>
              <div>
                <label className={labelClass} htmlFor="issueDate">Issue date <span className="text-red-600">*</span></label>
                <input id="issueDate" type="date" value={form.issueDate} onChange={(event) => updateText("issueDate", event.target.value)} className={textInputClass} required />
              </div>
              <div>
                <label className={labelClass} htmlFor="expirationDate">Expiration date <span className="text-red-600">*</span></label>
                <input id="expirationDate" type="date" value={form.expirationDate} onChange={(event) => updateText("expirationDate", event.target.value)} className={textInputClass} required />
              </div>
              <div>
                <label className={labelClass} htmlFor="documentDiscriminator">Document discriminator (DD) <span className="text-red-600">*</span></label>
                <input id="documentDiscriminator" value={form.documentDiscriminator} onChange={(event) => updateText("documentDiscriminator", event.target.value.toUpperCase())} className={`${textInputClass} font-mono`} autoComplete="off" required />
              </div>
              <div>
                <label className={labelClass} htmlFor="secretaryOfState">Secretary of State name <span className="text-red-600">*</span></label>
                <input id="secretaryOfState" value={form.secretaryOfState} onChange={(event) => updateText("secretaryOfState", event.target.value)} className={textInputClass} placeholder="Jesse White" autoComplete="off" required />
              </div>
            </div>

            <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-start gap-3">
                <input id="limitedTerm" type="checkbox" checked={form.limitedTerm} onChange={(event) => setForm((current) => ({ ...current, limitedTerm: event.target.checked }))} className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600" />
                <div>
                  <label htmlFor="limitedTerm" className="text-sm font-semibold text-slate-800">Limited Term card</label>
                  <p className="mt-1 text-xs leading-5 text-slate-500">Leave unchecked for a standard card. This changes the birthday expiration warning.</p>
                </div>
              </div>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelClass} htmlFor="heightInches">Height in inches <span className="font-normal text-slate-500">(optional)</span></label>
                  <input id="heightInches" inputMode="numeric" value={form.heightInches} onChange={(event) => updateText("heightInches", event.target.value)} className={textInputClass} placeholder="68" autoComplete="off" />
                </div>
                <div>
                  <label className={labelClass} htmlFor="weightPounds">Weight in pounds <span className="font-normal text-slate-500">(optional)</span></label>
                  <input id="weightPounds" inputMode="numeric" value={form.weightPounds} onChange={(event) => updateText("weightPounds", event.target.value)} className={textInputClass} placeholder="170" autoComplete="off" />
                </div>
              </div>
            </div>

            {error && <div role="alert" className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>}

            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button type="button" onClick={handleClear} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">Clear form</button>
              <button type="submit" disabled={isSubmitting} className="rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60">
                {isSubmitting ? "Checking consistency…" : "Check license"}
              </button>
            </div>
          </form>
        </section>

        <section>
          {!result && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white/70 p-8 text-center lg:mt-[4.6rem]">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-2xl text-blue-700">✓</div>
              <h2 className="mt-4 text-lg font-semibold text-slate-900">Your results will appear here</h2>
              <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-500">Submit the front-of-card fields to receive a pass, fail, or manual-review result with reasons for every rule.</p>
            </div>
          )}
          {result && <ResultPanel result={result} />}
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-5 text-center text-xs leading-5 text-slate-500 sm:px-6 lg:px-8">
          Use only with the card holder’s knowledge. Follow applicable law (for example, I-9 rules prohibit demanding specific documents).
        </div>
      </footer>
    </div>
  );
}
