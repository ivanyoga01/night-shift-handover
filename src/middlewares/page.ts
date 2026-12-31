import { fileURLToPath } from 'node:url';
import express, { Router, type RequestHandler } from 'express';

const folder = (path: string) => fileURLToPath(new URL(`../../${path}`, import.meta.url));

const secureHeaders: RequestHandler = (_req, res, next) => {
  // Even if hotel text ended up as HTML, no script or style in it would run.
  res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
};

/** The browser view and the invented sample it can load. */
export const page = (): Router => {
  const router = Router();
  router.use(secureHeaders);
  router.use(express.static(folder('public'), { redirect: false }));
  router.use('/sample', express.static(folder('docs/assessment/data'), { index: false, redirect: false }));
  return router;
};
