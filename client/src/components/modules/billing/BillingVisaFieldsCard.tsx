"use client";

import type { Dispatch, ReactNode, SetStateAction } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Label } from "@/components/ui/label";

const inputCls = "h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400";
const RV_VALIDITY_OPTIONS = ["1 Year", "2 Years", "3 Years"];

type VisaRow = Record<string, any>;

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col">
      <Label className="mb-1 text-xs text-slate-600">{label}</Label>
      {children}
    </div>
  );
}

function RvTypeSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <select value={value ?? ""} onChange={(e) => onChange(e.target.value)} className={inputCls}>
      <option value="">— Select —</option>
      <option value="FIRST_ISSUANCE">First Issuance</option>
      <option value="EXTENSION">Extension</option>
    </select>
  );
}

function RvValiditySelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <select value={value ?? ""} onChange={(e) => onChange(e.target.value)} className={inputCls}>
      <option value="">— Select —</option>
      {value && !RV_VALIDITY_OPTIONS.includes(value) && <option value={value}>{value}</option>}
      {RV_VALIDITY_OPTIONS.map((opt) => (
        <option key={opt} value={opt}>{opt}</option>
      ))}
    </select>
  );
}

const isSelf = (visa: VisaRow) => (visa.relationWithCandidate || "SELF") === "SELF";

/** The part of a visa record an HR Data Analyst may edit: LEP / RVP data, or LEP only for candidates. */
export default function BillingVisaFieldsCard({
  visas,
  setVisas,
  lepOnly = false,
}: {
  visas: VisaRow[];
  setVisas: Dispatch<SetStateAction<any[]>>;
  lepOnly?: boolean;
}) {
  const updateVisa = (vi: number, change: (visa: VisaRow) => VisaRow) =>
    setVisas((list) => list.map((v, i) => (i === vi ? change(v) : v)));
  const setField = (vi: number, field: string, value: string) =>
    updateVisa(vi, (v) => ({ ...v, [field]: value }));
  const setPreviousRv = (vi: number, ri: number, field: string, value: string) =>
    updateVisa(vi, (v) => ({
      ...v,
      previousResidenceVisas: v.previousResidenceVisas.map((rv: VisaRow, j: number) =>
        j === ri ? { ...rv, [field]: value } : rv,
      ),
    }));
  const setLeHistories = (vi: number, change: (rows: VisaRow[]) => VisaRow[]) =>
    updateVisa(vi, (v) => ({ ...v, leHistories: change(v.leHistories ?? []) }));

  const dateInput = (vi: number, visa: VisaRow, field: string) => (
    <input
      type="date"
      value={visa[field] ?? ""}
      onChange={(e) => setField(vi, field, e.target.value)}
      className={inputCls}
    />
  );

  // Rows not saved yet have no id, so there is nothing to submit a change against.
  const savedVisas = visas.map((visa, vi) => ({ visa, vi })).filter(({ visa }) => visa.id);

  return (
    <div className="rounded-xl border border-blue-200 bg-white">
      <div className="border-b border-slate-100 px-5 py-3">
        <h3 className="text-sm font-semibold text-slate-700">
          {lepOnly ? "LEP Billing Data" : "LEP / RVP Billing Data"}
        </h3>
        <p className="mt-0.5 text-xs text-slate-500">These changes apply after Visa Team Head approval.</p>
      </div>
      <div className="space-y-4 p-5">
        {savedVisas.length === 0 && <p className="text-sm text-slate-500">No visa records yet.</p>}
        {savedVisas.map(({ visa, vi }) => (
          <div key={visa.id} className="rounded-lg border border-slate-200 bg-slate-50/50 p-4">
            <p className="mb-3 text-sm font-medium text-slate-700">
              {isSelf(visa) ? "Self" : `${visa.relationWithCandidate} — ${visa.passportFullName || "Dependent"}`}
            </p>

            <>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {!isSelf(visa) && (
                    <>
                      <Field label="Passport Full Name">
                        <input value={visa.passportFullName ?? ""} onChange={(e) => setField(vi, "passportFullName", e.target.value)} className={inputCls} />
                      </Field>
                      <Field label="Passport Number">
                        <input value={visa.passportNumber ?? ""} onChange={(e) => setField(vi, "passportNumber", e.target.value)} className={inputCls} />
                      </Field>
                    </>
                  )}
                  {lepOnly && (
                    <Field label="LE Type">
                      <select value={visa.landingEndorsementType ?? ""} onChange={(e) => setField(vi, "landingEndorsementType", e.target.value)} className={inputCls}>
                        <option value="">— Select —</option>
                        <option value="FIRST_ISSUANCE">First Issuance</option>
                        <option value="REAPPLY">Reapply</option>
                      </select>
                    </Field>
                  )}
                  <Field label="LE Issued Date">{dateInput(vi, visa, "landingEndorsementIssuedDate")}</Field>
                  {!lepOnly && (
                    <>
                      <Field label="RV Application Type">
                        <RvTypeSelect value={visa.residenceVisaApplicationType} onChange={(v) => setField(vi, "residenceVisaApplicationType", v)} />
                      </Field>
                      <Field label="RV Issued Date">{dateInput(vi, visa, "residenceVisaIssuedDate")}</Field>
                      <Field label="RV Payment Date">{dateInput(vi, visa, "residenceVisaPaymentDate")}</Field>
                      <Field label="RV Validity Period">
                        <RvValiditySelect value={visa.residenceVisaValidityPeriod} onChange={(v) => setField(vi, "residenceVisaValidityPeriod", v)} />
                      </Field>
                    </>
                  )}
                </div>

                {!lepOnly && (
                  <>
                    <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wider text-slate-500">Previous Residence Visas</p>
                    {(visa.previousResidenceVisas ?? []).map((rv: VisaRow, ri: number) => (
                      <div key={rv.id ?? `new-${ri}`} className="mb-2 rounded-md border border-slate-200 bg-white p-3">
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                          <Field label="Visa Number *">
                            <input value={rv.visaNumber ?? ""} onChange={(e) => setPreviousRv(vi, ri, "visaNumber", e.target.value)} className={inputCls} />
                          </Field>
                          <Field label="Application Type">
                            <RvTypeSelect value={rv.residenceVisaApplicationType} onChange={(v) => setPreviousRv(vi, ri, "residenceVisaApplicationType", v)} />
                          </Field>
                          <Field label="Issued Date *">
                            <input type="date" value={rv.issuedDate ?? ""} onChange={(e) => setPreviousRv(vi, ri, "issuedDate", e.target.value)} className={inputCls} />
                          </Field>
                          <Field label="Payment Date">
                            <input type="date" value={rv.visaPaymentDate ?? ""} onChange={(e) => setPreviousRv(vi, ri, "visaPaymentDate", e.target.value)} className={inputCls} />
                          </Field>
                          <Field label="Expiry Date *">
                            <input type="date" value={rv.expiryDate ?? ""} onChange={(e) => setPreviousRv(vi, ri, "expiryDate", e.target.value)} className={inputCls} />
                          </Field>
                          <Field label="Validity Period">
                            <RvValiditySelect value={rv.residenceVisaValidityPeriod} onChange={(v) => setPreviousRv(vi, ri, "residenceVisaValidityPeriod", v)} />
                          </Field>
                        </div>
                        {!rv.id && (
                          <button
                            type="button"
                            onClick={() =>
                              updateVisa(vi, (v) => ({
                                ...v,
                                previousResidenceVisas: v.previousResidenceVisas.filter((_: VisaRow, j: number) => j !== ri),
                              }))
                            }
                            className="mt-2 flex items-center gap-1 text-xs text-red-600 hover:text-red-800"
                          >
                            <Trash2 size={13} /> Remove
                          </button>
                        )}
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        updateVisa(vi, (v) => ({
                          ...v,
                          previousResidenceVisas: [...(v.previousResidenceVisas ?? []), { visaNumber: "", issuedDate: "", expiryDate: "" }],
                        }))
                      }
                      className="mt-1 flex items-center gap-1.5 rounded-md border border-dashed border-slate-300 px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                    >
                      <Plus size={14} />
                      Add Previous Residence Visa
                    </button>
                  </>
                )}
            </>

            <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wider text-slate-500">LE History</p>
            {(visa.leHistories ?? []).map((h: VisaRow, hi: number) => (
              <div key={h.id ?? `new-${hi}`} className="mb-2 flex items-end gap-3 rounded-md border border-slate-200 bg-white p-3">
                <div className="w-56">
                  <Field label="LE Issue Date">
                    <input
                      type="date"
                      value={h.leIssueDate ?? ""}
                      onChange={(e) =>
                        setLeHistories(vi, (rows) =>
                          rows.map((row, j) => (j === hi ? { ...row, leIssueDate: e.target.value } : row)),
                        )
                      }
                      className={inputCls}
                    />
                  </Field>
                </div>
                <button
                  type="button"
                  onClick={() => setLeHistories(vi, (rows) => rows.filter((_, j) => j !== hi))}
                  className="flex items-center gap-1 pb-2 text-xs text-red-600 hover:text-red-800"
                >
                  <Trash2 size={13} /> Remove
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => setLeHistories(vi, (rows) => [...rows, { leIssueDate: "" }])}
              className="mt-1 flex items-center gap-1.5 rounded-md border border-dashed border-slate-300 px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            >
              <Plus size={14} />
              Add LE History
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

const leHistoriesPayload = (visa: VisaRow) =>
  (visa.leHistories ?? [])
    .filter((h: VisaRow) => h.leIssueDate)
    .map((h: VisaRow) => ({ ...(h.id ? { id: h.id } : {}), leIssueDate: h.leIssueDate }));

const lepFieldsPayload = (v: VisaRow) => ({
  id: v.id,
  landingEndorsementIssuedDate: v.landingEndorsementIssuedDate || null,
  ...(!isSelf(v) && v.passportFullName?.trim() ? { passportFullName: v.passportFullName } : {}),
  ...(!isSelf(v) && v.passportNumber?.trim() ? { passportNumber: v.passportNumber } : {}),
  leHistories: leHistoriesPayload(v),
});

/** Names the first previous RV missing a required value, so it isn't sent half-filled. */
export function findIncompletePreviousRv(visas: VisaRow[]) {
  for (const visa of visas.filter((v) => v.id)) {
    for (const rv of visa.previousResidenceVisas ?? []) {
      if (!rv.visaNumber?.trim() || !rv.issuedDate || !rv.expiryDate) {
        return isSelf(visa) ? "Self" : visa.passportFullName || "Dependent";
      }
    }
  }
  return null;
}

/** Candidate request body: each saved visa's LEP fields. */
export function buildCandidateLepPayload(visas: VisaRow[]) {
  return visas.filter((v) => v.id).map((v) => ({
    ...lepFieldsPayload(v),
    landingEndorsementType: v.landingEndorsementType || null,
  }));
}

/** Employee request body: each saved visa's LEP / RVP fields. */
export function buildVisaBillingPayload(visas: VisaRow[]) {
  return visas
    .filter((v) => v.id)
    .map((v) => ({
      ...lepFieldsPayload(v),
      residenceVisaApplicationType: v.residenceVisaApplicationType || null,
      residenceVisaIssuedDate: v.residenceVisaIssuedDate || null,
      residenceVisaPaymentDate: v.residenceVisaPaymentDate || null,
      residenceVisaValidityPeriod: v.residenceVisaValidityPeriod || null,
      previousResidenceVisas: (v.previousResidenceVisas ?? [])
        .map((rv: VisaRow) => ({
          ...(rv.id ? { id: rv.id } : {}),
          visaNumber: rv.visaNumber,
          residenceVisaApplicationType: rv.residenceVisaApplicationType || null,
          issuedDate: rv.issuedDate,
          expiryDate: rv.expiryDate,
          visaPaymentDate: rv.visaPaymentDate || null,
          residenceVisaValidityPeriod: rv.residenceVisaValidityPeriod || null,
        })),
    }));
}
