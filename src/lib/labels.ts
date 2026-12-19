import type { ItemStatus } from "@prisma/client";

export const STATUS_LABELS: Record<ItemStatus, string> = {
  IN_STOCK: "في المخزن",
  SOLD: "مباع",
  RESERVED: "محجوز",
  SCRAPPED: "للصهر",
};
