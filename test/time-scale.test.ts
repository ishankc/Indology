import { describe, it, expect } from "vitest";
import {
  scrollToYear,
  yearToScroll,
  formatYear,
  DEFAULT_CONFIG,
  type TimeScaleConfig,
} from "@/lib/time-scale";

describe("scrollToYear", () => {
  it("maps 0 to start of geological era", () => {
    expect(scrollToYear(0)).toBe(-335e6);
  });

  it("maps 1 to end of colonial era (1947)", () => {
    expect(scrollToYear(1)).toBe(1947);
  });

  it("maps 0.1 to boundary of geological/ancient (-10000)", () => {
    expect(scrollToYear(0.1)).toBeCloseTo(-10000, 0);
  });

  it("maps 0.5 to boundary of ancient/colonial (1500)", () => {
    expect(scrollToYear(0.5)).toBeCloseTo(1500, 0);
  });

  it("maps midpoint of geological segment correctly", () => {
    const mid = scrollToYear(0.05);
    // Halfway through geological: (-335e6 + -10000) / 2
    expect(mid).toBeCloseTo((-335e6 + -10000) / 2, -3);
  });

  it("maps midpoint of colonial segment correctly", () => {
    const mid = scrollToYear(0.75);
    // 0.75 is halfway through colonial (0.5 + 0.25 of 0.5)
    expect(mid).toBeCloseTo((1500 + 1947) / 2, 0);
  });

  it("clamps values below 0", () => {
    expect(scrollToYear(-0.5)).toBe(-335e6);
  });

  it("clamps values above 1", () => {
    expect(scrollToYear(1.5)).toBe(1947);
  });
});

describe("yearToScroll", () => {
  it("maps -335e6 to 0", () => {
    expect(yearToScroll(-335e6)).toBe(0);
  });

  it("maps 1947 to 1", () => {
    expect(yearToScroll(1947)).toBe(1);
  });

  it("maps -10000 to 0.1 (geological/ancient boundary)", () => {
    expect(yearToScroll(-10000)).toBeCloseTo(0.1, 5);
  });

  it("maps 1500 to 0.5 (ancient/colonial boundary)", () => {
    expect(yearToScroll(1500)).toBeCloseTo(0.5, 5);
  });

  it("roundtrips correctly for arbitrary years", () => {
    const testYears = [-200e6, -50000, -5000, 0, 500, 1200, 1757, 1857, 1947];
    for (const year of testYears) {
      const scroll = yearToScroll(year);
      const back = scrollToYear(scroll);
      expect(back).toBeCloseTo(year, 0);
    }
  });

  it("clamps years before range start", () => {
    expect(yearToScroll(-500e6)).toBe(0);
  });

  it("clamps years after range end", () => {
    expect(yearToScroll(2025)).toBe(1);
  });
});

describe("formatYear", () => {
  it("formats geological dates as MYA", () => {
    expect(formatYear(-335e6)).toBe("335 MYA");
    expect(formatYear(-65e6)).toBe("65 MYA");
    expect(formatYear(-2.5e6)).toBe("2.5 MYA");
  });

  it("formats BCE dates", () => {
    expect(formatYear(-10000)).toBe("10000 BCE");
    expect(formatYear(-2600)).toBe("2600 BCE");
    expect(formatYear(-500)).toBe("500 BCE");
  });

  it("formats CE dates", () => {
    expect(formatYear(320)).toBe("320 CE");
    expect(formatYear(1857)).toBe("1857 CE");
    expect(formatYear(1947)).toBe("1947 CE");
  });
});

describe("config validation", () => {
  it("rejects weights that don't sum to 1", () => {
    const bad: TimeScaleConfig = {
      segments: [
        { range: [-335e6, -10000], weight: 0.5 },
        { range: [-10000, 1947], weight: 0.3 },
      ],
    };
    expect(() => scrollToYear(0.5, bad)).toThrow("weights must sum to 1.0");
  });

  it("rejects non-ascending ranges", () => {
    const bad: TimeScaleConfig = {
      segments: [{ range: [1947, -335e6], weight: 1.0 }],
    };
    expect(() => scrollToYear(0.5, bad)).toThrow("must be ascending");
  });

  it("rejects non-contiguous segments", () => {
    const bad: TimeScaleConfig = {
      segments: [
        { range: [-335e6, -10000], weight: 0.5 },
        { range: [0, 1947], weight: 0.5 },
      ],
    };
    expect(() => scrollToYear(0.5, bad)).toThrow("must be contiguous");
  });
});
