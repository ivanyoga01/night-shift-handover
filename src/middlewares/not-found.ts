import type { RequestHandler } from 'express';
import { HttpError } from '../common/http-error.js';

export const notFound: RequestHandler = (_req, _res, next) => next(new HttpError('Not found', 404, 'NOT_FOUND'));
