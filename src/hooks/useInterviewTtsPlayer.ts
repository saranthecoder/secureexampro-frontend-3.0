import { useCallback, useEffect, useRef, useState } from "react";

export type TtsPlaybackStatus = "idle" | "loading" | "playing" | "paused" | "completed" | "error";

interface UseInterviewTtsPlayerOptions {
  onPlaybackComplete?: () => void;
}

export function useInterviewTtsPlayer({ onPlaybackComplete }: UseInterviewTtsPlayerOptions = {}) {
  const [status, setStatus] = useState<TtsPlaybackStatus>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [providerMeta, setProviderMeta] = useState<{ provider: string; voice: string } | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const streamNonceRef = useRef<number>(0);
  const lastTextRef = useRef<string>("");
  const lastFetcherRef = useRef<((signal: AbortSignal) => Promise<{ blob: Blob; provider: string; voice: string }>) | null>(
    null
  );
  const onCompleteRef = useRef(onPlaybackComplete);
  onCompleteRef.current = onPlaybackComplete;

  // Hard mutex cleanup: guarantees ZERO overlapping audio streams ever
  const cleanupActiveStreams = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current.src = "";
      audioRef.current = null;
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  useEffect(() => {
    return () => {
      cleanupActiveStreams();
    };
  }, [cleanupActiveStreams]);

  const speakBrowserFallback = useCallback(
    (text: string) => {
      cleanupActiveStreams();
      const myNonce = ++streamNonceRef.current;
      lastTextRef.current = text;
      setErrorMessage(null);

      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        setStatus("error");
        setErrorMessage("Audio playback unavailable in this browser.");
        return;
      }

      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = "en-US";
      utter.rate = 0.96;

      if ("getVoices" in window.speechSynthesis) {
        const voices = window.speechSynthesis.getVoices();
        const preferred =
          voices.find((v) => v.lang === "en-IN" || v.name.includes("Rishi") || v.name.includes("Neerja")) ||
          voices.find((v) => v.lang.startsWith("en-")) ||
          null;
        if (preferred) {
          utter.voice = preferred;
          utter.lang = preferred.lang;
        }
      }

      utter.onstart = () => {
        if (streamNonceRef.current !== myNonce) return;
        setProviderMeta({ provider: "browser_speech", voice: "en-IN" });
        setStatus("playing");
      };
      utter.onend = () => {
        if (streamNonceRef.current !== myNonce) return;
        setStatus("completed");
        onCompleteRef.current?.();
      };
      utter.onerror = () => {
        if (streamNonceRef.current !== myNonce) return;
        setStatus("error");
        setErrorMessage("Speech playback could not start. You can read the question below and continue.");
      };

      setStatus("loading");
      window.speechSynthesis.speak(utter);
    },
    [cleanupActiveStreams]
  );

  const playStream = useCallback(
    async (
      fetcher: (signal: AbortSignal) => Promise<{ blob: Blob; provider: string; voice: string }>,
      textForFallback: string
    ) => {
      cleanupActiveStreams();
      const myNonce = ++streamNonceRef.current;
      lastFetcherRef.current = fetcher;
      lastTextRef.current = textForFallback;
      setErrorMessage(null);
      setStatus("loading");

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const { blob, provider, voice } = await fetcher(controller.signal);
        if (streamNonceRef.current !== myNonce) return;

        setProviderMeta({ provider, voice });
        const url = URL.createObjectURL(blob);
        objectUrlRef.current = url;

        const audio = new Audio(url);
        audioRef.current = audio;

        audio.onended = () => {
          if (streamNonceRef.current !== myNonce) return;
          setStatus("completed");
          onCompleteRef.current?.();
        };

        audio.onerror = () => {
          if (streamNonceRef.current !== myNonce) return;
          setStatus("error");
          setErrorMessage("Audio stream failed to decode. You can retry audio or continue with text.");
        };

        await audio.play();
        if (streamNonceRef.current !== myNonce) {
          audio.pause();
          return;
        }
        setStatus("playing");
      } catch (err: any) {
        if (controller.signal.aborted || streamNonceRef.current !== myNonce) return;

        // If browser blocked autoplay (NotAllowedError), surface explicit play button cleanly
        if (err?.name === "NotAllowedError") {
          setStatus("paused");
          setErrorMessage("Browser paused autoplay. Click Play / Resume to hear Saru.");
          return;
        }

        // Automatically fall back to browser Web Speech synthesis if backend TTS is unavailable (e.g., Linux host)
        if (typeof window !== "undefined" && "speechSynthesis" in window && textForFallback) {
          speakBrowserFallback(textForFallback);
          return;
        }

        setStatus("error");
        setErrorMessage(err?.response?.data?.message || err?.message || "Voice generation failed.");
      }
    },
    [cleanupActiveStreams, speakBrowserFallback]
  );

  const pause = useCallback(() => {
    if (audioRef.current && status === "playing") {
      audioRef.current.pause();
      setStatus("paused");
      return;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window && status === "playing") {
      window.speechSynthesis.pause();
      setStatus("paused");
    }
  }, [status]);

  const resume = useCallback(async () => {
    if (audioRef.current && status === "paused") {
      try {
        await audioRef.current.play();
        setErrorMessage(null);
        setStatus("playing");
      } catch (err: any) {
        setStatus("error");
        setErrorMessage(err?.message || "Could not resume audio.");
      }
      return;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window && window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
      setStatus("playing");
      return;
    }
    if (lastFetcherRef.current && lastTextRef.current) {
      await playStream(lastFetcherRef.current, lastTextRef.current);
    }
  }, [status, playStream]);

  const replay = useCallback(async () => {
    if (audioRef.current && status !== "error") {
      try {
        audioRef.current.currentTime = 0;
        await audioRef.current.play();
        setErrorMessage(null);
        setStatus("playing");
        return;
      } catch {
        // Fall through to re-fetch cleanly
      }
    }
    if (lastFetcherRef.current && lastTextRef.current) {
      await playStream(lastFetcherRef.current, lastTextRef.current);
    }
  }, [status, playStream]);

  const stop = useCallback(() => {
    streamNonceRef.current += 1;
    cleanupActiveStreams();
    setStatus("idle");
  }, [cleanupActiveStreams]);

  return {
    status,
    errorMessage,
    providerMeta,
    isSpeaking: status === "playing" || status === "loading",
    playStream,
    speakBrowserFallback,
    pause,
    resume,
    replay,
    stop,
  };
}
