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
  const connectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const registeredAdminRef = useRef(false);
  const pendingUpdatesRef = useRef<Record<string, ProctorSnapshotItem>>({});
  const pendingRemovesRef = useRef<Set<string>>(new Set());
  const flushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  scopeRef.current = normalizedScope;

  const clearPendingBatch = useCallback(() => {
    pendingUpdatesRef.current = {};
    pendingRemovesRef.current.clear();
    if (flushTimerRef.current) {
      clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }
  }, []);

  const scheduleFlush = useCallback(() => {
    if (flushTimerRef.current) return;
    // Batch rapid per-student snapshot frames (e.g. 40+ candidates) into ~1 state update/sec
    // so AdminDashboard & grid tiles stay completely smooth without flickering.
    flushTimerRef.current = setTimeout(() => {
      flushTimerRef.current = null;
      const updates = pendingUpdatesRef.current;
      const removes = Array.from(pendingRemovesRef.current);
      const updateKeys = Object.keys(updates);
      if (updateKeys.length === 0 && removes.length === 0) return;

      pendingUpdatesRef.current = {};
      pendingRemovesRef.current.clear();

      setSnapshotsMap((prev) => {
        const next = { ...prev };
        for (const rk of removes) {
          delete next[rk];
        }
        for (const uk of updateKeys) {
          const item = updates[uk];
          const prevItem = next[uk];
          next[uk] = {
            ...item,
            screenThumb: item.screenThumb ?? prevItem?.screenThumb ?? null,
            cameraThumb: item.cameraThumb ?? prevItem?.cameraThumb ?? null,
            alerts: Array.isArray(item.alerts) ? item.alerts : prevItem?.alerts || [],
          };
        }
        return next;
      });
    }, 1200);
  }, []);

  const cleanupPeer = useCallback(() => {
    if (connectTimeoutRef.current) {
      clearTimeout(connectTimeoutRef.current);
      connectTimeoutRef.current = null;
    }
    pendingIceRef.current = [];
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
        // Never hang indefinitely on "Connecting Live Stream..." if NAT/firewall blocks direct P2P
        connectTimeoutRef.current = setTimeout(() => {
          if (pcRef.current?.connectionState === "connected") return;
          setLiveStatus((prev) => {
            if (prev === "connected") return prev;
            setLiveError(
              "Direct P2P stream timed out (candidate network/firewall may block direct WebRTC). Showing live snapshots."
            );
            return "failed";
          });
        }, 10000);
      } else {
        setLiveStatus("unavailable");
        setLiveError("Live signaling channel is reconnecting. Showing latest grid snapshots.");
      }
    },
    [cleanupPeer]
  );

  const retryLiveFeed = useCallback(() => {
    if (liveTargetRef.current) {
      openLiveFeed(liveTargetRef.current);
    }
  }, [openLiveFeed]);

  // Switch watched examCode scope without dropping WebSocket
  useEffect(() => {
    clearPendingBatch();
    setSnapshotsMap({});
    if (wsRef.current?.readyState === WebSocket.OPEN && registeredAdminRef.current) {
      if (normalizedScope) {
        wsRef.current.send(JSON.stringify({ type: "watch_grid", examCode: normalizedScope }));
      } else {
        wsRef.current.send(JSON.stringify({ type: "unwatch_grid" }));
      }
    }
  }, [normalizedScope, clearPendingBatch]);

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
        if (disposed || wsRef.current !== ws) {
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
        if (disposed || wsRef.current !== ws) return;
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
          clearPendingBatch();
          setSnapshotsMap((prev) => {
            const next: Record<string, ProctorSnapshotItem> = {};
            for (const item of msg.snapshots) {
              if (item?.streamKey) {
                const prevItem = prev[item.streamKey];
                next[item.streamKey] = {
                  ...item,
                  screenThumb: item.screenThumb ?? prevItem?.screenThumb ?? null,
                  cameraThumb: item.cameraThumb ?? prevItem?.cameraThumb ?? null,
                  alerts: Array.isArray(item.alerts) ? item.alerts : prevItem?.alerts || [],
                };
              }
            }
            return next;
          });
          return;
        }

        if (msg.type === "grid_snapshot_update" && msg.streamKey) {
          pendingRemovesRef.current.delete(msg.streamKey);
          const prevQueued = pendingUpdatesRef.current[msg.streamKey];
          pendingUpdatesRef.current[msg.streamKey] = {
            streamKey: msg.streamKey,
            examType: msg.examType || prevQueued?.examType || "cbt",
            examCode: msg.examCode || prevQueued?.examCode || "",
            studentEmail: msg.studentEmail || prevQueued?.studentEmail || "",
            studentName: msg.studentName || prevQueued?.studentName || msg.studentEmail || "",
            hasCamera: Boolean(msg.hasCamera),
            hasScreen: Boolean(msg.hasScreen),
            screenThumb: msg.screenThumb ?? prevQueued?.screenThumb ?? null,
            cameraThumb: msg.cameraThumb ?? prevQueued?.cameraThumb ?? null,
            alerts: Array.isArray(msg.alerts) ? msg.alerts : prevQueued?.alerts || [],
            updatedAt: msg.updatedAt || Date.now(),
            online: msg.online !== false,
          };
          scheduleFlush();
          return;
        }

        if (msg.type === "grid_snapshot_remove" && msg.streamKey) {
          delete pendingUpdatesRef.current[msg.streamKey];
          pendingRemovesRef.current.add(msg.streamKey);
          scheduleFlush();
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
            if (connectTimeoutRef.current) {
              clearTimeout(connectTimeoutRef.current);
              connectTimeoutRef.current = null;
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

          const markConnected = () => {
            if (connectTimeoutRef.current) {
              clearTimeout(connectTimeoutRef.current);
              connectTimeoutRef.current = null;
            }
            setLiveStatus("connected");
            setLiveError(null);
          };

          pc.oniceconnectionstatechange = () => {
            if (pc.iceConnectionState === "connected" || pc.iceConnectionState === "completed") {
              markConnected();
            } else if (pc.iceConnectionState === "failed") {
              setLiveStatus("failed");
              setLiveError("Direct P2P WebRTC connection blocked by NAT/firewall — showing live snapshots.");
            }
          };

          pc.onconnectionstatechange = () => {
            if (pc.connectionState === "connected") {
              markConnected();
            } else if (pc.connectionState === "failed" || pc.connectionState === "disconnected") {
              setLiveStatus("failed");
              setLiveError("Direct P2P WebRTC connection interrupted — showing live snapshots.");
            }
          };

          await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
          // Flush any ICE candidates that arrived before remoteDescription was applied
          while (pendingIceRef.current.length > 0) {
            const queued = pendingIceRef.current.shift();
            if (queued) {
              await pc.addIceCandidate(new RTCIceCandidate(queued)).catch(() => {});
            }
          }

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

        if (msg.type === "rtc_ice" && msg.candidate && liveTargetRef.current) {
          const expectedKey = `${liveTargetRef.current.examCode}:${liveTargetRef.current.studentEmail}`;
          if (msg.streamKey === expectedKey) {
            if (pcRef.current && pcRef.current.remoteDescription) {
              await pcRef.current.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
            } else {
              pendingIceRef.current.push(msg.candidate);
            }
          }
        }
      };

      ws.onerror = () => {
        if (wsRef.current !== ws) return;
        try {
          ws.close();
        } catch {}
      };

      ws.onclose = () => {
        if (wsRef.current !== ws) return;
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
      clearPendingBatch();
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
  }, [cleanupPeer, clearPendingBatch, closeLiveFeed, enabled, scheduleFlush]);

  // Stable alphabetical order so tiles NEVER jump or teleport as frames arrive!
  const snapshotsList = useMemo(
    () =>
      Object.values(snapshotsMap).sort((a, b) => {
        const nameA = (a.studentName || a.studentEmail || "").toLowerCase();
        const nameB = (b.studentName || b.studentEmail || "").toLowerCase();
        if (nameA !== nameB) return nameA.localeCompare(nameB);
        return (a.streamKey || "").localeCompare(b.streamKey || "");
      }),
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
    retryLiveFeed,
  };
}
