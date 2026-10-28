declare module '@sabaki/deadstones' {
  export function useFetch(path: string): unknown;
  export function getProbabilityMap(data: number[][], iterations: number): Promise<number[][]>;
}
