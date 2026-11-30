import { describe, expect, it } from 'vitest';
import { formatDuration, formatRate, outcomeTone } from './api';

describe('web format helpers', () => {
  it('formats durations and rates with em dash for missing values', () => {
    expect(formatDuration(null)).toBe('—');
    expect(formatDuration(12)).toBe('12 ms');
    expect(formatDuration(1500)).toBe('1.50 s');
    expect(formatRate(null)).toBe('—');
    expect(formatRate(0.5)).toBe('50.0%');
  });

  it('maps outcomes to badge tones', () => {
    expect(outcomeTone('success')).toContain('emerald');
    expect(outcomeTone('denied')).toContain('amber');
    expect(outcomeTone('tool_error')).toContain('rose');
  });
});
