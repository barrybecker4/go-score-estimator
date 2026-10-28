import type { OwnershipReader } from '#lib/go/assess';

type ResponseMessage = { id: number; ownership?: number[][]; error?: string };
type Pending = {
  resolve: (ownership: number[][]) => void;
  reject: (error: Error) => void;
};

let worker: Worker | null = null;
let nextId = 0;
const pending = new Map<number, Pending>();

export const readOwnership: OwnershipReader = (signboard, signal) => {
  if (signal.aborted) {
    return Promise.reject(new DOMException('The analysis was cancelled.', 'AbortError'));
  }

  const id = ++nextId;
  const current = ensureWorker();

  return new Promise((resolve, reject) => {
    const onAbort = () => {
      pending.delete(id);
      replaceWorker();
      reject(new DOMException('The analysis was cancelled.', 'AbortError'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
    pending.set(id, {
      resolve: (ownership) => {
        signal.removeEventListener('abort', onAbort);
        resolve(ownership);
      },
      reject: (error) => {
        signal.removeEventListener('abort', onAbort);
        reject(error);
      }
    });
    current.postMessage({ id, signboard });
  });
};

function ensureWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('./deadstones.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (event: MessageEvent<ResponseMessage>) => {
    const request = pending.get(event.data.id);
    if (!request) return;
    pending.delete(event.data.id);
    if (event.data.ownership) request.resolve(event.data.ownership);
    else request.reject(new Error(event.data.error ?? 'The ownership map failed.'));
  };
  worker.onerror = () => {
    const error = new Error('The ownership map failed.');
    for (const request of pending.values()) request.reject(error);
    pending.clear();
    worker?.terminate();
    worker = null;
  };
  return worker;
}

function replaceWorker(): void {
  worker?.terminate();
  worker = null;
  const error = new DOMException('The analysis was cancelled.', 'AbortError');
  for (const request of pending.values()) request.reject(error);
  pending.clear();
}
