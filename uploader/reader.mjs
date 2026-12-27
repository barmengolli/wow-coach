// Reads one log at a time for sync.mjs, which runs a few of these side by side.
import { parentPort } from 'node:worker_threads';
import { readLog } from './parser.mjs';

parentPort.on('message', async (file) => {
  try { const runs = []; for await (const run of readLog(file)) runs.push(run); parentPort.postMessage({ runs }); }
  catch (e) { parentPort.postMessage({ error: e.message }); }
});
