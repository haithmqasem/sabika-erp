"use client";

import { useActionState } from "react";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import { useI18n } from "@/i18n/client";
import { login } from "./actions";

export default function LoginPage() {
  const { t } = useI18n();
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-stone-900 to-stone-700 p-4">
      <LanguageSwitch className="absolute end-4 top-4 rounded-lg px-3 py-1 text-sm text-stone-300 hover:bg-stone-800" />
      <form action={action} className="card w-full max-w-sm space-y-4">
        <div className="text-center">
          <div className="text-gold-600 text-3xl font-bold">{t.appName}</div>
          <p className="mt-1 text-sm text-stone-500">{t.tagline}</p>
        </div>
        <div>
          <label className="label" htmlFor="username">
            {t.login.username}
          </label>
          <input
            className="input"
            id="username"
            name="username"
            required
            autoFocus
            defaultValue={state?.username}
            key={state?.username}
          />
        </div>
        <div>
          <label className="label" htmlFor="password">
            {t.login.password}
          </label>
          <input className="input" id="password" name="password" type="password" required />
        </div>
        {state?.error && <p className="rounded-lg bg-red-50 p-2 text-sm text-red-700">{t.login.invalid}</p>}
        <button className="btn w-full" disabled={pending}>
          {pending ? t.login.pending : t.login.submit}
        </button>
      </form>
    </main>
  );
}
