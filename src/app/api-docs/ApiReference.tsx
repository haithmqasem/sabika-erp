"use client";

import { ApiReferenceReact } from "@scalar/api-reference-react";
import "@scalar/api-reference-react/style.css";

export function ApiReference() {
  return (
    <ApiReferenceReact
      configuration={{
        url: "/api/openapi.json",
        // إخفاء أدوات Scalar التجارية (النشر، توليد SDK، المساعد الذكي) فهي خدمات خارجية لا تخص النظام
        showDeveloperTools: "never",
        agent: { disabled: true },
        defaultHttpClient: { targetKey: "shell", clientKey: "curl" },
        metaData: { title: "Sabika API" },
      }}
    />
  );
}
