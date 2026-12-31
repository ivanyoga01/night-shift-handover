import { describe, expect, it } from 'vitest';
import { nightWindow, shiftMorning } from '../../src/services/night-window.js';

const at = (iso: string) => Date.parse(iso);

describe('night window', () => {
  it('ends at 07:00 in the hotel timezone', () => {
    expect(nightWindow('2026-05-30', '+08:00')).toEqual({
      start: at('2026-05-28T23:00:00Z'), end: at('2026-05-29T23:00:00Z'),
    });
    expect(nightWindow('2026-03-01', '-05:30').end).toBe(at('2026-03-01T12:30:00Z'));
  });

  it('puts both calendar dates of one shift on the same morning', () => {
    expect(shiftMorning(at('2026-05-28T23:30:00+08:00'), '+08:00')).toBe('2026-05-29');
    expect(shiftMorning(at('2026-05-29T04:50:00+08:00'), '+08:00')).toBe('2026-05-29');
  });

  it('counts 07:00 itself in the ending shift and one second later in the next', () => {
    expect(shiftMorning(at('2026-05-29T07:00:00+08:00'), '+08:00')).toBe('2026-05-29');
    expect(shiftMorning(at('2026-05-29T07:00:01+08:00'), '+08:00')).toBe('2026-05-30');
  });

  it('compares instants when the timestamp uses another offset', () => {
    expect(shiftMorning(at('2026-05-28T15:30:00Z'), '+08:00')).toBe('2026-05-29');
  });

  it('crosses month and year ends', () => {
    expect(shiftMorning(at('2026-12-31T23:30:00+08:00'), '+08:00')).toBe('2027-01-01');
  });
});
