"use client";

import { useActionState, useState } from "react";
import { FormError } from "@/components/FormError";
import { useI18n } from "@/i18n/client";
import type { CompanyProfile } from "@/server/services/company";
import { saveCompanyAction } from "../actions";

const MAX_LOGO = 300 * 1024;

export function CompanyForm({ company, canEdit }: { company: CompanyProfile; canEdit: boolean }) {
  const { t } = useI18n();
  const s = t.settings;
  const [result, action, pending] = useActionState(saveCompanyAction, undefined);
  const [logo, setLogo] = useState(company.logo ?? "");
  const [logoError, setLogoError] = useState(false);

  function pickLogo(file?: File) {
    setLogoError(false);
    if (!file) return;
    if (file.size > MAX_LOGO || !/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type)) return setLogoError(true);
    const reader = new FileReader();
    reader.onload = () => setLogo(String(reader.result));
    reader.readAsDataURL(file);
  }

  const field = (name: keyof CompanyProfile, label: string, dir?: "ltr") => (
    <div key={name}>
      <label className="label">{label}</label>
      <input
        className="input"
        name={name}
        defaultValue={company[name] ?? ""}
        dir={dir}
        disabled={!canEdit}
        required={name === "nameAr"}
      />
    </div>
  );

  return (
    <form action={action} className="card space-y-5" data-testid="company-form">
      <div className="flex flex-wrap items-center gap-5">
        <div className="flex h-24 w-40 items-center justify-center rounded-xl border border-dashed border-stone-300 bg-stone-50">
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt={s.logo} className="max-h-20 max-w-36 object-contain" />
          ) : (
            <span className="text-xs text-stone-400">{s.logo}</span>
          )}
        </div>
        {canEdit && (
          <div className="space-y-2 text-sm">
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              onChange={(e) => pickLogo(e.target.files?.[0])}
            />
            <p className={logoError ? "text-red-600" : "text-xs text-stone-500"}>
              {logoError ? t.errors.logoInvalid : s.logoHint}
            </p>
            {logo && (
              <button type="button" className="text-xs text-red-600 hover:underline" onClick={() => setLogo("")}>
                {s.removeLogo}
              </button>
            )}
          </div>
        )}
        <input type="hidden" name="logo" value={logo} />
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {field("nameAr", s.nameAr)}
        {field("nameEn", s.nameEn, "ltr")}
        {field("crNumber", s.crNumber, "ltr")}
        {field("vatNumber", s.vatNumber, "ltr")}
        {field("addressAr", s.addressAr)}
        {field("addressEn", s.addressEn, "ltr")}
        {field("phone", s.phone, "ltr")}
        {field("email", s.email, "ltr")}
        {field("website", s.website, "ltr")}
      </div>
      {canEdit && (
        <div className="flex items-center gap-3">
          <button className="btn" disabled={pending}>
            {s.save}
          </button>
          {result?.ok && <span className="text-sm text-emerald-700">{s.saved}</span>}
          <FormError result={result} />
        </div>
      )}
    </form>
  );
}
