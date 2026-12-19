import { describe, expect, it } from "vitest";
import { amountInWords, arabicNumber, englishNumber } from "./tafqeet";

describe("tafqeet", () => {
  it.each([
    [0, "صفر"],
    [1, "واحد"],
    [11, "أحد عشر"],
    [25, "خمسة وعشرون"],
    [100, "مائة"],
    [205, "مائتان وخمسة"],
    [1000, "ألف"],
    [2000, "ألفان"],
    [3000, "ثلاثة آلاف"],
    [11000, "أحد عشر ألف"],
    [1250, "ألف ومائتان وخمسون"],
    [100000, "مائة ألف"],
    [2500000, "مليونان وخمسمائة ألف"],
    [1000001, "مليون وواحد"],
  ])("Arabic %i", (n, words) => expect(arabicNumber(n)).toBe(words));

  it("English", () => {
    expect(englishNumber(1250)).toBe("one thousand two hundred and fifty");
    expect(englishNumber(2000021)).toBe("two million twenty-one");
  });

  it("amounts with halalas", () => {
    expect(amountInWords(1250.5, "ar")).toBe("فقط ألف ومائتان وخمسون ريال سعودي وخمسون هللة لا غير");
    expect(amountInWords(5, "ar")).toBe("فقط خمسة ريالات سعودية لا غير");
    expect(amountInWords(-0.75, "en")).toBe("Zero Saudi riyals and seventy-five halalas only");
  });
});
