import type { Priority } from '../common/types.js';

export type ActReason =
  | 'emergency'
  | 'urgent_request'
  | 'compliance'
  | 'guest_blocked'
  | 'disputed'
  | 'billing_in_doubt'
  | 'departing_guest_request'
  | 'due';

export interface Assessment {
  open: boolean;
  lowImpact: boolean;
  reasons: ActReason[];
}

/** Age is not an input: an item must not drop only because nobody acted on it. */
export const decidePriority = ({ open, lowImpact, reasons }: Assessment): Priority => {
  if (!open) return 'fyi';
  if (reasons.length > 0) return 'act';
  return lowImpact ? 'fyi' : 'pending';
};
