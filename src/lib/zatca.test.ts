import { describe, expect, it } from "vitest";
import { decodeZatcaQr, zatcaQrPayload } from "./zatca";

describe("zatcaQrPayload", () => {
  it("يرمّز الحقول الخمسة بصيغة TLV ويمكن فكها", () => {
    const ts = new Date("2026-12-19T10:30:00Z");
    const qr = zatcaQrPayload({
      sellerName: "مجوهرات سبيكة",
      vatNumber: "300000000000003",
      timestamp: ts,
      total: 2403.21,
      vatAmount: 313.46,
    });
    expect(decodeZatcaQr(qr)).toEqual({
      1: "مجوهرات سبيكة",
      2: "300000000000003",
      3: "2026-12-19T10:30:00.000Z",
      4: "2403.21",
      5: "313.46",
    });
  });

  it("يحسب الطول بالبايت وليس بعدد الحروف (العربية حرفان لكل حرف)", () => {
    const qr = Buffer.from(
      zatcaQrPayload({ sellerName: "ذهب", vatNumber: "1", timestamp: new Date(0), total: 0, vatAmount: 0 }),
      "base64",
    );
    expect(qr[0]).toBe(1);
    expect(qr[1]).toBe(6);
  });
});
