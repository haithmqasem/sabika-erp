import "server-only";
import readXlsxFile from "read-excel-file/node";
import writeXlsxFile, { type Row } from "write-excel-file/node";

export type Cell = string | number | Date | null | undefined;

/** ملف xlsx من صف عناوين وصفوف بيانات؛ العناوين بخط عريض، واتجاه الورقة حسب اللغة */
export async function toXlsx(sheet: string, header: string[], rows: Cell[][], rtl: boolean) {
  const data: Row[] = [
    header.map((h) => ({ value: h, fontWeight: "bold" as const, backgroundColor: "#F4EBC9" })),
    ...rows.map((r) => r.map((v) => (v === undefined ? null : v))),
  ];
  return writeXlsxFile(data, {
    sheet: sheet.slice(0, 31),
    rightToLeft: rtl,
    columns: header.map((h) => ({ width: Math.min(Math.max(h.length + 4, 12), 45) })),
    dateFormat: "yyyy-mm-dd",
  }).toBuffer();
}

export function xlsxResponse(buffer: Buffer, filename: string) {
  return new Response(new Uint8Array(buffer), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="${filename}.xlsx"; filename*=UTF-8''${encodeURIComponent(filename)}.xlsx`,
      "cache-control": "no-store",
    },
  });
}

/** يقرأ الورقة الأولى صفوفاً من القيم (نص، رقم، تاريخ، منطقي) */
export async function readFirstSheet(input: Buffer) {
  const sheets = await readXlsxFile(input);
  return sheets[0]?.data ?? [];
}
