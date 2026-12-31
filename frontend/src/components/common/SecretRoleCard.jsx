import React, { useState } from "react";
import { motion } from "framer-motion";
import { Eye, EyeOff, ShieldCheck, Skull, Sparkles } from "lucide-react";
import { soundEngine } from "../../utils/sound";

export function SecretRoleCard({
  role,
  secretWord,
  teammateNames = [],
  playerName,
  defaultRevealed = false,
  onAcknowledge,
  ackLabel = "Got it — Let's Play",
  acknowledged = false,
}) {
  const [revealed, setRevealed] = useState(defaultRevealed);
  const isImposter = role === "imposter";
  const isUndercover = role === "undercover";

  const handleFlip = () => {
    soundEngine.play("reveal");
    setRevealed((prev) => !prev);
  };

  return (
    <div className="w-full max-w-md mx-auto">
      <div
        onClick={handleFlip}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            handleFlip();
          }
        }}
        className="perspective-1000 cursor-pointer select-none"
      >
        <motion.div
          animate={{ rotateY: revealed ? 180 : 0 }}
          transition={{ duration: 0.55, type: "spring", stiffness: 200, damping: 22 }}
          className="relative w-full h-80 preserve-3d"
        >
          <div className="absolute inset-0 backface-hidden rounded-3xl bg-gradient-to-br from-[#1C192A] via-[#14121F] to-[#1C192A] border border-[#A78BFA]/25 p-7 flex flex-col items-center justify-between shadow-2xl shadow-purple-950/30">
            <div className="w-full flex items-center justify-between text-xs uppercase tracking-[0.2em] text-[#9993AA]">
              <span>Classified Dossier</span>
              <Eye className="w-4 h-4 text-[#A78BFA]" />
            </div>

            <div className="text-center space-y-3">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-[#7C3AED]/20 border border-[#A78BFA]/30 flex items-center justify-center">
                <Sparkles className="w-8 h-8 text-[#A78BFA]" />
              </div>
              {playerName && (
                <p className="text-sm text-[#A78BFA] font-medium">For {playerName}&apos;s eyes only</p>
              )}
              <h3 className="font-display text-2xl font-bold text-[#F8F7FF]">
                Tap to Reveal Identity
              </h3>
              <p className="text-sm text-[#9993AA] max-w-xs mx-auto">
                Make sure nobody else is peeking at your screen before flipping.
              </p>
            </div>

            <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#14121F] border border-[#A78BFA]/25 text-xs font-medium text-[#A78BFA]">
              Click card to flip
            </span>
          </div>

          <div
            className={`absolute inset-0 backface-hidden rotate-y-180 rounded-3xl p-7 flex flex-col items-center justify-between border shadow-2xl ${
              isImposter
                ? "bg-gradient-to-br from-[#2B1220] via-[#14121F] to-[#1F1222] border-[#FB7185]/45 shadow-rose-950/40"
                : isUndercover
                ? "bg-gradient-to-br from-[#241A33] via-[#14121F] to-[#1C192A] border-amber-400/40 shadow-amber-950/20"
                : "bg-gradient-to-br from-[#132622] via-[#14121F] to-[#181B2C] border-[#4ADE80]/40 shadow-emerald-950/30"
            }`}
          >
            <div className="w-full flex items-center justify-between text-xs uppercase tracking-[0.2em]">
              <span
                className={
                  isImposter
                    ? "text-[#FB7185]"
                    : isUndercover
                    ? "text-amber-300"
                    : "text-[#4ADE80]"
                }
              >
                {isImposter ? "Infiltrator" : isUndercover ? "Secret Agent" : "Verified"}
              </span>
              <EyeOff className="w-4 h-4 text-[#9993AA]" />
            </div>

            <div className="text-center space-y-3">
              <div
                className={`w-14 h-14 mx-auto rounded-2xl flex items-center justify-center border ${
                  isImposter
                    ? "bg-[#FB7185]/15 border-[#FB7185]/40 text-[#FB7185]"
                    : "bg-[#4ADE80]/15 border-[#4ADE80]/40 text-[#4ADE80]"
                }`}
              >
                {isImposter ? <Skull className="w-7 h-7" /> : <ShieldCheck className="w-7 h-7" />}
              </div>

              {isImposter ? (
                <>
                  <h3 className="font-display text-2xl font-bold text-[#FB7185]">
                    You are THE IMPOSTER.
                  </h3>
                  <p className="text-sm text-[#F8F7FF]/85 max-w-xs mx-auto leading-relaxed">
                    You don&apos;t know the secret word. Blend in and survive.
                  </p>
                  {teammateNames.length > 0 && (
                    <p className="text-xs text-[#FB7185]/90 bg-[#FB7185]/10 px-3 py-1 rounded-full inline-block">
                      Fellow imposter: {teammateNames.join(", ")}
                    </p>
                  )}
                </>
              ) : (
                <>
                  <h3 className="font-display text-xl font-bold text-[#F8F7FF]">
                    You are INNOCENT.
                  </h3>
                  <div className="px-5 py-3 rounded-2xl bg-[#0B0A12]/70 border border-[#A78BFA]/30">
                    <p className="text-[11px] uppercase tracking-[0.2em] text-[#9993AA] mb-1">
                      Your Secret Word
                    </p>
                    <p className="font-display text-2xl sm:text-3xl font-bold tracking-wide text-[#A78BFA]">
                      {secretWord}
                    </p>
                  </div>
                  <p className="text-xs text-[#9993AA]">
                    Give subtle clues. Catch whoever doesn&apos;t know the word.
                  </p>
                </>
              )}
            </div>

            <span className="text-[11px] text-[#9993AA]">Tap card to hide again</span>
          </div>
        </motion.div>
      </div>

      {onAcknowledge && (
        <div className="mt-5 flex justify-center">
          <button
            type="button"
            disabled={acknowledged}
            onClick={() => {
              soundEngine.play("click");
              onAcknowledge();
            }}
            className="w-full sm:w-auto px-8 py-3.5 rounded-2xl font-display font-semibold text-sm tracking-wide bg-gradient-to-r from-[#7C3AED] to-[#A78BFA] text-white shadow-lg shadow-purple-900/40 hover:brightness-110 active:scale-[0.98] transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            {acknowledged ? "Waiting for other players..." : ackLabel}
          </button>
        </div>
      )}
    </div>
  );
}
