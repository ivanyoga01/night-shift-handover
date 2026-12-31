import { describe, expect, it } from 'vitest';
import { decidePriority } from '../../src/services/priority.js';

describe('priority', () => {
  it('is fyi for anything resolved, whatever the reasons were', () => {
    expect(decidePriority({ open: false, lowImpact: false, reasons: ['disputed'] })).toBe('fyi');
  });
  it.each(['compliance', 'guest_blocked', 'disputed', 'billing_in_doubt', 'departing_guest_request', 'due', 'emergency', 'urgent_request'] as const)(
    'is act for an open thread with reason %s', (reason) => {
      expect(decidePriority({ open: true, lowImpact: false, reasons: [reason] })).toBe('act');
    });
  it('is pending for an open thread without a reason to act this morning', () => {
    expect(decidePriority({ open: true, lowImpact: false, reasons: [] })).toBe('pending');
  });
  it('is fyi for an open low-impact thread, unless there is a reason to act', () => {
    expect(decidePriority({ open: true, lowImpact: true, reasons: [] })).toBe('fyi');
    expect(decidePriority({ open: true, lowImpact: true, reasons: ['guest_blocked'] })).toBe('act');
  });
});
