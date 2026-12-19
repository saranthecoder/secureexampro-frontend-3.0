import { useCallback, useEffect, useRef, useState } from "react";

export interface EntireScreenShareResult {
  stream: MediaStream | null;
  error: string | null;
}

export async function requestEntireScreenStream(
  onTrackEnded?: () => void
): Promise<EntireScreenShareResult> {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getDisplayMedia) {
    return {
      stream: null,
      error: "Screen sharing (getDisplayMedia) is not supported or requires HTTPS/localhost in this browser.",
    };
  }

  try {
    const displayStream = await navigator.mediaDevices.getDisplayMedia({
      video: {
        displaySurface: "monitor",
        width: { max: 1280 },
        height: { max: 720 },
        frameRate: { max: 5 },
      } as MediaTrackConstraints,
      audio: false,
      ...( { surfaceSwitching: "exclude" } as Record<string, unknown> ),
    } as DisplayMediaStreamOptions);

    const videoTrack = displayStream.getVideoTracks()[0];
    const settings = videoTrack?.getSettings ? (videoTrack.getSettings() as MediaTrackSettings & { displaySurface?: string }) : undefined;

    if (settings?.displaySurface && settings.displaySurface !== "monitor") {
      displayStream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      return {
        stream: null,
        error: "You selected a tab or window. You must choose 'Entire Screen' to continue.",
      };
    }

    if (videoTrack && onTrackEnded) {
      videoTrack.onended = () => {
        onTrackEnded();
      };
    }

    return { stream: displayStream, error: null };
  } catch (err: any) {
    return {
      stream: null,
      error:
        err?.name === "NotAllowedError"
          ? "Screen sharing permission was cancelled or denied. You must share your entire screen to proceed."
          : err?.message || "Unable to start entire-screen sharing.",
    };
  }
}

export function useEntireScreenShare(
  active: boolean,
  externalStream: MediaStream | null = null,
  externalRequest?: () => Promise<boolean>
) {
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [isScreenShared, setIsScreenShared] = useState(false);
  const [screenError, setScreenError] = useState<string | null>(null);
  const [isRequesting, setIsRequesting] = useState(false);
  const streamRef = useRef<MediaStream | null>(null);

  const hasExternalLive = Boolean(
    externalStream && externalStream.getVideoTracks().some((t) => t.readyState === "live")
  );

  const stopScreenShare = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      streamRef.current = null;
    }
    setScreenStream(null);
    setIsScreenShared(false);
  }, []);

  const requestScreenShare = useCallback(async (): Promise<boolean> => {
    if (externalRequest) {
      return externalRequest();
    }
    setIsRequesting(true);
    setScreenError(null);
    const { stream, error } = await requestEntireScreenStream(() => {
      streamRef.current = null;
      setScreenStream(null);
      setIsScreenShared(false);
      setScreenError("Entire screen sharing stopped. Re-share your entire screen to continue.");
    });
    setIsRequesting(false);

    if (error || !stream) {
      setScreenError(error || "You must share your entire screen to continue.");
      setIsScreenShared(false);
      return false;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
    }
    streamRef.current = stream;
    setScreenStream(stream);
    setIsScreenShared(true);
    setScreenError(null);
    return true;
  }, []);

  useEffect(() => {
    if (!active && streamRef.current) {
      stopScreenShare();
    }
  }, [active, stopScreenShare]);

  useEffect(() => {
    return () => {
      stopScreenShare();
    };
  }, [stopScreenShare]);

  return {
    screenStream: hasExternalLive ? externalStream : screenStream,
    isScreenShared: hasExternalLive ? true : isScreenShared,
    screenError,
    isRequesting,
    requestScreenShare,
    stopScreenShare,
  };
}
