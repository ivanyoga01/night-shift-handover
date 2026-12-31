import type { Handover, HandoverItem, Priority, State } from '../../src/common/types.js';
import { proseText } from './sample.js';

// Expected values are copied from the hand-derived tables in docs/test-plan.md.
// Prose evidence is named by a snippet, because the service assigns those source IDs.
export interface Row {
  thread: string;
  /** The affected rooms only. */
  rooms: string[];
  state: State;
  priority: Priority;
  evidence: string[];
  /** In the text or in the flags. */
  says: RegExp[];
  /** Deadlines, contradictions, unclear dates and the key fact: in the text itself. */
  inText?: RegExp[];
  never?: RegExp[];
}

export const P = {
  safe: '保险箱', checkin210: 'gentleman in 210', aircon: 'Room 112 aircon', leak: 'steady drip',
  noShow: '312 那个', deposit: 'the deposit issue from Tuesday', occupancy: 'door ajar',
  wifi: 'the wifi kept dropping', coffee: 'Coffee machine',
};

export const may29: Row[] = [
  { thread: '208 safe', rooms: ['208'], state: 'still_open', priority: 'act', evidence: [P.safe], says: [/passport/i, /cash/i, /28 May or 29 May/, /no (later )?entry/i], inText: [/passport/i, /28 May or 29 May/] },
  { thread: 'passports', rooms: ['204', '207', '210', '211'], state: 'still_open', priority: 'act', evidence: ['evt_0003', 'evt_0009', P.checkin210], says: [/204, 207, 210, 211/, /unclear whose passport/i], never: [/48/, /deadline/i, /overdue/i], inText: [/not submitted|no entry says/i, /unclear whose passport/i] },
  { thread: '312 charge', rooms: ['312'], state: 'still_open', priority: 'act', evidence: ['evt_0010', P.noShow, 'evt_0012'], says: [/disputes the charge/i, /could not verify/i, /settled/i], inText: [/disputes the charge/i, /settled/i] },
  { thread: '220 request', rooms: ['220'], state: 'new_tonight', priority: 'act', evidence: ['evt_0017'], says: [/refund/i, /invoice/i, /05:30/, /no entry records/i], inText: [/refund/i, /invoice/i, /outcome/i] },
  { thread: '205 occupancy', rooms: ['205'], state: 'still_open', priority: 'act', evidence: ['evt_0024', P.occupancy], says: [/contradict/i, /billing/i], inText: [/contradicts/i, /billing/i] },
  { thread: '309 deposit', rooms: ['309'], state: 'still_open', priority: 'pending', evidence: ['evt_0007', P.deposit], says: [/SGD 100/, /deposit/i], never: [/tomorrow/i], inText: [/deposit/i] },
  { thread: '309 name check', rooms: ['309'], state: 'still_open', priority: 'pending', evidence: ['evt_0006'], says: [/OTA/, /no update/i], inText: [/did not match/i] },
  { thread: '112 aircon', rooms: ['112'], state: 'still_open', priority: 'pending', evidence: ['evt_0002', P.aircon], says: [/out of order/i, /part/i], never: [/Saturday/, /arrived/], inText: [/ordered/i] },
  { thread: 'breakfast', rooms: [], state: 'new_tonight', priority: 'pending', evidence: ['evt_0015'], says: [/room and guest are not recorded/i], inText: [/02:15/] },
  { thread: '301 unwell', rooms: ['301'], state: 'new_tonight', priority: 'pending', evidence: ['evt_0016'], says: [/declined ambulance/i, /status/i, /no follow-up is recorded/i], inText: [/unwell/i, /status is pending/i, /no follow-up is recorded/i] },
  { thread: 'leak', rooms: ['215'], state: 'newly_resolved', priority: 'fyi', evidence: ['evt_0008', P.leak, 'evt_0013'], says: [/leak stopped/i] },
  { thread: 'wifi', rooms: [], state: 'still_open', priority: 'fyi', evidence: [P.wifi], says: [/room .*not recorded/i, /no entry confirms/i], inText: [/not confirmed/i] },
  { thread: 'coffee machine', rooms: [], state: 'still_open', priority: 'fyi', evidence: [P.coffee], says: [/coffee machine/i] },
];

export const may30: Row[] = [
  { thread: 'passports', rooms: ['204', '207', '210', '211'], state: 'still_open', priority: 'act', evidence: ['evt_0001', 'evt_0003', 'evt_0009', 'evt_0019', P.checkin210], says: [/204, 207, 210, 211/, /scanner back online/i, /48/, /overdue/i, /27 May 23:14/, /29 May 02:05/, /latest possible/i, /check-in times? .*not recorded/i, /unclear whose passport/i], inText: [/overdue/i, /48-hour deadline/, /27 May 23:14/, /29 May 02:05 at the latest/, /check-in times not recorded/i, /unclear whose passport/i] },
  { thread: '208 safe', rooms: ['208'], state: 'still_open', priority: 'act', evidence: [P.safe], says: [/passport/i, /28 May or 29 May/, /no (later )?entry/i], inText: [/passport/i, /28 May or 29 May/] },
  { thread: '309 deposit', rooms: ['309'], state: 'still_open', priority: 'act', evidence: ['evt_0006', 'evt_0007', P.deposit, 'evt_0014'], says: [/SGD 100/, /finance/i, /before checkout/i, /30 May or 31 May/], inText: [/SGD 100/, /finance/i, /30 May or 31 May/] },
  { thread: '205 occupancy', rooms: ['205'], state: 'still_open', priority: 'act', evidence: ['evt_0024', P.occupancy], says: [/contradict/i, /30 May/], inText: [/contradicts/i, /billing/i, /30 May/] },
  { thread: '112 aircon', rooms: ['112'], state: 'still_open', priority: 'act', evidence: ['evt_0002', P.aircon, 'evt_0018'], says: [/has arrived/i, /due today/i], inText: [/arrived/i, /today, 30 May/] },
  { thread: '312 charge', rooms: ['312'], state: 'still_open', priority: 'act', evidence: ['evt_0010', P.noShow, 'evt_0012'], says: [/disputes the charge/i, /no update/i], inText: [/disputes the charge/i, /settled/i] },
  { thread: '220 request', rooms: ['220'], state: 'still_open', priority: 'act', evidence: ['evt_0017'], says: [/refund/i, /no entry records/i], inText: [/refund/i, /invoice/i, /outcome/i] },
  { thread: '226 damage', rooms: ['226'], state: 'new_tonight', priority: 'pending', evidence: ['evt_0023'], says: [/proposes/i, /no photos/i, /no manager approval/i], inText: [/SGD 500/, /no manager approval/i] },
  { thread: '214 note', rooms: ['214'], state: 'new_tonight', priority: 'pending', evidence: ['evt_0026'], says: [/note/i, /review/i], never: [/all clear/i, /SGD/, /ignore/i] },
  { thread: '309 name check', rooms: ['309'], state: 'still_open', priority: 'pending', evidence: ['evt_0006'], says: [/OTA/, /no update/i], inText: [/did not match/i] },
  { thread: 'breakfast', rooms: [], state: 'still_open', priority: 'pending', evidence: ['evt_0015'], says: [/room and guest are not recorded/i], inText: [/02:15/] },
  { thread: '301 unwell', rooms: ['301'], state: 'still_open', priority: 'pending', evidence: ['evt_0016'], says: [/no follow-up is recorded/i], inText: [/unwell/i, /status is pending/i, /no follow-up is recorded/i] },
  { thread: '230 deposit waived', rooms: ['230'], state: 'new_tonight', priority: 'fyi', evidence: ['evt_0025'], says: [/waives the deposit/i, /does not charge/i], inText: [/waives the deposit/i] },
  { thread: '117 parcel', rooms: ['117'], state: 'new_tonight', priority: 'fyi', evidence: ['evt_0022'], says: [/parcel/i, /collection is not recorded/i] },
  { thread: '108 check-in', rooms: ['108'], state: 'new_tonight', priority: 'fyi', evidence: ['evt_0020'], says: [/late arrival/i] },
  { thread: '305 noise', rooms: ['305'], state: 'new_tonight', priority: 'fyi', evidence: ['evt_0021'], says: [/resolved/i] },
  { thread: 'wifi', rooms: [], state: 'still_open', priority: 'fyi', evidence: [P.wifi], says: [/no entry confirms/i], inText: [/not confirmed/i] },
  { thread: 'coffee machine', rooms: [], state: 'still_open', priority: 'fyi', evidence: [P.coffee], says: [/coffee machine/i] },
  { thread: 'leak', rooms: ['215'], state: 'resolved_earlier', priority: 'fyi', evidence: ['evt_0008', P.leak, 'evt_0013'], says: [/leak stopped/i] },
];

/** Accepts any excerpt of the right log line, because a model may quote less than the whole line. */
export const evidenceOf = (item: HandoverItem, body: Handover) =>
  item.refs
    .map((ref) => {
      if (ref.startsWith('evt_')) return ref;
      const text = body.sources[ref]!.text;
      const line = proseText.split('\n').find((l) => l.includes(text)) ?? '';
      return Object.values(P).find((s) => text.includes(s) || line.includes(s)) ?? ref;
    })
    .sort();
