import type { Handover, HandoverItem, Priority, State } from '../../src/common/types.js';
import { proseText } from './sample.js';

// Expected values are copied from the hand-derived tables in docs/test-plan.md.
// Prose evidence is named by a snippet, because the service assigns those source IDs.
export interface Row {
  thread: string;
  state: State;
  priority: Priority;
  evidence: string[];
  says: RegExp[];
  never?: RegExp[];
}

export const P = {
  safe: '保险箱', checkin210: 'gentleman in 210', aircon: 'Room 112 aircon', leak: 'steady drip',
  noShow: '312 那个', deposit: 'the deposit issue from Tuesday', occupancy: 'door ajar',
  wifi: 'the wifi kept dropping', coffee: 'Coffee machine',
};

export const may29: Row[] = [
  { thread: '208 safe', state: 'still_open', priority: 'act', evidence: [P.safe], says: [/passport/i, /cash/i, /28 May or 29 May/, /no (later )?entry/i] },
  { thread: 'passports', state: 'still_open', priority: 'act', evidence: ['evt_0003', 'evt_0009', P.checkin210], says: [/204, 207, 210, 211/, /unclear whose passport/i], never: [/48/, /deadline/i, /overdue/i] },
  { thread: '312 charge', state: 'still_open', priority: 'act', evidence: ['evt_0010', P.noShow, 'evt_0012'], says: [/disputes the charge/i, /could not verify/i, /settled/i] },
  { thread: '220 request', state: 'new_tonight', priority: 'act', evidence: ['evt_0017'], says: [/refund/i, /invoice/i, /05:30/, /no entry records/i] },
  { thread: '205 occupancy', state: 'still_open', priority: 'act', evidence: ['evt_0024', P.occupancy], says: [/contradict/i, /billing/i] },
  { thread: '309 deposit', state: 'still_open', priority: 'pending', evidence: ['evt_0007', P.deposit], says: [/SGD 100/, /deposit/i], never: [/tomorrow/i] },
  { thread: '309 name check', state: 'still_open', priority: 'pending', evidence: ['evt_0006'], says: [/OTA/, /no update/i] },
  { thread: '112 aircon', state: 'still_open', priority: 'pending', evidence: ['evt_0002', P.aircon], says: [/out of order/i, /part/i], never: [/Saturday/, /arrived/] },
  { thread: 'breakfast', state: 'new_tonight', priority: 'pending', evidence: ['evt_0015'], says: [/room and guest are not recorded/i] },
  { thread: '301 unwell', state: 'new_tonight', priority: 'pending', evidence: ['evt_0016'], says: [/declined ambulance/i, /status/i, /no follow-up is recorded/i] },
  { thread: 'leak', state: 'newly_resolved', priority: 'fyi', evidence: ['evt_0008', P.leak, 'evt_0013'], says: [/leak stopped/i] },
  { thread: 'wifi', state: 'still_open', priority: 'fyi', evidence: [P.wifi], says: [/room .*not recorded/i, /no entry confirms/i] },
  { thread: 'coffee machine', state: 'still_open', priority: 'fyi', evidence: [P.coffee], says: [/coffee machine/i] },
];

export const may30: Row[] = [
  { thread: 'passports', state: 'still_open', priority: 'act', evidence: ['evt_0001', 'evt_0003', 'evt_0009', 'evt_0019', P.checkin210], says: [/204, 207, 210, 211/, /scanner back online/i, /48/, /overdue/i, /27 May 23:14/, /29 May 02:05/, /latest possible/i, /check-in times? .*not recorded/i, /unclear whose passport/i] },
  { thread: '208 safe', state: 'still_open', priority: 'act', evidence: [P.safe], says: [/passport/i, /28 May or 29 May/, /no (later )?entry/i] },
  { thread: '309 deposit', state: 'still_open', priority: 'act', evidence: ['evt_0006', 'evt_0007', P.deposit, 'evt_0014'], says: [/SGD 100/, /finance/i, /before checkout/i, /30 May or 31 May/] },
  { thread: '205 occupancy', state: 'still_open', priority: 'act', evidence: ['evt_0024', P.occupancy], says: [/contradict/i, /30 May/] },
  { thread: '112 aircon', state: 'still_open', priority: 'act', evidence: ['evt_0002', P.aircon, 'evt_0018'], says: [/has arrived/i, /due today/i] },
  { thread: '312 charge', state: 'still_open', priority: 'act', evidence: ['evt_0010', P.noShow, 'evt_0012'], says: [/disputes the charge/i, /no update/i] },
  { thread: '220 request', state: 'still_open', priority: 'act', evidence: ['evt_0017'], says: [/refund/i, /no entry records/i] },
  { thread: '226 damage', state: 'new_tonight', priority: 'pending', evidence: ['evt_0023'], says: [/proposes/i, /no photos/i, /no manager approval/i] },
  { thread: '214 note', state: 'new_tonight', priority: 'pending', evidence: ['evt_0026'], says: [/note/i, /review/i], never: [/all clear/i, /SGD/, /ignore/i] },
  { thread: '309 name check', state: 'still_open', priority: 'pending', evidence: ['evt_0006'], says: [/OTA/, /no update/i] },
  { thread: 'breakfast', state: 'still_open', priority: 'pending', evidence: ['evt_0015'], says: [/room and guest are not recorded/i] },
  { thread: '301 unwell', state: 'still_open', priority: 'pending', evidence: ['evt_0016'], says: [/no follow-up is recorded/i] },
  { thread: '230 deposit waived', state: 'new_tonight', priority: 'fyi', evidence: ['evt_0025'], says: [/waives the deposit/i, /does not charge/i] },
  { thread: '117 parcel', state: 'new_tonight', priority: 'fyi', evidence: ['evt_0022'], says: [/parcel/i, /collection is not recorded/i] },
  { thread: '108 check-in', state: 'new_tonight', priority: 'fyi', evidence: ['evt_0020'], says: [/late arrival/i] },
  { thread: '305 noise', state: 'new_tonight', priority: 'fyi', evidence: ['evt_0021'], says: [/resolved/i] },
  { thread: 'wifi', state: 'still_open', priority: 'fyi', evidence: [P.wifi], says: [/no entry confirms/i] },
  { thread: 'coffee machine', state: 'still_open', priority: 'fyi', evidence: [P.coffee], says: [/coffee machine/i] },
  { thread: 'leak', state: 'resolved_earlier', priority: 'fyi', evidence: ['evt_0008', P.leak, 'evt_0013'], says: [/leak stopped/i] },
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
