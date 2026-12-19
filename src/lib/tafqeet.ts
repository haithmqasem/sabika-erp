/**
 * تفقيط المبالغ: تحويل الرقم إلى كلمات بالعربية والإنجليزية للتقارير والسندات.
 * مثال: 1250.5 ← "فقط ألف ومائتان وخمسون ريال سعودي وخمسون هللة لا غير"
 */

const ONES = ["", "واحد", "اثنان", "ثلاثة", "أربعة", "خمسة", "ستة", "سبعة", "ثمانية", "تسعة"];
const TEENS = [
  "عشرة",
  "أحد عشر",
  "اثنا عشر",
  "ثلاثة عشر",
  "أربعة عشر",
  "خمسة عشر",
  "ستة عشر",
  "سبعة عشر",
  "ثمانية عشر",
  "تسعة عشر",
];
const TENS = ["", "", "عشرون", "ثلاثون", "أربعون", "خمسون", "ستون", "سبعون", "ثمانون", "تسعون"];
const HUNDREDS = ["", "مائة", "مائتان", "ثلاثمائة", "أربعمائة", "خمسمائة", "ستمائة", "سبعمائة", "ثمانمائة", "تسعمائة"];

/** الأوزان: المفرد، المثنى، الجمع (3–10)، والتمييز (11 فأكثر) */
const SCALES: [string, string, string, string][] = [
  ["", "", "", ""],
  ["ألف", "ألفان", "آلاف", "ألف"],
  ["مليون", "مليونان", "ملايين", "مليون"],
  ["مليار", "ملياران", "مليارات", "مليار"],
  ["تريليون", "تريليونان", "تريليونات", "تريليون"],
];

/** ما دون الألف */
function belowThousand(n: number): string {
  const parts: string[] = [];
  const h = Math.floor(n / 100);
  const rest = n % 100;
  if (h) parts.push(HUNDREDS[h]);
  if (rest >= 10 && rest < 20) parts.push(TEENS[rest - 10]);
  else if (rest) {
    const u = rest % 10;
    const t = Math.floor(rest / 10);
    parts.push([ONES[u], TENS[t]].filter(Boolean).join(" و"));
  }
  return parts.join(" و");
}

function group(n: number, scale: number): string {
  if (scale === 0) return belowThousand(n);
  const [one, two, plural, many] = SCALES[scale];
  if (n === 1) return one;
  if (n === 2) return two;
  if (n >= 3 && n <= 10) return `${belowThousand(n)} ${plural}`;
  return `${belowThousand(n)} ${many}`;
}

/** عدد صحيح موجب بالكلمات العربية */
export function arabicNumber(value: number): string {
  let n = Math.floor(Math.abs(value));
  if (n === 0) return "صفر";
  const parts: string[] = [];
  for (let scale = 0; n > 0 && scale < SCALES.length; scale++) {
    const chunk = n % 1000;
    if (chunk) parts.unshift(group(chunk, scale));
    n = Math.floor(n / 1000);
  }
  return parts.join(" و");
}

const EN_ONES = [
  "",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
];
const EN_TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const EN_SCALES = ["", "thousand", "million", "billion", "trillion"];

function enBelowThousand(n: number): string {
  const h = Math.floor(n / 100);
  const rest = n % 100;
  const tens =
    rest < 20 ? EN_ONES[rest] : [EN_TENS[Math.floor(rest / 10)], EN_ONES[rest % 10]].filter(Boolean).join("-");
  return [h ? `${EN_ONES[h]} hundred` : "", tens].filter(Boolean).join(" and ");
}

export function englishNumber(value: number): string {
  let n = Math.floor(Math.abs(value));
  if (n === 0) return "zero";
  const parts: string[] = [];
  for (let scale = 0; n > 0 && scale < EN_SCALES.length; scale++) {
    const chunk = n % 1000;
    if (chunk) parts.unshift([enBelowThousand(chunk), EN_SCALES[scale]].filter(Boolean).join(" "));
    n = Math.floor(n / 1000);
  }
  return parts.join(" ");
}

/** يفصل المبلغ إلى ريالات وهللات بعد التقريب لأقرب هللة */
function split(amount: number) {
  const cents = Math.round(Math.abs(amount) * 100);
  return { whole: Math.floor(cents / 100), fraction: cents % 100 };
}

/** المبلغ بالكلمات بعملة الريال السعودي */
export function amountInWords(amount: number, locale: "ar" | "en"): string {
  const { whole, fraction } = split(amount);
  if (locale === "en") {
    const cents = fraction ? ` and ${englishNumber(fraction)} halalas` : "";
    const text = `${englishNumber(whole)} Saudi riyals${cents} only`;
    return text.charAt(0).toUpperCase() + text.slice(1);
  }
  const riyals =
    whole === 0 ? "صفر ريال" : `${arabicNumber(whole)} ${whole >= 3 && whole <= 10 ? "ريالات سعودية" : "ريال سعودي"}`;
  const halalas = fraction ? ` و${arabicNumber(fraction)} هللة` : "";
  return `فقط ${riyals}${halalas} لا غير`;
}
