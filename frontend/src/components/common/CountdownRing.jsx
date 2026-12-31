import React, { useEffect, useRef, useState } from "react";
import { soundEngine } from "../../utils/sound";

export function CountdownRing({ endsAt, serverTime, totalSeconds, label }) {
  const [remaining, setRemaining] = useState(totalSeconds);
  const lastTickRef = useRef(null);
  const offsetRef = useRef(0);

  useEffect(() => {
    if (serverTime) {
      const serverMs = new Date(serverTime).getTime();
      if (!Number.isNaN(serverMs)) {
        offsetRef.current = serverMs - Date.now();
      }
    }
  }, [serverTime]);

  useEffect(() => {
    if (!endsAt) {
      setRemaining(0);
      return;
    }
    const endMs = new Date(endsAt).getTime();

    const update = () => {
      const nowSynced = Date.now() + offsetRef.current;
      const secs = Math.max(0, Math.ceil((endMs - nowSynced) / 1000));
      setRemaining(secs);
      if (secs > 0 && secs <= 5 && lastTickRef.current !== secs) {
        lastTickRef.current = secs;
        soundEngine.play("tick");
      }
    };

    update();
    const id = window.setInterval(update, 250);
    return () => clearInterval(id);
  }, [endsAt]);

  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const ratio = totalSeconds > 0 ? Math.min(1, Math.max(0, remaining / totalSeconds)) : 0;
  const dashOffset = circumference * (1 - ratio);
  const isUrgent = remaining > 0 && remaining <= 10;

  return (
    <div className="flex items-center gap-3">
      <div className="relative w-16 h-16 flex items-center justify-center">
        <svg className="w-16 h-16 -rotate-90" viewBox="0 0 64 64">
          <circle
            cx="32"
            cy="32"
            r={radius}
            fill="none"
            stroke="rgba(167, 139, 250, 0.14)"
            strokeWidth="4.5"
          />
          <circle
            cx="32"
            cy="32"
            r={radius}
            fill="none"
            stroke={isUrgent ? "#FB7185" : "#A78BFA"}
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="transition-all duration-300"
          />
        </svg>
        <span
          className={`absolute font-display text-lg font-bold tabular-nums ${
            isUrgent ? "text-[#FB7185] animate-pulse" : "text-[#F8F7FF]"
          }`}
        >
          {remaining}s
        </span>
      </div>
      {label && (
        <div className="hidden sm:block">
          <p className="text-[11px] uppercase tracking-widest text-[#9993AA]">Time Left</p>
          <p className="text-sm font-medium text-[#F8F7FF]">{label}</p>
        </div>
      )}
    </div>
  );
}
