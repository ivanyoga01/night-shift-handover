// Entry file for Vercel only. It must stay in this folder and import express, because Vercel would otherwise pick
// src/app.ts, which exports no finished app. Everything else starts with src/index.ts.
import type { Express } from 'express';
import { createApp } from './src/app.js';
import { readConfig } from './src/config.js';
import { createModel } from './src/services/create-model.js';

const app: Express = createApp({ model: createModel(process.env), config: readConfig(process.env) });

export default app;

// Vercel reads this while building. The same setting in vercel.json is ignored for Express (checked with CLI 69.12.0).
// It is longer than MODEL_TIMEOUT_MS, so that a slow model gives our own error and not a cut connection.
export const config = { maxDuration: 60 };
