import { describe, expect, it } from "vitest";
import { readable, said } from "../src/readable";

describe("the model's sounds as vowelled Arabic", () => {
  it("writes each vowel as its mark, a long one with its letter", () => {
    expect(readable("مaلiكi")).toBe("مَلِكِ");
    expect(readable("مAلiكi")).toBe("مَالِكِ");
    expect(readable("يUمiنUن")).toBe("يُومِنُونْ");
    expect(readable("يuءمiنUن")).toBe("يُءْمِنُونْ");
  });

  it("writes a doubled sound with a shadda, and the hidden noon as a noon", () => {
    expect(readable("ءiننA")).toBe("ءِنّ\u064Eا".normalize("NFC"));
    expect(readable("مiںكuم")).toBe("مِنْكُمْ");
  });

  it("says nothing for nothing", () => {
    expect(readable("")).toBe("");
  });
});

describe("said: what was expected and what was heard", () => {
  it("names both, and leaves out what wasn't heard", () => {
    expect(said("مaلiكi", "مAلiكi")).toEqual({ expected: "مَلِكِ", heard: "مَالِكِ" });
    expect(said("مaلiكi", undefined)).toEqual({ expected: "مَلِكِ" });
    expect(said(undefined, undefined)).toEqual({});
  });
});
