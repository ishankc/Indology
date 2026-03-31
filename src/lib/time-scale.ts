/**
 * Piecewise time scale: maps scroll position (0-1) to year and back.
 * Config-driven breakpoints from _meta.yaml.
 */

export type TimeSegment = {
  range: [number, number]; // [startYear, endYear]
  weight: number; // fraction of total scroll height (0-1)
};

export type TimeScaleConfig = {
  segments: TimeSegment[];
};

export const DEFAULT_CONFIG: TimeScaleConfig = {
  segments: [
    { range: [-335e6, -10000], weight: 0.1 },
    { range: [-10000, 1500], weight: 0.4 },
    { range: [1500, 1947], weight: 0.5 },
  ],
};

function validateConfig(config: TimeScaleConfig): void {
  const totalWeight = config.segments.reduce((s, seg) => s + seg.weight, 0);
  if (Math.abs(totalWeight - 1.0) > 0.001) {
    throw new Error(
      `Time scale weights must sum to 1.0, got ${totalWeight}`
    );
  }
  for (const seg of config.segments) {
    if (seg.range[0] >= seg.range[1]) {
      throw new Error(
        `Segment range must be ascending: [${seg.range[0]}, ${seg.range[1]}]`
      );
    }
  }
  for (let i = 1; i < config.segments.length; i++) {
    if (config.segments[i].range[0] !== config.segments[i - 1].range[1]) {
      throw new Error(
        `Segments must be contiguous: gap between ${config.segments[i - 1].range[1]} and ${config.segments[i].range[0]}`
      );
    }
  }
}

/**
 * Convert a normalized scroll position (0-1) to a year.
 */
export function scrollToYear(
  scrollFraction: number,
  config: TimeScaleConfig = DEFAULT_CONFIG
): number {
  validateConfig(config);
  const clamped = Math.max(0, Math.min(1, scrollFraction));

  let accumulated = 0;
  for (const seg of config.segments) {
    if (clamped <= accumulated + seg.weight) {
      const fractionInSegment = (clamped - accumulated) / seg.weight;
      const [start, end] = seg.range;
      return start + fractionInSegment * (end - start);
    }
    accumulated += seg.weight;
  }

  // Edge case: scrollFraction === 1.0
  const last = config.segments[config.segments.length - 1];
  return last.range[1];
}

/**
 * Convert a year to a normalized scroll position (0-1).
 */
export function yearToScroll(
  year: number,
  config: TimeScaleConfig = DEFAULT_CONFIG
): number {
  validateConfig(config);

  // Clamp to full range
  const firstStart = config.segments[0].range[0];
  const lastEnd = config.segments[config.segments.length - 1].range[1];
  const clampedYear = Math.max(firstStart, Math.min(lastEnd, year));

  let accumulated = 0;
  for (const seg of config.segments) {
    const [start, end] = seg.range;
    if (clampedYear <= end) {
      const fractionInSegment = (clampedYear - start) / (end - start);
      return accumulated + fractionInSegment * seg.weight;
    }
    accumulated += seg.weight;
  }

  return 1;
}

/**
 * Convert a scroll position to a human-readable date string.
 */
export function formatYear(year: number): string {
  if (year <= -1e6) {
    const mya = Math.abs(year) / 1e6;
    return `${mya.toFixed(mya >= 10 ? 0 : 1)} MYA`;
  }
  if (year < 0) {
    return `${Math.abs(Math.round(year))} BCE`;
  }
  return `${Math.round(year)} CE`;
}
