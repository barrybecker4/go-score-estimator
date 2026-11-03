import { describe, expect, it } from 'vitest';
import { assessChains } from './assess';
import { createBoard, updateStone } from './board';

describe('assessChains', () => {
  it('sends a signboard and classifies the returned ownership', async () => {
    const board = updateStone(createBoard(9), { x: 1, y: 2 }, 'black');
    let received: number[][] | undefined;

    const result = await assessChains(board, async (signboard) => {
      received = signboard;
      const ownership = signboard.map((row) => row.map(() => 0));
      ownership[2][1] = 0.95;
      return ownership;
    });

    expect(received?.[2][1]).toBe(1);
    expect(received?.[0][0]).toBe(0);
    expect(result.ownership[2][1]).toBe(0.95);
    expect(result.chains).toEqual([
      { color: 'black', points: [{ x: 1, y: 2 }], status: 'alive', guess: 'alive' }
    ]);
  });

  it('rejects when the board analysis is cancelled', async () => {
    const controller = new AbortController();
    const pending = assessChains(
      updateStone(createBoard(9), { x: 0, y: 0 }, 'white'),
      (_signboard, signal) =>
        new Promise<number[][]>((_resolve, reject) => {
          signal.addEventListener('abort', () => {
            reject(new DOMException('The analysis was cancelled.', 'AbortError'));
          });
        }),
      { signal: controller.signal, timeoutMs: 5000 }
    );

    controller.abort();

    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('rejects when analysis exceeds the timeout', async () => {
    const board = updateStone(
      updateStone(createBoard(9), { x: 0, y: 0 }, 'black'),
      { x: 4, y: 4 },
      'white'
    );

    await expect(
      assessChains(
        board,
        (_signboard, signal) =>
          new Promise<number[][]>((_resolve, reject) => {
            signal.addEventListener('abort', () => {
              reject(new Error('The analysis timed out.'));
            });
          }),
        { timeoutMs: 20 }
      )
    ).rejects.toThrow(/timed out/);
  });

  it('rejects when analysis fails', async () => {
    await expect(
      assessChains(updateStone(createBoard(9), { x: 3, y: 3 }, 'black'), async () => {
        throw new Error('The ownership map failed.');
      })
    ).rejects.toThrow('The ownership map failed.');
  });
});
