import { z } from 'zod';

const event = z.object({
  id: z.string().min(1),
  timestamp: z.iso.datetime({ offset: true }),
  type: z.string(),
  room: z.string().nullish(),
  guest: z.string().nullish(),
  description: z.string(),
  status: z.string(),
});

export const handoverRequestSchema = z.object({
  hotel: z.object({
    id: z.string().min(1),
    name: z.string(),
    timezone: z.string().regex(/^[+-](0\d|1[0-4]):[0-5]\d$/),
  }),
  events: z.array(event),
  proseText: z.string(),
  morningDate: z.iso.date(),
});
