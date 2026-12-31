import { Router } from 'express';
import { HttpError } from '../../common/http-error.js';
import type { Handover, ModelClient, Priority } from '../../common/types.js';
import { logger } from '../../logger.js';
import { contextOf, elapsed } from '../../middlewares/request-context.js';
import { generateHandover } from '../../services/handover.js';
import { fieldProblems, handoverRequestSchema, safeContext } from './schema.js';

const countByPriority = ({ items }: Handover): Record<Priority, number> => {
  const counts = { act: 0, pending: 0, fyi: 0 };
  for (const item of items) counts[item.priority] += 1;
  return counts;
};

export const handoverRouter = (model: ModelClient): Router => {
  const router = Router();
  router.post('/', async (req, res) => {
    const { requestId, startedAt, trace } = contextOf(res);
    Object.assign(trace, safeContext(req.body));

    const parsed = handoverRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      const fields = fieldProblems(parsed.error);
      throw new HttpError(`The request is not valid. Check: ${fields.map((f) => f.field).join(', ')}.`, 400, 'INVALID_REQUEST', { fields });
    }

    const handover = await generateHandover(parsed.data, model, trace);
    const { removed = [], unreadSources = [], ...summary } = trace;
    if (removed.length > 0) {
      logger.warn('statements removed', { requestId, hotelId: trace.hotelId, morningDate: trace.morningDate, removed, unreadSources });
    }
    logger.info('handover generated', {
      requestId, ...summary, items: countByPriority(handover), warnings: handover.warnings.length, durationMs: elapsed(startedAt),
    });
    res.json(handover);
  });
  return router;
};
