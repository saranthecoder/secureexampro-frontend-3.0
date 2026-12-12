import { useCallback, useEffect, useRef, useState } from "react";
import { interviewApi } from "@/services/interviewApi";

export type VoiceRecorderPhase =
  | "idle"
  | "requesting_permission"
  | "listening_silence"
  | "student_speaking"
  | "processing_stt"
  | "review_ready"
  | "error";

export type MicrophonePermissionState = "unknown" | "granted" | "denied" | "unavailable";

const SPEECH_LANG_MAP: Record<string, string> = {
  // Default English variants to en-US for Web Speech API accuracy on technical English words;
  // candidate can still switch between en-US, en-IN, and en-GB directly in the UI.
  english: "en-US",
  "english (india)": "en-US",
  "english (us)": "en-US",
  "english (uk)": "en-GB",
  hindi: "hi-IN",
  tamil: "ta-IN",
  telugu: "te-IN",
};

export function mapLanguageToSpeechLocale(languageLabel?: string): string {
  const key = String(languageLabel || "English").trim().toLowerCase();
  return SPEECH_LANG_MAP[key] || "en-US";
}

export function normalizeEnglishTechnicalTranscript(rawText: string): string {
  let text = String(rawText || "").replace(/\s+/g, " ").trim();
  if (!text) return "";

  const rules: Array<[RegExp, string]> = [
    [/\b(?:j[\s.-]*d[\s.-]*k)\b/gi, "JDK"],
    [/\b(?:j[\s.-]*r[\s.-]*e)\b/gi, "JRE"],
    [/\b(?:j[\s.-]*v[\s.-]*m)\b/gi, "JVM"],
    [/\b(?:j[\s.-]*d[\s.-]*b[\s.-]*c)\b/gi, "JDBC"],
    [/\b(?:o[\s.-]+o[\s.-]+p)\b/gi, "OOP"],
    [/\b(?:o[\s.-]+o[\s.-]+p[\s.-]*s)\b/gi, "OOPs"],
    [/\b(?:a[\s.-]+p[\s.-]+i)\b/gi, "API"],
    [/\b(?:a[\s.-]+p[\s.-]+i[\s.-]*s)\b/gi, "APIs"],
    [/\b(?:s[\s.-]+q[\s.-]+l)\b/gi, "SQL"],
    [/\bmy[\s-]+sequel\b/gi, "MySQL"],
    [/\b(?:h[\s.-]+t[\s.-]+m[\s.-]+l)\b/gi, "HTML"],
    [/\b(?:c[\s.-]+s[\s.-]+s)\b/gi, "CSS"],
    [/\b(?:d[\s.-]+s[\s.-]+a)\b/gi, "DSA"],
    [/\bbyte[\s-]+code\b/gi, "bytecode"],
    [/\bjava[\s-]+script\b/gi, "JavaScript"],
    [/\btype[\s-]+script\b/gi, "TypeScript"],
    [/\bspring[\s-]+boot\b/gi, "Spring Boot"],
    [/\breact[\s-]+j[\s.-]*s\b/gi, "ReactJS"],
  ];

  for (const [pattern, replacement] of rules) {
    text = text.replace(pattern, replacement);
  }
  return text.replace(/\s+/g, " ").trim();
}

interface UseInterviewVoiceRecorderOptions {
  sessionId?: string;
  languageLabel?: string;
  maxAnswerDurationSeconds?: number;
  silenceTimeoutSeconds?: number;
  lockedByInterviewer?: boolean;
  onSpeechStarted?: () => void;
  onTranscriptReady?: (payload: {
    transcript: string;
    durationSeconds: number;
    sttSource: "browser_stt" | "whisper" | "deepgram" | "manual_retry";
    audioStorageKey?: string;
    audioMimeType?: string;
    confidence?: number | null;
    noiseDetected?: boolean;
  }) => void;
}

export function useInterviewVoiceRecorder({
  sessionId,
  languageLabel = "English",
  maxAnswerDurationSeconds = 120,
  silenceTimeoutSeconds = 10,
  lockedByInterviewer = false,
  onSpeechStarted,
  onTranscriptReady,
}: UseInterviewVoiceRecorderOptions) {
  const [phase, setPhase] = useState<VoiceRecorderPhase>("idle");
  const [permissionState, setPermissionState] = useState<MicrophonePermissionState>("unknown");
  const [selectedLocale, setSelectedLocale] = useState<string>(() => mapLanguageToSpeechLocale(languageLabel));
  const [volumeLevel, setVolumeLevel] = useState<number>(0);
  const [recordingSeconds, setRecordingSeconds] = useState<number>(0);
  const [silenceSeconds, setSilenceSeconds] = useState<number>(0);
  const [silenceTimeoutReached, setSilenceTimeoutReached] = useState<boolean>(false);
  const [hasSpoken, setHasSpoken] = useState<boolean>(false);
  const [noiseDetected, setNoiseDetected] = useState<boolean>(false);

  const [liveFinalTranscript, setLiveFinalTranscript] = useState<string>("");
  const [liveInterimTranscript, setLiveInterimTranscript] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [hasRetriableBlob, setHasRetriableBlob] = useState<boolean>(false);

  const streamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const lastRecordedBlobRef = useRef<Blob | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const vadTimerRef = useRef<number | null>(null);
  const clockTimerRef = useRef<number | null>(null);
  const recognitionRef = useRef<any>(null);
  const restartTimerRef = useRef<number | null>(null);
  const stopFlushTimerRef = useRef<number | null>(null);

  // Transcript accumulators: accumulatedPrefix persists across Chrome auto-restarts
  const accumulatedPrefixRef = useRef<string>("");
  const currentRecFinalRef = useRef<string>("");
  const currentRecInterimRef = useRef<string>("");
  const wantRecognitionActiveRef = useRef<boolean>(false);

  const hasSpokenRef = useRef<boolean>(false);
  const noiseDetectedRef = useRef<boolean>(false);
  const recordingStartMsRef = useRef<number>(0);
  const lastVoiceActivityMsRef = useRef<number>(0);
  const silenceStartMsRef = useRef<number>(0);
  const stoppingModeRef = useRef<"transcribe" | "discard">("transcribe");
  const sessionIdRef = useRef(sessionId);
  sessionIdRef.current = sessionId;

  const onSpeechStartedRef = useRef(onSpeechStarted);
  onSpeechStartedRef.current = onSpeechStarted;
  const onTranscriptReadyRef = useRef(onTranscriptReady);
  onTranscriptReadyRef.current = onTranscriptReady;

  const speechLocale = selectedLocale;

  useEffect(() => {
    setSelectedLocale(mapLanguageToSpeechLocale(languageLabel));
  }, [languageLabel]);

  const computeCombinedTranscript = useCallback((locale: string) => {
    const raw = [
      accumulatedPrefixRef.current,
      currentRecFinalRef.current,
      currentRecInterimRef.current,
    ]
      .filter((part) => Boolean(part && part.trim()))
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();

    if (locale.toLowerCase().startsWith("en")) {
      return normalizeEnglishTechnicalTranscript(raw);
    }
    return raw;
  }, []);

  const syncDisplayedTranscript = useCallback(() => {
    const combinedFinal = [accumulatedPrefixRef.current, currentRecFinalRef.current]
      .filter((p) => Boolean(p && p.trim()))
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    setLiveFinalTranscript(combinedFinal);
    setLiveInterimTranscript(currentRecInterimRef.current.trim());
  }, []);

  const releaseMediaResources = useCallback(() => {
    wantRecognitionActiveRef.current = false;
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (stopFlushTimerRef.current !== null) {
      window.clearTimeout(stopFlushTimerRef.current);
      stopFlushTimerRef.current = null;
    }
    if (vadTimerRef.current !== null) {
      window.clearInterval(vadTimerRef.current);
      vadTimerRef.current = null;
    }
    if (clockTimerRef.current !== null) {
      window.clearInterval(clockTimerRef.current);
      clockTimerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {}
      recognitionRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {}
      });
      streamRef.current = null;
    }
    setVolumeLevel(0);
  }, []);

  useEffect(() => {
    return () => {
      stoppingModeRef.current = "discard";
      wantRecognitionActiveRef.current = false;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        try {
          mediaRecorderRef.current.stop();
        } catch {}
      }
      releaseMediaResources();
    };
  }, [releaseMediaResources]);

  const uploadAndTranscribeBlob = useCallback(
    async (blob: Blob, clientTranscriptText: string, durationSec: number) => {
      if (!sessionIdRef.current) return;
      lastRecordedBlobRef.current = blob;
      setHasRetriableBlob(true);
      setPhase("processing_stt");
      setErrorMessage(null);

      try {
        const res = await interviewApi.transcribeAudio(sessionIdRef.current, blob, {
          clientTranscript: clientTranscriptText,
          mimeType: blob.type || "audio/webm",
        });

        const rawFinal = String(res.transcript || clientTranscriptText || "").trim();
        const finalText = speechLocale.toLowerCase().startsWith("en")
          ? normalizeEnglishTechnicalTranscript(rawFinal)
          : rawFinal;

        if (!finalText) {
          setPhase("error");
          setErrorMessage(
            res.fallbackNote ||
              "No clear English speech detected. Please speak clearly near your microphone or type your response below."
          );
          return;
        }

        lastRecordedBlobRef.current = null;
        setHasRetriableBlob(false);
        setPhase("review_ready");
        onTranscriptReadyRef.current?.({
          transcript: finalText,
          durationSeconds: durationSec,
          sttSource: res.sttSource || "browser_stt",
          audioStorageKey: res.audioStorageKey,
          audioMimeType: res.audioMimeType,
          confidence: res.confidence,
          noiseDetected: noiseDetectedRef.current,
        });
      } catch (err: any) {
        setPhase("error");
        setErrorMessage(
          err?.response?.data?.message ||
            err?.message ||
            "Audio transcription failed due to a network issue. Click Retry Upload or edit manually."
        );
      }
    },
    [speechLocale]
  );

  const retryLastTranscription = useCallback(async () => {
    if (!lastRecordedBlobRef.current) return;
    const combined = computeCombinedTranscript(speechLocale);
    const durationSec = recordingSeconds || 5;
    await uploadAndTranscribeBlob(lastRecordedBlobRef.current, combined, durationSec);
  }, [uploadAndTranscribeBlob, recordingSeconds, computeCombinedTranscript, speechLocale]);

  const finalizeMediaRecorderStop = useCallback(() => {
    const mr = mediaRecorderRef.current;
    if (mr && mr.state !== "inactive") {
      try {
        mr.stop();
      } catch {
        releaseMediaResources();
      }
    } else {
      releaseMediaResources();
      if (stoppingModeRef.current === "discard") {
        setPhase("idle");
      }
    }
  }, [releaseMediaResources]);

  const stopRecording = useCallback(
    (discard = false) => {
      stoppingModeRef.current = discard ? "discard" : "transcribe";
      wantRecognitionActiveRef.current = false;

      if (restartTimerRef.current !== null) {
        window.clearTimeout(restartTimerRef.current);
        restartTimerRef.current = null;
      }

      if (discard) {
        if (stopFlushTimerRef.current !== null) {
          window.clearTimeout(stopFlushTimerRef.current);
          stopFlushTimerRef.current = null;
        }
        finalizeMediaRecorderStop();
        return;
      }

      // Allow Web Speech API ~320ms to flush its final buffered words before stopping MediaRecorder
      if (recognitionRef.current && mediaRecorderRef.current?.state === "recording") {
        setPhase("processing_stt");
        try {
          recognitionRef.current.stop();
        } catch {}
        if (stopFlushTimerRef.current !== null) {
          window.clearTimeout(stopFlushTimerRef.current);
        }
        stopFlushTimerRef.current = window.setTimeout(() => {
          stopFlushTimerRef.current = null;
          finalizeMediaRecorderStop();
        }, 320);
      } else {
        finalizeMediaRecorderStop();
      }
    },
    [finalizeMediaRecorderStop]
  );

  // Immediately abort any active microphone stream if AI interviewer begins speaking
  useEffect(() => {
    if (
      lockedByInterviewer &&
      (phase === "listening_silence" || phase === "student_speaking" || phase === "requesting_permission")
    ) {
      stopRecording(true);
    }
  }, [lockedByInterviewer, phase, stopRecording]);

  const spawnSpeechRecognitionInstance = useCallback(
    (locale: string) => {
      const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (!SpeechRec || !wantRecognitionActiveRef.current) return;

      try {
        const rec = new SpeechRec();
        rec.continuous = true;
        rec.interimResults = true;
        rec.maxAlternatives = 3;
        rec.lang = locale;

        rec.onresult = (event: any) => {
          let finalParts: string[] = [];
          let interimParts: string[] = [];

          for (let i = 0; i < event.results.length; i++) {
            const resultObj = event.results[i];
            const txt = String(resultObj?.[0]?.transcript || "").trim();
            if (!txt) continue;
            if (resultObj.isFinal) {
              finalParts.push(txt);
            } else {
              interimParts.push(txt);
            }
          }

          currentRecFinalRef.current = finalParts.join(" ").trim();
          currentRecInterimRef.current = interimParts.join(" ").trim();
          syncDisplayedTranscript();

          if (currentRecFinalRef.current || currentRecInterimRef.current) {
            if (!hasSpokenRef.current) {
              hasSpokenRef.current = true;
              setHasSpoken(true);
              setPhase("student_speaking");
              onSpeechStartedRef.current?.();
            }
            lastVoiceActivityMsRef.current = Date.now();
          }
        };

        rec.onerror = (ev: any) => {
          const code = ev?.error;
          if (code === "no-speech" || code === "aborted") {
            return;
          }
          if (code === "audio-capture" || code === "not-allowed") {
            setErrorMessage("Browser speech capture interrupted; audio recording is still active.");
          } else if (code === "network" || code === "service-not-allowed") {
            setErrorMessage("Browser speech recognition unavailable (network/policy). You can edit or type below.");
          }
        };

        rec.onend = () => {
          // Promote current session's final/interim words into the persistent prefix so pauses never lose text
          const chunkToCommit = (currentRecFinalRef.current || currentRecInterimRef.current || "").trim();
          if (chunkToCommit) {
            accumulatedPrefixRef.current = `${accumulatedPrefixRef.current} ${chunkToCommit}`
              .replace(/\s+/g, " ")
              .trim();
            currentRecFinalRef.current = "";
            currentRecInterimRef.current = "";
            syncDisplayedTranscript();
          }

          if (recognitionRef.current === rec) {
            recognitionRef.current = null;
          }

          // Chrome auto-ends continuous SpeechRecognition on pauses; restart seamlessly while recording continues
          if (wantRecognitionActiveRef.current) {
            restartTimerRef.current = window.setTimeout(() => {
              restartTimerRef.current = null;
              if (wantRecognitionActiveRef.current) {
                spawnSpeechRecognitionInstance(locale);
              }
            }, 120);
          }
        };

        rec.start();
        recognitionRef.current = rec;
      } catch {}
    },
    [syncDisplayedTranscript]
  );

  const startRecording = useCallback(async () => {
    if (lockedByInterviewer) {
      setErrorMessage("Microphone stays locked while Saru is speaking.");
      return false;
    }

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setPermissionState("unavailable");
      setPhase("error");
      setErrorMessage("Microphone recording API is unavailable in this browser. Use text response mode below.");
      return false;
    }

    setErrorMessage(null);
    setPhase("requesting_permission");
    setSilenceTimeoutReached(false);
    setSilenceSeconds(0);
    setRecordingSeconds(0);
    setHasSpoken(false);
    setNoiseDetected(false);
    setLiveFinalTranscript("");
    setLiveInterimTranscript("");
    accumulatedPrefixRef.current = "";
    currentRecFinalRef.current = "";
    currentRecInterimRef.current = "";
    hasSpokenRef.current = false;
    noiseDetectedRef.current = false;
    chunksRef.current = [];
    lastRecordedBlobRef.current = null;
    setHasRetriableBlob(false);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;
      setPermissionState("granted");

      // Web Audio AnalyserNode for Voice Activity Detection & noise check
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 1024;
        source.connect(analyser);

        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        let loudPreSpeechSamples = 0;

        vadTimerRef.current = window.setInterval(() => {
          analyser.getByteTimeDomainData(dataArray);
          let sumSq = 0;
          for (let i = 0; i < dataArray.length; i++) {
            const norm = (dataArray[i] - 128) / 128;
            sumSq += norm * norm;
          }
          const rms = Math.sqrt(sumSq / dataArray.length);
          const scaledLevel = Math.min(1, rms * 5.5);
          setVolumeLevel(scaledLevel);

          const now = Date.now();
          if (rms > 0.025) {
            lastVoiceActivityMsRef.current = now;
            if (!hasSpokenRef.current) {
              hasSpokenRef.current = true;
              setHasSpoken(true);
              setPhase("student_speaking");
              onSpeechStartedRef.current?.();
            } else {
              setPhase("student_speaking");
            }
            setSilenceSeconds(0);
            setSilenceTimeoutReached(false);
          } else {
            if (!hasSpokenRef.current && rms > 0.015) {
              loudPreSpeechSamples += 1;
              if (loudPreSpeechSamples > 12) {
                noiseDetectedRef.current = true;
                setNoiseDetected(true);
              }
            }
            if (hasSpokenRef.current) {
              const silentFor = Math.floor((now - (lastVoiceActivityMsRef.current || now)) / 1000);
              setSilenceSeconds(silentFor);
              if (silentFor >= silenceTimeoutSeconds) {
                setSilenceTimeoutReached(true);
                setPhase("listening_silence");
              }
            } else {
              const waitingSec = Math.floor((now - silenceStartMsRef.current) / 1000);
              setSilenceSeconds(waitingSec);
              if (waitingSec >= silenceTimeoutSeconds) {
                setSilenceTimeoutReached(true);
              }
            }
          }
        }, 120);
      }

      // Live browser SpeechRecognition captions with auto-restart on pauses
      wantRecognitionActiveRef.current = true;
      spawnSpeechRecognitionInstance(speechLocale);

      // Capture high-compatibility MediaRecorder blob
      const preferredTypes = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
      const supportedMime = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || "";
      const mr = supportedMime ? new MediaRecorder(stream, { mimeType: supportedMime }) : new MediaRecorder(stream);
      mediaRecorderRef.current = mr;

      mr.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      mr.onstop = async () => {
        const mode = stoppingModeRef.current;
        const durationSec = Math.max(1, Math.round((Date.now() - recordingStartMsRef.current) / 1000));
        const combinedTranscript = computeCombinedTranscript(speechLocale);
        const blob = new Blob(chunksRef.current, { type: mr.mimeType || "audio/webm" });

        releaseMediaResources();

        if (mode === "discard") {
          setPhase("idle");
          return;
        }

        if (blob.size === 0 && !combinedTranscript) {
          setPhase("error");
          setErrorMessage("No audio was captured. Please check your microphone and retry.");
          return;
        }

        await uploadAndTranscribeBlob(blob, combinedTranscript, durationSec);
      };

      recordingStartMsRef.current = Date.now();
      silenceStartMsRef.current = Date.now();
      lastVoiceActivityMsRef.current = Date.now();
      stoppingModeRef.current = "transcribe";
      mr.start(500);
      setPhase("listening_silence");

      clockTimerRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - recordingStartMsRef.current) / 1000);
        setRecordingSeconds(elapsed);
        if (elapsed >= maxAnswerDurationSeconds) {
          stopRecording(false);
        }
      }, 500);

      return true;
    } catch (err: any) {
      releaseMediaResources();
      if (err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError") {
        setPermissionState("denied");
        setErrorMessage(
          "Microphone permission denied. Allow microphone access in browser settings or use Text Fallback below."
        );
      } else if (err?.name === "NotFoundError" || err?.name === "DevicesNotFoundError") {
        setPermissionState("unavailable");
        setErrorMessage("No microphone hardware detected. Switch to Text Fallback below.");
      } else {
        setErrorMessage(err?.message || "Failed to initialize microphone recording.");
      }
      setPhase("error");
      return false;
    }
  }, [
    lockedByInterviewer,
    maxAnswerDurationSeconds,
    silenceTimeoutSeconds,
    speechLocale,
    releaseMediaResources,
    stopRecording,
    uploadAndTranscribeBlob,
    spawnSpeechRecognitionInstance,
    computeCombinedTranscript,
  ]);

  const resetForRetry = useCallback(async () => {
    stopRecording(true);
    setLiveFinalTranscript("");
    setLiveInterimTranscript("");
    accumulatedPrefixRef.current = "";
    currentRecFinalRef.current = "";
    currentRecInterimRef.current = "";
    lastRecordedBlobRef.current = null;
    setHasRetriableBlob(false);
    setErrorMessage(null);
    setPhase("idle");
  }, [stopRecording]);

  return {
    phase,
    permissionState,
    speechLocale,
    setSpeechLocale: setSelectedLocale,
    volumeLevel,
    recordingSeconds,
    silenceSeconds,
    silenceTimeoutReached,
    hasSpoken,
    noiseDetected,
    liveTranscript: `${liveFinalTranscript} ${liveInterimTranscript}`.trim(),
    errorMessage,
    hasRetriableBlob,
    isRecordingActive:
      phase === "listening_silence" || phase === "student_speaking" || phase === "requesting_permission",
    startRecording,
    stopRecording,
    retryLastTranscription,
    resetForRetry,
  };
}
