import type { ModelClient, ProseFact } from '../../src/common/types.js';

// Written by hand from docs/assessment/data/night-logs.md, as a careful reader would extract it.
const base = { section: 1, mentionedRooms: [], nextDayDeparture: false, signals: [] } satisfies Partial<ProseFact>;
export const sampleFacts: ProseFact[] = [
  {
    ...base,
    quote: 'One late check-in around 1am, gentleman in 210, all fine, deposit taken.',
    summary: 'Late check-in in 210 at around 1am. Deposit taken.',
    topic: 'check_in', affectedRooms: ['210'], status: 'resolved',
  },
  {
    ...base,
    quote: "Room 112 aircon — maintenance finally came to look at it tonight. Bad news, he says it's the compressor and the part needs to be ordered in, will take a few days. So 112 stays out of order for now. The guest who was originally in there is fine, still in 115.",
    summary: 'Maintenance says it is the compressor. The part must be ordered and will take a few days. Room 112 stays out of order. The original guest is still in 115.',
    topic: 'aircon', affectedRooms: ['112'], mentionedRooms: ['115'], status: 'open',
  },
  {
    ...base,
    quote: "The leak in the 2nd floor corridor (near 215) got worse tonight — there was a steady drip and the carpet was getting soaked, so I put a bucket down and moved the wet floor sign. I tried the maintenance line and the building management emergency number, eventually got through to building management who said they'd send someone but no one came before I left. Still not fixed. Please chase this first thing, it's right outside a guest room.",
    summary: 'The corridor leak near 215 got worse. Building management said they would send someone, but no one came before the end of the shift.',
    topic: 'leak', affectedRooms: ['215'], status: 'open', signals: ['urgent_request'],
  },
  {
    ...base,
    quote: '312 那个 no-show（昨晚的 guaranteed booking）— 我已经按 booking terms 帮他收了一晚的费用了，这件事 settle 了。',
    summary: 'One night was charged for the 312 no-show under the booking terms. The writer calls it settled.',
    topic: 'no_show_charge', affectedRooms: ['312'], status: 'resolved',
  },
  {
    ...base,
    quote: "Someone called down from one of the upper floor rooms around 3am complaining the wifi kept dropping. I couldn't catch which room it was and the line cut off, they said they'd come back down if it was still bad but they never did, so I assume it sorted itself out.",
    summary: 'A guest on an upper floor said the wifi kept dropping, at around 3am. The line cut off.',
    topic: 'wifi', affectedRooms: [], status: 'unconfirmed',
  },
  {
    ...base,
    quote: "309 — the guy with the deposit issue from Tuesday is still not settled, he came in very late and I didn't want to chase him at 2am. Still no deposit on file. Passing it on again.",
    summary: 'The deposit is still not settled and there is no deposit on file.',
    topic: 'deposit', affectedRooms: ['309'], status: 'open',
  },
  {
    ...base,
    quote: "Did my rounds on the 2nd floor and noticed 205 had the door ajar, bed clearly not slept in, no luggage anywhere in the room. The system still shows Mr Chen in 205 as in-house, but it looks like nobody's been in there for a day or two. Flagging in case he checked out early and it never got recorded — someone should reconcile this before we keep billing him for the room.",
    summary: 'The door was ajar, the bed not slept in and there was no luggage. The writer asks for this to be reconciled before billing continues.',
    topic: 'occupancy', affectedRooms: ['205'], status: 'open', signals: ['billing_in_doubt'],
  },
  {
    ...base,
    quote: '208 房的客人刚才下来说房间的保险箱打不开了，他的护照和一些现金锁在里面，明天一早要退房赶飞机。试过重设密码也不行，要尽快找维修或保险箱公司来开，不然他走不了。',
    summary: 'The room safe will not open and the guest\'s passport and some cash are inside. The guest planned to check out early the next morning for a flight. Resetting the code did not work.',
    topic: 'safe', affectedRooms: ['208'], status: 'open', nextDayDeparture: true, signals: ['guest_blocked'],
  },
  {
    ...base,
    quote: "Coffee machine in the back is acting up too but that's a daytime problem.",
    summary: 'The coffee machine in the back is acting up. The writer calls it a daytime problem.',
    topic: 'equipment', affectedRooms: [], status: 'open', signals: ['low_impact'],
  },
];

export const sampleChatter = [
  'Hi all, covering tonight, system was down most of the shift so writing this up by hand, sorry if messy.',
  'Pretty quiet night overall.',
  "That's it from me.",
].map((quote) => ({ section: 1, quote }));

export class FakeModel implements ModelClient {
  calls = 0;
  constructor(private readonly output: unknown = { facts: sampleFacts, dates: [], chatter: sampleChatter }) {}
  async extract(): Promise<unknown> {
    this.calls += 1;
    return structuredClone(this.output);
  }
}

export class DownModel implements ModelClient {
  calls = 0;
  async extract(): Promise<unknown> {
    this.calls += 1;
    throw new Error('model unavailable');
  }
}

export const fact = (quote: string, change: Partial<ProseFact> = {}): ProseFact => ({
  section: 1, quote, summary: 'Something was logged.', topic: 'other', affectedRooms: [], mentionedRooms: [], status: 'open',
  nextDayDeparture: false, signals: [], ...change,
});
