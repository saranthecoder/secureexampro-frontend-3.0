import { useEffect, useState } from "react";

interface LoaderProps {
  message?: string;
  countdown?: number;
  countdownTotal?: number;
}

const messages = [
  "Setting up secure environment...",
  "Verifying credentials...",
  "Loading exam data...",
  "Applying security protocols...",
  "Please wait..."
];

const Loader = ({ message, countdown, countdownTotal }: LoaderProps) => {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (message || countdown !== undefined) return;
    const interval = setInterval(() => {
      setIndex((prev) => (prev + 1) % messages.length);
    }, 1400);

    return () => clearInterval(interval);
  }, [message, countdown]);

  // Extract seconds from message pattern like "(Xs remaining)" for auto-countdown display
  const extractedCountdown = (() => {
    if (countdown !== undefined) return countdown;
    if (!message) return null;
    const match = message.match(/\((\d+)s? remaining\)/);
    return match ? parseInt(match[1], 10) : null;
  })();

  const hasCountdown = extractedCountdown !== null && extractedCountdown >= 0;

  // SVG circle properties for countdown ring
  const circleRadius = 70;
  const circleCircumference = 2 * Math.PI * circleRadius;
  const total = countdownTotal || 30;
  const progressOffset = hasCountdown
    ? circleCircumference * (1 - extractedCountdown / total)
    : 0;

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-white/90 backdrop-blur-xs">
      <div className="flex flex-col items-center text-center">

        {hasCountdown ? (
          <>
            {/* Countdown Timer Display */}
            <div className="relative flex items-center justify-center">
              <svg className="h-44 w-44 -rotate-90" viewBox="0 0 160 160">
                <circle
                  cx="80" cy="80" r={circleRadius}
                  fill="none"
                  stroke="#e2e8f0"
                  strokeWidth="8"
                />
                <circle
                  cx="80" cy="80" r={circleRadius}
                  fill="none"
                  stroke="#3b82f6"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={circleCircumference}
                  strokeDashoffset={progressOffset}
                  className="transition-all duration-1000 ease-linear"
                />
              </svg>

              <div className="absolute flex flex-col items-center justify-center">
                <span className="text-4xl font-black text-slate-800 font-mono tabular-nums">
                  {extractedCountdown}
                </span>
                <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-widest mt-0.5">
                  seconds
                </span>
              </div>
            </div>

            <div className="mt-5 flex flex-col items-center max-w-xs">
              <p className="text-blue-600 font-bold text-sm">
                {message || "Queued to prevent server overload..."}
              </p>
              <p className="text-slate-500 text-xs mt-1.5 leading-relaxed">
                To ensure a smooth experience for all students, requests are processed in secure batches.
              </p>
            </div>
          </>
        ) : (
          <div className="flex flex-col items-center bg-white border border-slate-200 rounded-2xl px-8 py-6 shadow-lg">
            <div className="relative h-12 w-12 flex items-center justify-center">
              <div className="absolute inset-0 rounded-full border-4 border-emerald-100 border-t-emerald-600 animate-spin" />
              <span className="text-[10px] font-black text-emerald-700 tracking-tight">SEP</span>
            </div>
            <p className="mt-4 text-slate-700 font-bold text-xs tracking-wide">
              {message || messages[index]}
            </p>
          </div>
        )}

      </div>
    </div>
  );
};

export default Loader;
