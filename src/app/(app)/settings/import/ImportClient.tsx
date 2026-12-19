"use client";

import { useState } from "react";
import { fill } from "@/i18n";
import { useI18n } from "@/i18n/client";
import type { ErrorCode } from "@/server/errors";

type Entity = { key: string; columns: { key: string; required?: boolean }[]; groupBy: string | null };
type RowResult = { row: number; ok: boolean; error?: ErrorCode; vars?: Record<string, string> };
type Result = { dryRun: boolean; committed: boolean; total: number; ok: number; failed: number; rows: RowResult[] };
type Ui = ReturnType<typeof useI18n>["t"]["importUi"];

const entityName = (ui: Ui, k: string) => ui.entities[k as keyof Ui["entities"]] ?? k;
const columnName = (ui: Ui, k: string) => ui.columns[k as keyof Ui["columns"]] ?? k;

/** أعمدة القالب مع الإلزامي والقيم المسموحة */
function Columns({ entity, allowed }: { entity: Entity; allowed: Record<string, string[]> }) {
  const { t } = useI18n();
  const ui = t.importUi;
  return (
    <div className="space-y-2 text-sm">
      <p className="text-stone-500">{ui.hints[entity.key as keyof Ui["hints"]]}</p>
      <div className="flex flex-wrap gap-2">
        {entity.columns.map((c) => (
          <span
            key={c.key}
            className="badge"
            title={allowed[c.key] ? `${ui.allowed}: ${allowed[c.key].join(" / ")}` : undefined}
          >
            {columnName(ui, c.key)}
            {c.required && " *"}
            {allowed[c.key] && <span className="text-stone-400"> ({allowed[c.key].join("/")})</span>}
          </span>
        ))}
      </div>
      <p className="text-xs text-stone-500">
        {ui.required}
        {entity.groupBy === "*" && ` · ${ui.wholeFile}`}
        {entity.groupBy && entity.groupBy !== "*" && ` · ${ui.grouped}`}
      </p>
    </div>
  );
}

function Results({ result }: { result: Result }) {
  const { t } = useI18n();
  const ui = t.importUi;
  const [onlyErrors, setOnlyErrors] = useState(result.failed > 0);
  const rows = onlyErrors ? result.rows.filter((r) => !r.ok) : result.rows;
  return (
    <div className="card space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={result.failed ? "font-medium text-amber-700" : "font-medium text-emerald-700"}>
          {fill(result.committed ? ui.summaryDone : ui.summaryPreview, {
            ok: result.ok,
            failed: result.failed,
            total: result.total,
          })}
          {!result.dryRun && !result.committed && (
            <span className="block text-red-600">{t.errors.importRolledBack}</span>
          )}
        </p>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={onlyErrors} onChange={(e) => setOnlyErrors(e.target.checked)} />
          {ui.onlyErrors}
        </label>
      </div>
      <table className="table">
        <thead>
          <tr>
            <th>{ui.row}</th>
            <th>{ui.status}</th>
            <th>{ui.field}</th>
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, 500).map((r) => (
            <tr key={r.row}>
              <td className="num">{r.row}</td>
              <td className={r.ok ? "text-emerald-700" : "text-red-600"}>
                {r.ok
                  ? result.committed
                    ? ui.imported
                    : ui.valid
                  : fill(t.errors[r.error!] ?? ui.failed, r.vars ?? {})}
              </td>
              <td className="text-xs text-stone-500">{r.vars?.field ?? ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ImportClient({ entities, allowed }: { entities: Entity[]; allowed: Record<string, string[]> }) {
  const { t } = useI18n();
  const ui = t.importUi;
  const [key, setKey] = useState(entities[0].key);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const entity = entities.find((e) => e.key === key)!;

  async function send(dryRun: boolean) {
    if (!file) return;
    setBusy(true);
    setError(null);
    const body = new FormData();
    body.set("entity", key);
    body.set("file", file);
    body.set("dryRun", dryRun ? "1" : "0");
    try {
      const res = await fetch("/settings/import/upload", { method: "POST", body });
      const data = await res.json();
      if (!res.ok) {
        setResult(null);
        setError(fill(t.errors[data.error as ErrorCode] ?? t.errors.internal, data.vars ?? {}));
      } else setResult(data);
    } catch {
      setError(t.errors.internal);
    } finally {
      setBusy(false);
    }
  }

  const previewOk = result?.dryRun && result.failed === 0;
  return (
    <div className="space-y-4">
      <div className="card space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="block">
            <span className="label">{ui.type}</span>
            <select
              className="input"
              value={key}
              onChange={(e) => {
                setKey(e.target.value);
                setResult(null);
                setError(null);
              }}
            >
              {entities.map((e) => (
                <option key={e.key} value={e.key}>
                  {entityName(ui, e.key)}
                </option>
              ))}
            </select>
          </label>
          <a className="btn-ghost" href={`/settings/import/template/${key}`}>
            {ui.template}
          </a>
        </div>
        <Columns entity={entity} allowed={allowed} />
        <div className="flex flex-wrap items-end gap-3">
          <label className="block">
            <span className="label">{ui.file}</span>
            <input
              type="file"
              name="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="input"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setResult(null);
              }}
            />
          </label>
          <button type="button" className="btn-ghost" disabled={!file || busy} onClick={() => send(true)}>
            {ui.preview}
          </button>
          <button type="button" className="btn" disabled={!file || busy || !previewOk} onClick={() => send(false)}>
            {ui.run}
          </button>
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>
      {result && <Results key={`${result.dryRun}-${result.ok}-${result.failed}`} result={result} />}
    </div>
  );
}
