/**
 * رمز QR للفاتورة الضريبية المبسطة حسب متطلبات هيئة الزكاة والضريبة والجمارك (المرحلة الأولى):
 * خمسة حقول بصيغة TLV (الوسم، الطول، القيمة) ثم ترميز Base64.
 */

export type ZatcaQrInput = {
  sellerName: string;
  vatNumber: string;
  timestamp: Date;
  total: number; // الإجمالي شامل الضريبة
  vatAmount: number;
};

function tlv(tag: number, value: string) {
  const bytes = Buffer.from(value, "utf8");
  if (bytes.length > 255) throw new Error(`ZATCA field ${tag} is too long`);
  return Buffer.concat([Buffer.from([tag, bytes.length]), bytes]);
}

export function zatcaQrPayload(i: ZatcaQrInput) {
  return Buffer.concat([
    tlv(1, i.sellerName),
    tlv(2, i.vatNumber),
    tlv(3, i.timestamp.toISOString()),
    tlv(4, i.total.toFixed(2)),
    tlv(5, i.vatAmount.toFixed(2)),
  ]).toString("base64");
}

/** فك الترميز، يُستخدم في الاختبارات وللتحقق */
export function decodeZatcaQr(base64: string) {
  const buf = Buffer.from(base64, "base64");
  const out: Record<number, string> = {};
  for (let i = 0; i < buf.length;) {
    const tag = buf[i];
    const len = buf[i + 1];
    out[tag] = buf.subarray(i + 2, i + 2 + len).toString("utf8");
    i += 2 + len;
  }
  return out;
}
