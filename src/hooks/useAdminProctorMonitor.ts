import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ensureAdminCodingSession, getCodingToken, isCodingTokenValid } from "@/services/codingApi";
import { getProctorWsUrl, getRtcIceServers } from "@/utils/proctorWsUrl";

export interface ProctorSnapshotItem {
  streamKey: string;
  examType: string;
  examCode: string;
  studentEmail: string;
  studentName: string;
  hasCamera: boolean;
  hasScreen: boolean;
  screenThumb: string | null;
  cameraThumb: string | null;
  alerts?: string[];
  updatedAt: number;
  online: boolean;
}

export interface LiveFeedTarget {
  examCode: string;
  studentEmail: string;
  studentName?: string;
}

export type LiveRtcStatus = "idle" | "connecting" | "connected" | "unavailable" | "failed";

export function useAdminProctorMonitor(examCode: string, enabled = true) {
  const normalizedScope = (examCode || "").trim().toUpperCase();

  const [snapshotsMap, setSnapshotsMap] = useState<Record<string, ProctorSnapshotItem>>({});
  const [wsConnected, setWsConnected] = useState(false);

  // On-demand WebRTC live viewer state
  const [liveTarget, setLiveTarget] = useState<LiveFeedTarget | null>(null);
  const [liveStatus, setLiveStatus] = useState<LiveRtcStatus>("idle");
  const [liveError, setLiveError] = useState<string | null>(null);
  const [liveScreenStream, setLiveScreenStream] = useState<MediaStream | null>(null);
  const [liveCameraStream, setLiveCameraStream] = useState<MediaStream | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const liveTargetRef = useRef<LiveFeedTarget | null>(null);
  const scopeRef = useRef(normalizedScope);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const registeredAdminRef = useRef(false);

  scopeRef.current = normalizedScope;

  const cleanupPeer = useCallback(() => {
    if (pcRef.current) {
      try {
        pcRef.current.close();
      } catch {}
      pcRef.current = null;
    }
    setLiveScreenStream(null);
    setLiveCameraStream(null);
  }, []);

  const closeLiveFeed = useCallback(() => {
    const target = liveTargetRef.current;
    if (target && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: "stop_live_feed",
          examCode: target.examCode,
          studentEmail: target.studentEmail,
        })
      );
    }
    liveTargetRef.current = null;
    setLiveTarget(null);
    setLiveStatus("idle");
    setLiveError(null);
    cleanupPeer();
  }, [cleanupPeer]);

  const openLiveFeed = useCallback(
    (target: LiveFeedTarget) => {
      const cleanTarget: LiveFeedTarget = {
        examCode: (target.examCode || "").trim().toUpperCase(),
        studentEmail: (target.studentEmail || "").trim().toLowerCase(),
        studentName: target.studentName || target.studentEmail,
      };
      if (!cleanTarget.examCode || !cleanTarget.studentEmail) return;

      if (liveTargetRef.current && wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: "stop_live_feed",
            examCode: liveTargetRef.current.examCode,
            studentEmail: liveTargetRef.current.studentEmail,
          })
        );
      }
      cleanupPeer();

      liveTargetRef.current = cleanTarget;
      setLiveTarget(cleanTarget);
      setLiveError(null);
      setLiveStatus("connecting");

      if (wsRef.current?.readyState === WebSocket.OPEN && registeredAdminRef.current) {
        wsRef.current.send(
          JSON.stringify({
            type: "start_live_feed",
            examCode: cleanTarget.examCode,
            studentEmail: cleanTarget.studentEmail,
          })
        );
      } else {
        setLiveStatus("unavailable");
        setLiveError("Live signaling channel is reconnecting. Showing latest grid snapshots.");
      }
    },
    [cleanupPeer]
  );

  // Switch watched examCode scope without dropping WebSocket
  useEffect(() => {
    setSnapshotsMap({});
    if (wsRef.current?.readyState === WebSocket.OPEN && registeredAdminRef.current) {
      if (normalizedScope) {
        wsRef.current.send(JSON.stringify({ type: "watch_grid", examCode: normalizedScope }));
      } else {
        wsRef.current.send(JSON.stringify({ type: "unwatch_grid" }));
      }
    }
  }, [normalizedScope]);

  // Connect & maintain Admin WebSocket
  useEffect(() => {
    if (!enabled) {
      closeLiveFeed();
      setSnapshotsMap({});
      setWsConnected(false);
      registeredAdminRef.current = false;
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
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

    const connect = async () => {
      if (disposed) return;

      let token = getCodingToken();
      if (!isCodingTokenValid(token)) {
        await ensureAdminCodingSession(true);
        token = getCodingToken();
      }
      if (!token || disposed) return;

      const ws = new WebSocket(getProctorWsUrl());
      wsRef.current = ws;

      ws.onopen = () => {
        if (disposed) {
          ws.close();
          return;
        }
        setWsConnected(true);
        ws.send(
          JSON.stringify({
            type: "register_admin",
            token,
            examCode: scopeRef.current,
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

        if (msg.type === "registered" && msg.role === "admin") {
          registeredAdminRef.current = true;
          if (scopeRef.current) {
            ws.send(JSON.stringify({ type: "watch_grid", examCode: scopeRef.current }));
          }
          return;
        }

        if (msg.type === "grid_snapshot_batch" && Array.isArray(msg.snapshots)) {
          const next: Record<string, ProctorSnapshotItem> = {};
          for (const item of msg.snapshots) {
            if (item?.streamKey) {
              next[item.streamKey] = item;
            }
          }
          setSnapshotsMap(next);
          return;
        }

        if (msg.type === "grid_snapshot_update" && msg.streamKey) {
          setSnapshotsMap((prev) => ({
            ...prev,
            [msg.streamKey]: {
              streamKey: msg.streamKey,
              examType: msg.examType || "cbt",
              examCode: msg.examCode || "",
              studentEmail: msg.studentEmail || "",
              studentName: msg.studentName || msg.studentEmail || "",
              hasCamera: Boolean(msg.hasCamera),
              hasScreen: Boolean(msg.hasScreen),
              screenThumb: msg.screenThumb ?? prev[msg.streamKey]?.screenThumb ?? null,
              cameraThumb: msg.cameraThumb ?? prev[msg.streamKey]?.cameraThumb ?? null,
              alerts: Array.isArray(msg.alerts) ? msg.alerts : prev[msg.streamKey]?.alerts || [],
              updatedAt: msg.updatedAt || Date.now(),
              online: msg.online !== false,
            },
          }));
          return;
        }

        if (msg.type === "grid_snapshot_remove" && msg.streamKey) {
          setSnapshotsMap((prev) => {
            const copy = { ...prev };
            delete copy[msg.streamKey];
            return copy;
          });
          return;
        }

        if (msg.type === "live_feed_unavailable") {
          if (liveTargetRef.current && `${liveTargetRef.current.examCode}:${liveTargetRef.current.studentEmail}` === msg.streamKey) {
            setLiveStatus("unavailable");
            setLiveError(msg.message || "Candidate stream is currently offline.");
          }
          return;
        }

        if (msg.type === "live_feed_ended") {
          if (liveTargetRef.current && `${liveTargetRef.current.examCode}:${liveTargetRef.current.studentEmail}` === msg.streamKey) {
            cleanupPeer();
            setLiveStatus("unavailable");
            setLiveError("Candidate ended session or disconnected.");
          }
          return;
        }

        if (msg.type === "rtc_offer" && msg.sdp && liveTargetRef.current) {
          const expectedKey = `${liveTargetRef.current.examCode}:${liveTargetRef.current.studentEmail}`;
          if (msg.streamKey !== expectedKey) return;

          cleanupPeer();
          const pc = new RTCPeerConnection({ iceServers: getRtcIceServers() });
          pcRef.current = pc;

          const screenTrackId: string | null = msg.trackMeta?.screenTrackId || null;
          const cameraTrackId: string | null = msg.trackMeta?.cameraTrackId || null;
          let fallbackIndex = 0;

          pc.ontrack = (ev) => {
            const track = ev.track;
            const stream = new MediaStream([track]);
            if (screenTrackId && track.id === screenTrackId) {
              setLiveScreenStream(stream);
            } else if (cameraTrackId && track.id === cameraTrackId) {
              setLiveCameraStream(stream);
            } else {
              if (fallbackIndex === 0) setLiveScreenStream(stream);
              else setLiveCameraStream(stream);
              fallbackIndex += 1;
            }
          };

          pc.onicecandidate = (ev) => {
            if (ev.candidate && wsRef.current?.readyState === WebSocket.OPEN && liveTargetRef.current) {
              wsRef.current.send(
                JSON.stringify({
                  type: "rtc_ice",
                  examCode: liveTargetRef.current.examCode,
                  studentEmail: liveTargetRef.current.studentEmail,
                  candidate: ev.candidate,
                })
              );
            }
          };

          pc.onconnectionstatechange = () => {
            if (pc.connectionState === "connected") {
              setLiveStatus("connected");
              setLiveError(null);
            } else if (pc.connectionState === "failed" || pc.connectionState === "disconnected") {
              setLiveStatus("failed");
              setLiveError("Direct P2P WebRTC connection interrupted — showing live snapshots.");
            }
          };

          await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);

          if (wsRef.current?.readyState === WebSocket.OPEN && liveTargetRef.current) {
            wsRef.current.send(
              JSON.stringify({
                type: "rtc_answer",
                examCode: liveTargetRef.current.examCode,
                studentEmail: liveTargetRef.current.studentEmail,
                sdp: pc.localDescription,
              })
            );
          }
          return;
        }

        if (msg.type === "rtc_ice" && msg.candidate && pcRef.current && liveTargetRef.current) {
          const expectedKey = `${liveTargetRef.current.examCode}:${liveTargetRef.current.studentEmail}`;
          if (msg.streamKey === expectedKey) {
            await pcRef.current.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
          }
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        registeredAdminRef.current = false;
        if (!disposed) {
          reconnectTimerRef.current = setTimeout(() => {
            void connect();
          }, 4000);
        }
      };
    };

    void connect();

    return () => {
      disposed = true;
      closeLiveFeed();
      setWsConnected(false);
      registeredAdminRef.current = false;
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {}
        wsRef.current = null;
      }
    };
  }, [cleanupPeer, closeLiveFeed, enabled]);

  const snapshotsList = useMemo(
    () =>
      Object.values(snapshotsMap).sort(
        (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)
      ),
    [snapshotsMap]
  );

  const getSnapshot = useCallback(
    (code: string, email: string): ProctorSnapshotItem | null => {
      const key = `${(code || "").trim().toUpperCase()}:${(email || "").trim().toLowerCase()}`;
      return snapshotsMap[key] || null;
    },
    [snapshotsMap]
  );

  return {
    wsConnected,
    snapshotsList,
    getSnapshot,
    liveTarget,
    liveStatus,
    liveError,
    liveScreenStream,
    liveCameraStream,
    openLiveFeed,
    closeLiveFeed,
  };
}
