/** بيانات المنشأة المطبوعة على الفواتير، تُضبط من متغيرات البيئة */
export const company = {
  nameAr: process.env.COMPANY_NAME_AR ?? "مجوهرات سبيكة",
  nameEn: process.env.COMPANY_NAME_EN ?? "Sabika Jewelry",
  vatNumber: process.env.COMPANY_VAT_NUMBER ?? "300000000000003",
  address: process.env.COMPANY_ADDRESS ?? "",
  vatRate: Number(process.env.VAT_RATE ?? "0.15"),
};
