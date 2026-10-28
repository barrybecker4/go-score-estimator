import { getProbabilityMap, useFetch } from '@sabaki/deadstones';
import wasmUrl from '@sabaki/deadstones/wasm/deadstones_bg.wasm?url';
import { ownershipIterations } from '../go/assess';

useFetch(wasmUrl);

type RequestMessage = { id: number; signboard: number[][] };
type ResponseMessage = { id: number; ownership?: number[][]; error?: string };

const scope = globalThis as unknown as {
  onmessage: ((event: MessageEvent<RequestMessage>) => void) | null;
  postMessage: (message: ResponseMessage) => void;
};

scope.onmessage = (event) => {
  void answer(event.data);
};

async function answer(request: RequestMessage): Promise<void> {
  try {
    const ownership = await getProbabilityMap(request.signboard, ownershipIterations);
    scope.postMessage({ id: request.id, ownership });
  } catch (error) {
    scope.postMessage({
      id: request.id,
      error: error instanceof Error ? error.message : 'The ownership map failed.'
    });
  }
}
