import { Writable } from 'node:stream';
import { transports } from 'winston';
import { logger } from '../../src/logger.js';

/** Collects log lines exactly as they are written. */
export const captureLogs = () => {
  const lines: string[] = [];
  const stream = new Writable({ write(chunk, _encoding, done) { lines.push(String(chunk)); done(); } });
  const transport = new transports.Stream({ stream });
  logger.add(transport);
  return {
    lines,
    entries: () => lines.map((l) => JSON.parse(l) as Record<string, any>),
    stop: () => { logger.remove(transport); },
  };
};
