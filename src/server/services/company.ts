import "server-only";
import { cache } from "react";
import { z } from "zod";
import { company as envCompany } from "@/lib/company";
import { db } from "@/lib/db";
import { audit } from "../audit";
import { assertCan, type Actor } from "../auth";
import { parseInput } from "../validate";

const opt = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((s) => s || null);

/** الشعار data URL لصورة فقط، بحجم معقول للطباعة */
const LOGO = /^data:image\/(png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/;

export const CompanyInput = z.object({
  nameAr: z.string().trim().min(1, "nameRequired").max(150),
  nameEn: opt(150),
  crNumber: opt(30),
  vatNumber: opt(20),
  addressAr: opt(300),
  addressEn: opt(300),
  phone: opt(30),
  email: z
    .union([z.literal(""), z.email()])
    .optional()
    .nullable()
    .transform((s) => s || null),
  website: opt(120),
  logo: z
    .string()
    .max(420_000, "logoInvalid")
    .regex(LOGO, "logoInvalid")
    .optional()
    .nullable()
    .or(z.literal("").transform(() => null)),
});

export type CompanyProfile = {
  nameAr: string;
  nameEn: string | null;
  crNumber: string | null;
  vatNumber: string | null;
  addressAr: string | null;
  addressEn: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  logo: string | null;
};

/** بيانات المنشأة للطباعة؛ متاحة لكل مستخدم مسجّل (لا تحتوي أسراراً). تُخزَّن مؤقتاً لكل طلب */
export const getCompany = cache(async (): Promise<CompanyProfile> => {
  const c = await db.company.findUnique({ where: { id: "main" } });
  if (c) return c;
  return {
    nameAr: envCompany.nameAr,
    nameEn: envCompany.nameEn,
    crNumber: null,
    vatNumber: envCompany.vatNumber,
    addressAr: envCompany.address || null,
    addressEn: null,
    phone: null,
    email: null,
    website: null,
    logo: null,
  };
});

export async function updateCompany(actor: Actor, input: z.input<typeof CompanyInput>) {
  assertCan(actor, "settings.manage");
  const data = parseInput(CompanyInput, input);
  return db.$transaction(async (tx) => {
    const c = await tx.company.upsert({ where: { id: "main" }, create: { id: "main", ...data }, update: data });
    await audit(tx, actor, "company.update", "Company", c.id, { ...data, logo: data.logo ? "(image)" : null });
    return c;
  });
}
