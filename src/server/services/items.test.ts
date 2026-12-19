import { describe, expect, it } from "vitest";
import { UpdateItemInput } from "./items";

describe("UpdateItemInput", () => {
  it("التعديل الجزئي لا يضيف حقولاً غائبة بقيم افتراضية", () => {
    expect(UpdateItemInput.parse({ name: "x" })).toEqual({ name: "x" });
  });
});
