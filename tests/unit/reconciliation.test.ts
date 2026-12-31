import { describe, expect, it } from 'vitest';
import type { HandoverItem, HotelEvent } from '../../src/common/types.js';
import { generateHandover } from '../../src/services/handover.js';
import { DownModel } from '../support/fake-model.js';

// An invented hotel: other rooms, guests, dates and offset than the sample.
const hotel = { id: 'test-inn', name: 'Test Inn', timezone: '-05:00' };
let n = 0;
const ev = (timestamp: string, type: string, room: string | null, description: string, status: string, guest: string | null = null): HotelEvent =>
  ({ id: `x${++n}`, timestamp: `${timestamp}:00-05:00`, type, room, guest, description, status });
const run = (events: HotelEvent[], morningDate: string) =>
  generateHandover({ hotel, events, proseText: '', morningDate }, new DownModel());

/** Deadline details can be in the text or in the flags. */
const everything = (item: HandoverItem | undefined) => [item!.text, ...item!.flags].join(' ');

describe('reconciliation on an invented feed', () => {
  it('moves one thread through new, still open, newly resolved, resolved earlier and gone', async () => {
    const events = [
      ev('2027-02-01T23:30', 'maintenance', '501', 'Aircon is leaking warm air.', 'unresolved'),
      ev('2027-02-04T01:00', 'maintenance', '501', 'Aircon repaired and tested.', 'resolved'),
    ];
    const states = [];
    for (const day of ['02', '03', '04', '05', '06']) states.push((await run(events, `2027-02-${day}`)).items.map((i) => i.state));
    expect(states).toEqual([['new_tonight'], ['still_open'], ['newly_resolved'], ['resolved_earlier'], []]);
  });

  it('does not depend on array order', async () => {
    const events = [
      ev('2027-02-01T23:30', 'facilities', null, 'Leak near room 610.', 'unresolved'),
      ev('2027-02-02T23:40', 'facilities', null, 'Leak near room 610 fixed.', 'resolved'),
      ev('2027-02-02T23:50', 'deposit_issue', '702', 'Card declined for USD 80 deposit.', 'unresolved', 'Ana Ruiz'),
    ];
    expect(await run([...events].reverse(), '2027-02-03')).toEqual(await run(events, '2027-02-03'));
  });

  it('keeps guests apart when they use the same room', async () => {
    const { items } = await run([
      ev('2027-02-01T23:30', 'deposit_issue', '702', 'No deposit collected.', 'unresolved', 'Ana Ruiz'),
      ev('2027-02-03T23:30', 'deposit_issue', '702', 'Deposit card declined.', 'unresolved', 'Bo Lind'),
    ], '2027-02-04');
    expect(items.map((i) => i.state).sort()).toEqual(['new_tonight', 'still_open']);
  });

  it('keeps different problems in one room apart', async () => {
    const { items } = await run([
      ev('2027-02-01T23:30', 'maintenance', '501', 'Aircon not cooling.', 'unresolved'),
      ev('2027-02-02T23:30', 'maintenance', '501', 'Water leak under the sink, fixed.', 'resolved'),
    ], '2027-02-03');
    expect(items).toHaveLength(2);
    expect(items.find((i) => i.topic === 'aircon')!.state).toBe('still_open');
  });

  it('reopens a settled thread when a later entry disputes it', async () => {
    const { items } = await run([
      ev('2027-02-01T23:30', 'no_show', '330', 'No-show, not charged yet.', 'unresolved', 'Cy Oduya'),
      ev('2027-02-02T23:30', 'finance_note', '330', 'No-show fee charged.', 'resolved', 'Cy Oduya'),
      ev('2027-02-03T23:30', 'finance_note', '330', 'Guest disputes the no-show fee.', 'pending', 'Cy Oduya'),
    ], '2027-02-04');
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ state: 'still_open', priority: 'act' });
    expect(items[0]!.refs).toHaveLength(3);
  });

  it('closes only the rooms that a partial fix names', async () => {
    const { items } = await run([
      ev('2027-02-01T23:30', 'compliance', null, 'Passports not scanned: rooms 11, 12 and 13.', 'unresolved'),
      ev('2027-02-02T23:30', 'compliance', '12', 'Passport scanned and submitted.', 'resolved'),
    ], '2027-02-03');
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ state: 'still_open', rooms: ['11', '13'] });
  });

  it('applies a stated reporting deadline, and only once it has been stated', async () => {
    const events = [
      ev('2027-02-01T20:00', 'check_in', '11', 'Checked in.', 'resolved', 'Di Park'),
      ev('2027-02-01T23:30', 'compliance', '11', 'Passport not scanned.', 'unresolved', 'Di Park'),
      ev('2027-02-02T00:30', 'compliance', null, 'Passport not scanned for room 12.', 'unresolved'),
      ev('2027-02-03T01:00', 'compliance', null, 'Rooms 11 and 12 still not submitted. Reporting deadline is 24 hours from check-in.', 'unresolved'),
    ];
    expect(everything((await run(events, '2027-02-02')).items[0])).not.toMatch(/deadline/i);
    const text = everything((await run(events, '2027-02-03')).items[0]);
    expect(text).toMatch(/room 11 by 2 Feb 20:00/i);
    expect(text).toMatch(/room 12 no later than 3 Feb 00:30/i);
    expect(text).toMatch(/latest possible/i);
  });

  it('does not call a deadline overdue before it has passed', async () => {
    const { items } = await run([
      ev('2027-02-01T23:30', 'compliance', '11', 'Passport not scanned. Reporting deadline is 48 hours from check-in.', 'unresolved'),
    ], '2027-02-02');
    expect(everything(items[0])).not.toMatch(/overdue/i);
    expect(everything(items[0])).toMatch(/3 Feb 23:30/);
  });

  it('acts on a scheduled repair only from the scheduled day', async () => {
    // 3 February 2027 is a Wednesday.
    const events = [ev('2027-02-01T23:30', 'maintenance', '501', 'Aircon repair scheduled for Wednesday.', 'unresolved')];
    expect((await run(events, '2027-02-02')).items[0]!.priority).toBe('pending');
    expect((await run(events, '2027-02-03')).items[0]!.priority).toBe('act');
    expect((await run(events, '2027-02-04')).items[0]!.priority).toBe('act');
  });

  it('acts when an entry asks to settle something before billing continues', async () => {
    const { items } = await run([
      ev('2027-02-01T23:30', 'note', '640', 'Room looks empty. Reconcile before we keep billing the guest.', 'pending'),
    ], '2027-02-02');
    expect(items[0]!.priority).toBe('act');
  });

  it('treats an unknown status as open and warns', async () => {
    const { items, warnings } = await run([ev('2027-02-01T23:30', 'maintenance', '501', 'Aircon noisy.', 'tbc')], '2027-02-03');
    expect(items[0]!.state).toBe('still_open');
    expect(warnings.join()).toMatch(/status/i);
  });

  it('warns about a shift without entries', async () => {
    const { warnings } = await run([ev('2027-02-01T23:30', 'maintenance', '501', 'Aircon noisy.', 'pending')], '2027-02-03');
    expect(warnings.join()).toMatch(/3 Feb/);
  });

  const DAY1 = '2027-02-01T23:30';
  const DAY2 = '2027-02-02T23:30';

  it.each([
    ['Smell of gas on floor 2, guests evacuated.', 'incident'],
    ['Guest stuck in the lift between floors 3 and 4.', 'maintenance'],
    ['Lift stopped with two people trapped inside.', 'other'],
    ['Water pouring through the ceiling of the lobby.', 'facilities'],
    ['Safe key lost. Please call the vendor first thing.', 'note'],
  ])('acts on an open emergency or urgent request: %s', async (description, type) => {
    expect((await run([ev(DAY1, type, null, description, 'pending')], '2027-02-02')).items[0]!.priority).toBe('act');
  });

  it.each([
    ['Gas smell reported, engineer found no gas leak. Resolved.', 'incident', 'resolved', 'fyi'],
    ['Guest felt unwell, declined ambulance.', 'incident', 'pending', 'pending'],
    ['Fire drill planned next week, no evacuation tonight.', 'note', 'pending', 'pending'],
    ['Lift stuck on floor 3, nobody inside.', 'maintenance', 'pending', 'pending'],
    ['Suitcase stuck in the wardrobe. Not urgent.', 'note', 'pending', 'pending'],
  ])('does not raise the alarm for: %s', async (description, type, status, priority) => {
    expect((await run([ev(DAY1, type, null, description, status)], '2027-02-02')).items[0]!.priority).toBe(priority);
  });

  it.each([
    ['maintenance', 'Shower tap broken.', 'maintenance', 'Shower tap in 401 repaired.'],
    ['complaint', 'Guest complains about dirty towels.', 'housekeeping', 'Towels replaced.'],
  ])('closes a %s when a later entry clearly names the same thing', async (t1, d1, t2, d2) => {
    const { items } = await run([ev(DAY1, t1, '401', d1, 'unresolved'), ev(DAY2, t2, '401', d2, 'resolved')], '2027-02-03');
    expect(items).toHaveLength(1);
    expect(items[0]!.state).toBe('newly_resolved');
    expect(items[0]!.refs).toHaveLength(2);
  });

  it.each([
    ['a vague fix', 'Shower tap broken.', 'All sorted now.'],
    ['a partly matching fix', 'Shower tap broken.', 'Shower curtain replaced.'],
    ['a fix for one of two problems', 'Shower tap and television broken.', 'Television repaired.'],
  ])('keeps the problem open but points to %s', async (_name, d1, d2) => {
    const events = [ev(DAY1, 'maintenance', '401', d1, 'unresolved'), ev(DAY2, 'maintenance', '401', d2, 'resolved')];
    const { items } = await run(events, '2027-02-03');
    const open = items.find((i) => i.refs[0] === events[0]!.id)!;
    expect(open.state).toBe('still_open');
    expect(open.refs).toContain(events[1]!.id);
    expect(open.text).toMatch(/may have resolved/i);
  });

  it('neither merges nor links unrelated problems in the same room', async () => {
    const events = [
      ev(DAY1, 'maintenance', '401', 'Aircon not cooling.', 'unresolved'),
      ev(DAY1, 'complaint', '401', 'Guest complains about dirty towels.', 'unresolved'),
      ev(DAY2, 'maintenance', '401', 'Bedside lamp bulb changed.', 'resolved'),
    ];
    const { items } = await run(events, '2027-02-03');
    expect(items).toHaveLength(3);
    expect(items.filter((i) => i.state === 'still_open')).toHaveLength(2);
    expect(items.every((i) => i.refs.length === 1)).toBe(true);
  });

  it('does not link a fix in another room', async () => {
    const { items } = await run([
      ev(DAY1, 'maintenance', '401', 'Shower tap broken.', 'unresolved'),
      ev(DAY2, 'maintenance', '402', 'Shower tap repaired.', 'resolved'),
    ], '2027-02-03');
    expect(items.find((i) => i.rooms.includes('401'))).toMatchObject({ state: 'still_open', refs: [expect.any(String)] });
  });

  it.each(['Rp 300000', 'Rp300.000', 'USD 80', '$80', '€ 75.50'])('recognises %s as a recorded amount', async (amount) => {
    const { items } = await run([ev(DAY1, 'deposit_issue', '401', `Deposit of ${amount} not paid.`, 'unresolved')], '2027-02-02');
    expect(everything(items[0])).not.toMatch(/amount is not recorded/i);
  });

  it('reads only the affected room when an event without a room field also names a refuge room', async () => {
    const { items } = await run([ev(DAY1, 'maintenance', null, 'Aircon not cooling in room 401. Guest moved to room 402.', 'unresolved')], '2027-02-02');
    expect(items[0]!.rooms).toEqual(['401']);
  });

  it('leaves out a long sentence instead of cutting it', async () => {
    const long = `The ${'very '.repeat(60)}long story about the television has no full stop until here.`;
    const { items } = await run([ev(DAY1, 'maintenance', '401', long, 'unresolved')], '2027-02-02');
    expect(items[0]!.text.length).toBeLessThanOrEqual(250);
    expect(items[0]!.text).toMatch(/details are in the source\.$/i);
    expect(items[0]!.flags.join()).toContain(long);
  });

  it('says once that a visit is due, and keeps the sentence with the plan in the flags', async () => {
    // 2 February 2027 is a Tuesday.
    const { items } = await run([ev(DAY1, 'maintenance', '401', 'Aircon part arrived. Repair scheduled Tuesday.', 'unresolved')], '2027-02-02');
    expect(items[0]!.text).toMatch(/Due today, 2 Feb\./);
    expect(items[0]!.text).not.toMatch(/scheduled/);
    expect(items[0]!.flags.join()).toContain('Repair scheduled Tuesday.');
  });

  it('writes the night of an older fact with both dates, also across months', async () => {
    const events = [ev('2027-01-31T23:30', 'maintenance', '401', 'Aircon not cooling.', 'unresolved')];
    expect((await run(events, '2027-02-02')).items[0]!.text).toContain('(reported overnight 31 Jan–1 Feb)');
    expect((await run([ev(DAY1, 'maintenance', '401', 'Aircon not cooling.', 'unresolved')], '2027-02-03')).items[0]!.text).toContain('(reported overnight 1–2 Feb)');
  });

  // The heading is all that a hurried reader sees, so it names the room and the object.
  it.each<[string, string, string, string]>([
    ['maintenance', 'Aircon not cooling.', 'unresolved', '431: Follow up the aircon repair.'],
    ['maintenance', 'Aircon part arrived. Repair scheduled Tuesday.', 'unresolved', '431: Confirm the aircon repair visit today.'],
    ['facilities', 'Leak under the sink.', 'unresolved', '431: Follow up the leak repair.'],
    ['compliance', 'Passport of the guest not yet scanned for immigration.', 'pending', '431: Scan and submit the passport.'],
    ['maintenance', 'Guest stuck in the lift.', 'unresolved', '431: Free the trapped person now.'],
    ['incident', 'Smell of gas, guests evacuated.', 'unresolved', '431: Check the danger now and make sure everyone is safe.'],
    ['maintenance', 'Tap broken.', 'unresolved', '431: Follow up the maintenance entry.'],
  ])('starts %s "%s" (%s) with a heading that makes sense alone', async (type, description, status, heading) => {
    const { items } = await run([ev(DAY1, type, '431', description, status)], '2027-02-02');
    expect(items[0]!.text.startsWith(heading), items[0]!.text).toBe(true);
    expect(items[0]!.action).toBe(heading.slice('431: '.length));
  });

  it('asks whether a visit took place when its day has passed', async () => {
    const { items } = await run([ev(DAY1, 'maintenance', '431', 'Aircon part arrived. Repair scheduled Tuesday.', 'unresolved')], '2027-02-04');
    expect(items[0]!.action).toBe('Check whether the aircon repair visit took place.');
  });
});
