import { classifyChains, toSignboard, type ChainDecision } from './life-death';
import type { Board } from './types';

export const analysisTimeoutMs = 8000;
export const ownershipIterations = 400;

export type OwnershipReader = (signboard: number[][], signal: AbortSignal) => Promise<number[][]>;

export async function assessChains(
  board: Board,
  readOwnership: OwnershipReader,
  options?: { timeoutMs?: number; signal?: AbortSignal }
): Promise<{ chains: ChainDecision[]; fallback: boolean }> {
  const caller = options?.signal;
  if (caller?.aborted) throw cancelled();

  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), options?.timeoutMs ?? analysisTimeoutMs);
  const cancelFromCaller = () => timeout.abort();
  caller?.addEventListener('abort', cancelFromCaller);

  try {
    const ownership = await Promise.race([
      readOwnership(toSignboard(board), timeout.signal),
      abortAsError(timeout.signal)
    ]);
    if (caller?.aborted) throw cancelled();
    return { chains: classifyChains(board, ownership), fallback: false };
  } catch (error) {
    if (caller?.aborted) throw error instanceof DOMException ? error : cancelled();
    return { chains: classifyChains(board, []), fallback: true };
  } finally {
    clearTimeout(timer);
    caller?.removeEventListener('abort', cancelFromCaller);
  }
}

function cancelled(): DOMException {
  return new DOMException('The analysis was cancelled.', 'AbortError');
}

function abortAsError(signal: AbortSignal): Promise<never> {
  return new Promise((_resolve, reject) => {
    if (signal.aborted) {
      reject(cancelled());
      return;
    }
    signal.addEventListener('abort', () => reject(cancelled()), { once: true });
  });
}
