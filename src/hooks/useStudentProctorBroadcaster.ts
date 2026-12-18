import { useCallback, useEffect, useRef, useState } from "react";
import { getProctorWsUrl, getRtcIceServers } from "@/utils/proctorWsUrl";

export interface UseStudentProctorBroadcasterOptions {
  enabled: boolean;
  examType: "cbt" | "notepad" | "coding" | "interview";
  examCode: string;
  studentEmail: string;
  studentName?: string;
  screenStream: MediaStream | null;
  cameraStream?: MediaStream | null;
  acquireFallbackCamera?: boolean;
  environmentAlerts?: string[];
}

async function captureThumbDataUrl(
  stream: MediaStream | null | undefined,
  maxWidth: number,
  quality: number
): Promise<string | null> {
  if (!stream) return null;
  const track = stream.getVideoTracks()[0];
  if (!track || track.readyState !== "live") return null;

  try {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;
    await new Promise<void>((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        resolve();
      };
      video.onloadedmetadata = finish;
      setTimeout(finish, 400);
    });
    await video.play().catch(() => {});

    const srcW = video.videoWidth || track.getSettings?.().width || maxWidth;
    const srcH = video.videoHeight || track.getSettings?.().height || Math.round((maxWidth * 9) / 16);
    if (!srcW || !srcH) {
      video.srcObject = null;
      return null;
    }

    const scale = Math.min(1, maxWidth / srcW);
    const w = Math.max(80, Math.round(srcW * scale));
    const h = Math.max(60, Math.round(srcH * scale));

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      video.srcObject = null;
      return null;
    }
    ctx.drawImage(video, 0, 0, w, h);
    video.srcObject = null;
    return canvas.toDataURL("image/jpeg", quality);
  } catch {
    return null;
  }
}

export function useStudentProctorBroadcaster({
  enabled,
  examType,
  examCode,
  studentEmail,
  studentName = "",
  screenStream,
  cameraStream = null,
  acquireFallbackCamera = true,
  environmentAlerts = [],
}: UseStudentProctorBroadcasterOptions) {
  const [fallbackCamStream, setFallbackCamStream] = useState<MediaStream | null>(null);
  const [snapshotStreamingActive, setSnapshotStreamingActive] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const snapshotIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fallbackCamRef = useRef<MediaStream | null>(null);

  const hasPassedVideoTrack = Boolean(
    cameraStream && cameraStream.getVideoTracks().some((t) => t.readyState === "live")
  );
  const activeCameraStream = hasPassedVideoTrack ? cameraStream : fallbackCamStream;

  const latestPropsRef = useRef({
    examType,
    examCode: (examCode || "").trim().toUpperCase(),
    studentEmail: (studentEmail || "").trim().toLowerCase(),
    studentName,
    screenStream,
    activeCameraStream,
    environmentAlerts,
  });
  latestPropsRef.current = {
    examType,
    examCode: (examCode || "").trim().toUpperCase(),
    studentEmail: (studentEmail || "").trim().toLowerCase(),
    studentName,
    screenStream,
    activeCameraStream,
    environmentAlerts,
  };

  // Best-effort lightweight fallback camera capture when the exam mode doesn't already have a video stream
  useEffect(() => {
    if (!enabled || !acquireFallbackCamera || hasPassedVideoTrack) {
      if (fallbackCamRef.current) {
        fallbackCamRef.current.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {}
        });
        fallbackCamRef.current = null;
        setFallbackCamStream(null);
      }
      return;
    }

    let cancelled = false;
    navigator.mediaDevices
      ?.getUserMedia({
        video: { width: { ideal: 320, max: 480 }, height: { ideal: 240, max: 360 }, frameRate: { max: 10 } },
        audio: false,
      })
      .then((cam) => {
        if (cancelled) {
          cam.getTracks().forEach((t) => t.stop());
          return;
        }
        fallbackCamRef.current = cam;
        setFallbackCamStream(cam);
      })
      .catch(() => {
        // Camera unavailable/denied — continue with Entire Screen stream cleanly
      });

    return () => {
      cancelled = true;
    };
  }, [acquireFallbackCamera, enabled, hasPassedVideoTrack]);

  useEffect(() => {
    return () => {
      if (fallbackCamRef.current) {
        fallbackCamRef.current.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {}
        });
        fallbackCamRef.current = null;
      }
    };
  }, []);

  const stopSnapshotLoop = useCallback(() => {
    if (snapshotIntervalRef.current) {
      clearInterval(snapshotIntervalRef.current);
      snapshotIntervalRef.current = null;
    }
    setSnapshotStreamingActive(false);
  }, []);

  const emitOneSnapshot = useCallback(async () => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    const { screenStream: sc, activeCameraStream: cam } = latestPropsRef.current;

    const [screenThumb, cameraThumb] = await Promise.all([
      captureThumbDataUrl(sc, 480, 0.5),
      captureThumbDataUrl(cam, 240, 0.55),
    ]);

    if (ws.readyState !== WebSocket.OPEN) return;
    ws.send(
      JSON.stringify({
        type: "snapshot_frame",
        screenThumb,
        cameraThumb,
        hasScreen: Boolean(sc?.getVideoTracks().some((t) => t.readyState === "live")),
        hasCamera: Boolean(cam?.getVideoTracks().some((t) => t.readyState === "live")),
      })
    );
  }, []);

  const startSnapshotLoop = useCallback(
    (intervalMs = 5000) => {
      stopSnapshotLoop();
      setSnapshotStreamingActive(true);
      void emitOneSnapshot();
      snapshotIntervalRef.current = setInterval(() => {
        void emitOneSnapshot();
      }, Math.max(3000, Math.min(15000, intervalMs)));
    },
    [emitOneSnapshot, stopSnapshotLoop]
  );

  const closePeer = useCallback((viewerId: string) => {
    const pc = peersRef.current.get(viewerId);
    if (pc) {
      try {
        pc.close();
      } catch {}
      peersRef.current.delete(viewerId);
    }
  }, []);

  const closeAllPeers = useCallback(() => {
    for (const viewerId of Array.from(peersRef.current.keys())) {
      closePeer(viewerId);
    }
  }, [closePeer]);

  const createOfferForViewer = useCallback(
    async (viewerId: string) => {
      closePeer(viewerId);
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return;

      const pc = new RTCPeerConnection({ iceServers: getRtcIceServers() });
      peersRef.current.set(viewerId, pc);

      const { screenStream: sc, activeCameraStream: cam } = latestPropsRef.current;
      const trackMeta: { screenTrackId: string | null; cameraTrackId: string | null } = {
        screenTrackId: null,
        cameraTrackId: null,
      };

      const scTrack = sc?.getVideoTracks().find((t) => t.readyState === "live");
      if (scTrack && sc) {
        trackMeta.screenTrackId = scTrack.id;
        const sender = pc.addTrack(scTrack, sc);
        try {
          const params = sender.getParameters();
          params.encodings = [{ maxBitrate: 320000, maxFramerate: 8 }];
          await sender.setParameters(params).catch(() => {});
        } catch {}
      }

      const camTrack = cam?.getVideoTracks().find((t) => t.readyState === "live");
      if (camTrack && cam) {
        trackMeta.cameraTrackId = camTrack.id;
        const sender = pc.addTrack(camTrack, cam);
        try {
          const params = sender.getParameters();
          params.encodings = [{ maxBitrate: 150000, maxFramerate: 12 }];
          await sender.setParameters(params).catch(() => {});
        } catch {}
      }

      pc.onicecandidate = (ev) => {
        if (ev.candidate && wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(
            JSON.stringify({
              type: "rtc_ice",
              viewerId,
              candidate: ev.candidate,
            })
          );
        }
      };

      pc.onconnectionstatechange = () => {
        if (["failed", "closed"].includes(pc.connectionState)) {
          closePeer(viewerId);
        }
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: "rtc_offer",
            viewerId,
            sdp: pc.localDescription,
            trackMeta,
          })
        );
      }
    },
    [closePeer]
  );

  // Sync live track availability changes
  useEffect(() => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(
      JSON.stringify({
        type: "update_tracks",
        hasScreen: Boolean(screenStream?.getVideoTracks().some((t) => t.readyState === "live")),
        hasCamera: Boolean(activeCameraStream?.getVideoTracks().some((t) => t.readyState === "live")),
      })
    );
  }, [activeCameraStream, screenStream]);

  // Sync environment alerts (detected Chrome extensions, AI overlays, extended monitors)
  useEffect(() => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(
      JSON.stringify({
        type: "environment_alert",
        alerts: environmentAlerts,
      })
    );
  }, [environmentAlerts]);

  // Main WebSocket connection lifecycle
  useEffect(() => {
    const cleanCode = (examCode || "").trim().toUpperCase();
    const cleanEmail = (studentEmail || "").trim().toLowerCase();

    if (!enabled || !cleanCode || !cleanEmail) {
      stopSnapshotLoop();
      closeAllPeers();
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {}
        wsRef.current = null;
      }
      return;
    }

    let disposed = false;

    const connect = () => {
      if (disposed) return;
      const ws = new WebSocket(getProctorWsUrl());
      wsRef.current = ws;

      ws.onopen = () => {
        if (disposed) {
          ws.close();
          return;
        }
        const cur = latestPropsRef.current;
        ws.send(
          JSON.stringify({
            type: "register_student",
            examType: cur.examType,
            examCode: cur.examCode,
            studentEmail: cur.studentEmail,
            studentName: cur.studentName,
            hasScreen: Boolean(cur.screenStream?.getVideoTracks().some((t) => t.readyState === "live")),
            hasCamera: Boolean(
              cur.activeCameraStream?.getVideoTracks().some((t) => t.readyState === "live")
            ),
            alerts: cur.environmentAlerts || [],
          })
        );
      };

      ws.onmessage = async (event) => {
        let msg: any;
        try {
          msg = JSON.parse(String(event.data || ""));
        } catch {
          return;
        }
        if (!msg || typeof msg !== "object") return;

        if (msg.type === "registered" || msg.type === "snapshot_control") {
          const wantsSnap = Boolean(msg.type === "registered" ? msg.snapshotEnabled : msg.enabled);
          if (wantsSnap) {
            startSnapshotLoop(Number(msg.intervalMs || 5000));
          } else {
            stopSnapshotLoop();
          }
          return;
        }

        if (msg.type === "rtc_request_offer" && msg.viewerId) {
          await createOfferForViewer(String(msg.viewerId));
          return;
        }

        if (msg.type === "rtc_answer" && msg.viewerId && msg.sdp) {
          const pc = peersRef.current.get(String(msg.viewerId));
          if (pc) {
            await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp)).catch(() => {});
          }
          return;
        }

        if (msg.type === "rtc_ice" && msg.viewerId && msg.candidate) {
          const pc = peersRef.current.get(String(msg.viewerId));
          if (pc) {
            await pc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
          }
          return;
        }

        if (msg.type === "rtc_stop" && msg.viewerId) {
          closePeer(String(msg.viewerId));
        }
      };

      ws.onclose = () => {
        stopSnapshotLoop();
        closeAllPeers();
        if (!disposed) {
          reconnectTimeoutRef.current = setTimeout(connect, 3500);
        }
      };
    };

    connect();

    return () => {
      disposed = true;
      stopSnapshotLoop();
      closeAllPeers();
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {}
        wsRef.current = null;
      }
    };
  }, [
    closeAllPeers,
    closePeer,
    createOfferForViewer,
    enabled,
    examCode,
    startSnapshotLoop,
    stopSnapshotLoop,
    studentEmail,
  ]);

  return {
    cameraStream: activeCameraStream,
    snapshotStreamingActive,
  };
}
