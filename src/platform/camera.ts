/** "environment" is the camera on the back of the device; "user" is the one facing the person. */
export type CameraFacing = "environment" | "user";

export type CameraFeed = {
  /** Give this to a video element's `srcObject`. */
  stream: MediaStream;
  /** The side the camera that opened is on; it may differ from the side asked for. */
  facing: CameraFacing;
  /** True when the device has another camera to switch to. */
  canSwitch: boolean;
  /** Turns the camera off. Safe to call twice. */
  stop: () => void;
};

/**
 * Turns a camera on. The picture stays on the device: nothing here sends or records it.
 * The first call makes the system (the app) or the browser (the web version) ask for permission.
 * @returns null when no camera can be used — permission refused, no camera, or it is busy.
 *   The reasons are not told apart; the screen shows the same message for all (REQ-068).
 */
export async function openCamera(
  facing: CameraFacing,
): Promise<CameraFeed | null> {
  if (!navigator.mediaDevices?.getUserMedia) return null;
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: facing },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
    });
  } catch {
    return null;
  }
  const stop = () => {
    for (const track of stream.getTracks()) track.stop();
  };
  const track = stream.getVideoTracks()[0];
  if (!track) {
    stop();
    return null;
  }
  const cameras = await countCameras();
  const reported = track.getSettings().facingMode;
  return {
    stream,
    // A lone camera that does not say where it points is a laptop's, which faces the person.
    facing:
      reported === "environment" || reported === "user"
        ? reported
        : cameras < 2
          ? "user"
          : facing,
    canSwitch: cameras >= 2,
    stop,
  };
}

async function countCameras(): Promise<number> {
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.filter((device) => device.kind === "videoinput").length;
  } catch {
    return 1;
  }
}
