import { describe, expect, it } from "vitest";
import { ar } from "./ar";
import { en } from "./en";
import { fill } from ".";

/** يحوّل القاموس إلى أزواج (المسار، النص) */
function flatten(obj: object, prefix = ""): [string, string][] {
  return Object.entries(obj).flatMap(([k, v]) =>
    typeof v === "string" ? [[prefix + k, v] as [string, string]] : flatten(v, `${prefix}${k}.`),
  );
}
const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("القواميس", () => {
  const arMap = new Map(flatten(ar));
  const enMap = new Map(flatten(en));

  it("كل مفتاح عربي له ترجمة إنجليزية والعكس", () => {
    expect([...enMap.keys()].sort()).toEqual([...arMap.keys()].sort());
  });

  it("لا توجد نصوص فارغة", () => {
    for (const [k, v] of [...arMap, ...enMap]) expect(v.trim(), k).not.toBe("");
  });

  it("المتغيرات {x} نفسها في اللغتين", () => {
    for (const [k, v] of arMap) expect(vars(enMap.get(k)!), k).toEqual(vars(v));
  });
});

describe("fill", () => {
  it("يستبدل المتغيرات ويترك المفقود كما هو", () => {
    expect(fill("عيار {n} - {x}", { n: 21 })).toBe("عيار 21 - {x}");
  });
});
