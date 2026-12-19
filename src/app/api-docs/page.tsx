import type { Metadata } from "next";
import { ApiReference } from "./ApiReference";

export const metadata: Metadata = { title: "Sabika API" };

/** توثيق API تفاعلي: يمكن تجربة الطلبات مباشرة بإدخال المفتاح */
export default function ApiDocsPage() {
  return (
    <div dir="ltr" lang="en" className="min-h-screen bg-white">
      <ApiReference />
    </div>
  );
}
