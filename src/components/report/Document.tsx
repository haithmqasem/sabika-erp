import type { ReactNode } from "react";
import { fill, type Dict, type Locale } from "@/i18n";
import { fmtDay, fmtHijri } from "@/lib/format";
import type { CompanyProfile } from "@/server/services/company";

type Ctx = { t: Dict; locale: Locale };

/** صف بيانات المنشأة بلغة واحدة: الاسم، السجل التجاري، الرقم الضريبي */
function CompanyBlock({
  name,
  cr,
  vat,
  crLabel,
  vatLabel,
  dir,
}: {
  name: string;
  cr: string | null;
  vat: string | null;
  crLabel: string;
  vatLabel: string;
  dir: "rtl" | "ltr";
}) {
  return (
    <div dir={dir} className="space-y-1 text-start">
      <div className="text-ink text-base font-bold">{name}</div>
      {cr && (
        <div className="text-xs text-stone-600">
          {crLabel}: <span className="font-mono">{cr}</span>
        </div>
      )}
      {vat && (
        <div className="text-xs text-stone-600">
          {vatLabel}: <span className="font-mono">{vat}</span>
        </div>
      )}
    </div>
  );
}

/**
 * رأس المستند الرسمي: المنشأة بالعربية والإنجليزية على الجانبين والشعار في الوسط،
 * ثم عنوان التقرير باللغتين وبيانات الفترة والطباعة. الترتيب ثابت في اللغتين كالمستندات الرسمية.
 */
export function DocHeader({
  t,
  locale,
  company,
  titleAr,
  titleEn,
  period,
  meta = [],
  printedBy,
}: Ctx & {
  company: CompanyProfile;
  titleAr: string;
  titleEn: string;
  period?: string;
  meta?: { label: string; value: ReactNode }[];
  printedBy?: string;
}) {
  const r = t.reportsUi;
  const now = new Date();
  return (
    <header className="space-y-4">
      <div dir="ltr" className="border-ink grid grid-cols-[1fr_auto_1fr] items-center gap-4 border-b-2 pb-4">
        <CompanyBlock
          dir="ltr"
          name={company.nameEn || company.nameAr}
          cr={company.crNumber}
          vat={company.vatNumber}
          crLabel="C.R"
          vatLabel="VAT No."
        />
        <div className="flex flex-col items-center gap-2">
          {company.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={company.logo} alt="" className="max-h-16 max-w-40 object-contain" />
          ) : (
            <div className="text-gold-600 text-2xl font-black tracking-wide">{company.nameAr}</div>
          )}
        </div>
        <div className="flex justify-end">
          <CompanyBlock
            dir="rtl"
            name={company.nameAr}
            cr={company.crNumber}
            vat={company.vatNumber}
            crLabel="س.ت"
            vatLabel="الرقم الضريبي"
          />
        </div>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1 text-xs text-stone-600">
          {period && <div className="font-medium text-stone-800">{period}</div>}
          {meta.map((m) => (
            <div key={m.label}>
              <span className="text-stone-500">{m.label}:</span> <span className="text-stone-800">{m.value}</span>
            </div>
          ))}
        </div>
        <div className="doc-band bg-ink text-gold-100 rounded-lg px-8 py-2 text-center shadow-sm">
          <div className="text-base leading-tight font-bold">{titleAr}</div>
          <div className="text-gold-100/80 text-xs tracking-wide" dir="ltr">
            {titleEn}
          </div>
        </div>
        <div className="space-y-1 text-end text-xs text-stone-600">
          <div>
            <span className="text-stone-500">{r.printedOn}:</span> {fmtDay(now, locale)}
          </div>
          <div>{fmtHijri(now, locale)}</div>
          {printedBy && (
            <div>
              <span className="text-stone-500">{r.printedBy}:</span> {printedBy}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

/** شبكة بيانات المستند (اسم الحساب، رقمه...) كخانات بعنوان وقيمة */
export function InfoGrid({ items }: { items: { label: string; value: ReactNode; wide?: boolean }[] }) {
  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-stone-200 bg-stone-200 md:grid-cols-4">
      {items.map((i) => (
        <div key={i.label} className={`bg-white px-3 py-2 ${i.wide ? "col-span-2" : ""}`}>
          <div className="doc-label">{i.label}</div>
          <div className="text-sm font-semibold text-stone-900">{i.value}</div>
        </div>
      ))}
    </div>
  );
}

/** بطاقات الملخص أسفل التقرير؛ البطاقة المميزة (الرصيد الختامي) بلون داكن */
export function SummaryCards({
  items,
}: {
  items: { label: string; value: ReactNode; hint?: ReactNode; highlight?: boolean }[];
}) {
  return (
    <div className="doc-keep grid grid-cols-2 gap-3 md:grid-cols-4">
      {items.map((i) => (
        <div
          key={i.label}
          className={
            i.highlight
              ? "doc-band bg-ink text-gold-100 rounded-xl px-4 py-3"
              : "rounded-xl border border-stone-200 bg-stone-50 px-4 py-3"
          }
        >
          <div className={`text-xs ${i.highlight ? "text-gold-100/80" : "text-stone-500"}`}>{i.label}</div>
          <div className="mt-1 text-lg font-bold tabular-nums" dir="ltr">
            {i.value}
          </div>
          {i.hint && <div className={`text-xs ${i.highlight ? "text-gold-100/80" : "text-stone-500"}`}>{i.hint}</div>}
        </div>
      ))}
    </div>
  );
}

/** المبلغ كتابةً */
export function AmountInWords({ label, words }: { label: string; words: string }) {
  return (
    <div className="doc-keep border-gold-100 bg-gold-50 flex flex-wrap items-center gap-3 rounded-xl border px-4 py-2 text-sm">
      <span className="text-gold-800 font-semibold">{label}:</span>
      <span className="text-stone-800">{words}</span>
    </div>
  );
}

/** خانات التوقيع والختم */
export function Signatures({ t }: Ctx) {
  const r = t.reportsUi;
  return (
    <div className="doc-keep grid grid-cols-3 gap-8 pt-10 text-center text-sm">
      {[r.accountant, r.financialManager, r.generalManager].map((s) => (
        <div key={s}>
          <div className="text-stone-600">{s}</div>
          <div className="mx-auto mt-10 w-4/5 border-t border-dotted border-stone-400" />
        </div>
      ))}
    </div>
  );
}

/** تذييل بعنوان المنشأة وبيانات التواصل */
export function DocFooter({ company, locale }: { company: CompanyProfile; locale: Locale }) {
  const address = (locale === "en" && company.addressEn) || company.addressAr || company.addressEn;
  const parts = [address, company.phone, company.email, company.website].filter(Boolean);
  if (!parts.length) return null;
  return (
    <footer className="border-t border-stone-200 pt-3 text-center text-xs text-stone-500">{parts.join("  ·  ")}</footer>
  );
}

/** "الفترة من ... إلى ..." */
export function periodText(t: Dict, locale: Locale, from?: string, to?: string) {
  const r = t.reportsUi;
  return fill(r.periodRange, {
    from: from ? fmtDay(new Date(from), locale) : r.sinceStart,
    to: to ? fmtDay(new Date(to), locale) : fmtDay(new Date(), locale),
  });
}
