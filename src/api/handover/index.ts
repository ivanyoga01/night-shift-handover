import { Router } from 'express';
import { HttpError } from '../../common/http-error.js';
import type { ModelClient } from '../../common/types.js';
import { generateHandover } from '../../services/handover.js';
import { handoverRequestSchema } from './schema.js';

export const handoverRouter = (model: ModelClient): Router => {
  const router = Router();
  router.post('/', async (req, res) => {
    const parsed = handoverRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      // Name the fields only. The values can be guest data.
      const fields = [...new Set(parsed.error.issues.map((i) => i.path.join('.') || 'body'))].slice(0, 10);
      throw new HttpError(`Invalid request: ${fields.join(', ')}`, 400, 'INVALID_REQUEST');
    }
    res.json(await generateHandover(parsed.data, model));
  });
  return router;
};
