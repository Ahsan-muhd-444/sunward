/** Inside a frame of another page the browser may forbid gamepads. Then it throws an error at whoever asks. */
let refused = false;

/** The gamepad that is plugged in, if there is one with the usual buttons. */
export const gamepad = (): Gamepad | undefined => {
  if (refused) return undefined;
  try {
    return navigator.getGamepads?.().find((p) => p?.connected && p.mapping === 'standard') ?? undefined;
  } catch {
    refused = true;
    return undefined;
  }
};
