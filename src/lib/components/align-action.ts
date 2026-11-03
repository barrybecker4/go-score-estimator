/** Primary-button disable rules for the Align step. */
export function isReadStonesDisabled(options: { busy: boolean; photoReady: boolean }): boolean {
  return options.busy || !options.photoReady;
}
