import { readFileSync } from 'node:fs';

const root = new URL('../../docs/assessment/data/', import.meta.url);
const feed = JSON.parse(readFileSync(new URL('events.json', root), 'utf8'));

export const proseText = readFileSync(new URL('night-logs.md', root), 'utf8');

export const sampleRequest = (morningDate: string) => ({
  hotel: feed.hotel,
  events: structuredClone(feed.events) as Array<Record<string, unknown>>,
  proseText,
  morningDate,
});
