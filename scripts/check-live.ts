import { readFileSync } from 'node:fs';
import type { Trace } from '../src/common/trace.js';
import type { HandoverRequest } from '../src/common/types.js';
import { createModel } from '../src/services/create-model.js';
import { generateHandover } from '../src/services/handover.js';
import { evidenceOf, may29, may30, type Row } from '../tests/support/expected.js';
import { sampleRequest } from '../tests/support/sample.js';

// Calls the real API, so it is not part of npm test. Both mornings read the same log and share one call.
// With a file name, it prints the handover for that request instead.
let calls = 0;
const model = createModel(process.env, () => { calls += 1; });

const compare = async (morning: string, rows: Row[]): Promise<number> => {
  const trace: Trace = {};
  const body = await generateHandover(sampleRequest(morning) as unknown as HandoverRequest, model, trace);
  const left = [...body.items];
  let differences = 0;
  const report = (text: string) => { differences += 1; console.log(`  DIFF ${text}`); };

  console.log(`\n${morning}: ${body.items.length} items, ${rows.length} expected`);
  for (const row of rows) {
    const key = [...row.evidence].sort().join();
    const index = left.findIndex((i) => evidenceOf(i, body).join() === key);
    if (index < 0) { report(`${row.thread}: no item with evidence ${key}`); continue; }
    const [item] = left.splice(index, 1);
    if (item!.state !== row.state) report(`${row.thread}: state ${item!.state}, expected ${row.state}`);
    if (item!.priority !== row.priority) report(`${row.thread}: priority ${item!.priority}, expected ${row.priority}`);
    if (item!.rooms.join() !== row.rooms.join()) report(`${row.thread}: rooms ${item!.rooms.join() || 'none'}, expected ${row.rooms.join() || 'none'}`);
    if (item!.text.length > 250) report(`${row.thread}: text has ${item!.text.length} characters`);
    const everything = [item!.text, ...item!.flags].join(' ');
    for (const p of row.says) if (!p.test(everything)) report(`${row.thread}: does not mention ${p}\n       ${everything}`);
    for (const p of row.inText ?? []) if (!p.test(item!.text)) report(`${row.thread}: text does not mention ${p}\n       ${item!.text}`);
    for (const p of row.never ?? []) if (p.test(everything)) report(`${row.thread}: must not mention ${p}\n       ${everything}`);
  }
  for (const item of left) report(`unexpected item [${item.priority}/${item.state}] ${item.text}\n       evidence ${evidenceOf(item, body).join()}`);
  for (const removed of trace.removed ?? []) console.log(`  removed: ${JSON.stringify(removed)}`);
  const act = body.items.filter((i) => i.priority === 'act');
  console.log(`  words in act items: ${act.flatMap((i) => i.text.split(/\s+/)).filter((w) => /[\p{L}\p{N}]/u.test(w)).length}`);
  for (const warning of body.warnings) console.log(`  warning: ${warning}`);
  if (differences === 0) console.log('  matches the expected table');
  return differences;
};

const main = async () => {
  const file = process.argv[2];
  if (file) {
    const body = await generateHandover(JSON.parse(readFileSync(file, 'utf8')) as HandoverRequest, model);
    console.log(JSON.stringify(body, null, 2));
  } else {
    const differences = await compare('2026-05-29', may29) + await compare('2026-05-30', may30);
    process.exitCode = differences === 0 ? 0 : 1;
  }
};

main()
  .catch((error: Error) => { console.error(`Live check failed: ${error.message}`); process.exitCode = 1; })
  .finally(() => console.log(`Gemini calls: ${calls}`));
