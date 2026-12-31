import React from "react";
import { Bot, Crown, Skull } from "lucide-react";
import { getAvatarMeta } from "../../utils/avatars";

const SIZE_CLASSES = {
  sm: "w-9 h-9 text-base",
  md: "w-11 h-11 text-xl",
  lg: "w-16 h-16 text-3xl",
};

export function PlayerAvatar({
  avatarId,
  size = "md",
  isHost = false,
  isAi = false,
  eliminated = false,
  connectionStatus = "connected",
}) {
  const meta = getAvatarMeta(avatarId);

  return (
    <div className="relative inline-flex shrink-0">
      <div
        className={`${SIZE_CLASSES[size]} rounded-2xl bg-gradient-to-br ${meta.gradient} ring-1 ${meta.ring} flex items-center justify-center shadow-lg transition-all ${
          eliminated ? "opacity-40 grayscale" : ""
        }`}
      >
        <span aria-hidden="true">{meta.emoji}</span>
      </div>

      {isHost && !eliminated && (
        <span
          title="Host"
          className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#7C3AED] text-white flex items-center justify-center ring-2 ring-[#0B0A12] shadow"
        >
          <Crown className="w-3 h-3" />
        </span>
      )}

      {isAi && !isHost && !eliminated && (
        <span
          title="AI Player"
          className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#1C192A] border border-[#A78BFA]/40 text-[#A78BFA] flex items-center justify-center ring-2 ring-[#0B0A12]"
        >
          <Bot className="w-3 h-3" />
        </span>
      )}

      {eliminated && (
        <span
          title="Eliminated"
          className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-[#FB7185] text-[#0B0A12] flex items-center justify-center ring-2 ring-[#0B0A12]"
        >
          <Skull className="w-3 h-3" />
        </span>
      )}

      {!eliminated && !isAi && (
        <span
          title={connectionStatus === "connected" ? "Online" : "Reconnecting..."}
          className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full ring-2 ring-[#0B0A12] ${
            connectionStatus === "connected" ? "bg-[#4ADE80]" : "bg-amber-400 animate-pulse"
          }`}
        />
      )}
    </div>
  );
}
