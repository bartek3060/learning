import { ChildProcess, fork } from 'node:child_process';
import { join } from 'node:path';

const WORKERS = 3;
const RESTART_DELAY_MS = 1_000;
const workerScript = join(__dirname, 'worker.js');

const workers = new Set<ChildProcess>();
let stopping = false;

function startWorker(): void {
  const worker = fork(workerScript);
  workers.add(worker);
  console.log(`[supervisor] started worker ${worker.pid}`);

  worker.on('exit', (code) => {
    workers.delete(worker);
    if (stopping) return;
    console.log(`[supervisor] worker ${worker.pid} exited with code ${code}, restarting`);
    setTimeout(startWorker, RESTART_DELAY_MS);
  });
}

for (let i = 0; i < WORKERS; i++) {
  startWorker();
}

process.on('SIGINT', () => {
  stopping = true;
  workers.forEach((worker) => worker.kill('SIGTERM'));
  process.exit(0);
});
