"use client";

import { useActionState } from "react";
import { login } from "./actions";

export default function LoginPage() {
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-stone-900 to-stone-700 p-4">
      <form action={action} className="card w-full max-w-sm space-y-4">
        <div className="text-center">
          <div className="text-3xl font-bold text-gold-600">سبيكة</div>
          <p className="mt-1 text-sm text-stone-500">نظام إدارة الذهب والمجوهرات</p>
        </div>
        <div>
          <label className="label" htmlFor="username">اسم المستخدم</label>
          <input className="input" id="username" name="username" required autoFocus defaultValue={state?.username} key={state?.username} />
        </div>
        <div>
          <label className="label" htmlFor="password">كلمة المرور</label>
          <input className="input" id="password" name="password" type="password" required />
        </div>
        {state?.error && <p className="rounded-lg bg-red-50 p-2 text-sm text-red-700">{state.error}</p>}
        <button className="btn w-full" disabled={pending}>{pending ? "جارٍ الدخول..." : "دخول"}</button>
      </form>
    </main>
  );
}
