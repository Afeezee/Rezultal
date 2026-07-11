import { describe, it, expect } from "vitest";
import { classify, classificationLabel } from "./classification";

describe("classify — boundaries", () => {
  const cases: [number, string][] = [
    [5.0, "first_class"],
    [4.5, "first_class"],
    [4.49, "second_class_upper"],
    [3.5, "second_class_upper"],
    [3.49, "second_class_lower"],
    [2.4, "second_class_lower"],
    [2.39, "third_class"],
    [1.5, "third_class"],
    [1.49, "pass"],
    [1.0, "pass"],
    [0.99, "fail"],
    [0, "fail"],
  ];
  for (const [cgpa, expected] of cases) {
    it(`cgpa ${cgpa} → ${expected}`, () => {
      expect(classify(cgpa)).toBe(expected);
    });
  }
});

describe("classificationLabel", () => {
  it("gives human-readable labels", () => {
    expect(classificationLabel(4.8)).toBe("First Class");
    expect(classificationLabel(3.6)).toBe("Second Class Upper");
    expect(classificationLabel(0.5)).toBe("Fail");
  });
});

describe("out-of-range CGPA throws", () => {
  it("rejects > 5, < 0, NaN", () => {
    expect(() => classify(5.1)).toThrow(RangeError);
    expect(() => classify(-0.1)).toThrow(RangeError);
    expect(() => classify(Number.NaN)).toThrow(RangeError);
  });
});
