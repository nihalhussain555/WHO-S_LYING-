import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Eye, MessageSquare, Search, Vote, X } from "lucide-react";

const STEPS = [
  {
    icon: Eye,
    title: "1. Receive Your Secret",
    desc: "Innocent players see the same secret word. The Imposter sees nothing — and must improvise.",
  },
  {
    icon: Search,
    title: "2. Drop Subtle Clues",
    desc: "Everyone submits a short clue. Too obvious and the Imposter learns the word; too vague and you look suspicious.",
  },
  {
    icon: MessageSquare,
    title: "3. Interrogate & Bluff",
    desc: "Debate the clues in real-time chat. Spot contradictions, defend your alibi, and read between the lines.",
  },
  {
    icon: Vote,
    title: "4. Vote & Final Guess",
    desc: "Vote out the liar. If caught, the Imposter gets one last shot to guess the secret word and steal victory!",
  },
];

export function HowToPlayModal({ open, onClose }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-3xl bg-[#14121F] border border-[#A78BFA]/20 p-6 sm:p-8 shadow-2xl"
          >
            <div className="flex items-center justify-between mb-6">
              <div>
                <p className="text-xs uppercase tracking-[0.2em] text-[#A78BFA] font-semibold">
                  Field Manual
                </p>
                <h2 className="font-display text-2xl font-bold text-[#F8F7FF]">
                  How to Play WHO&apos;S LYING?
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-9 h-9 rounded-xl bg-[#1C192A] border border-white/10 flex items-center justify-center text-[#9993AA] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {STEPS.map((s) => {
                const Icon = s.icon;
                return (
                  <div
                    key={s.title}
                    className="rounded-2xl bg-[#1C192A]/80 border border-white/5 p-4 space-y-2"
                  >
                    <div className="w-9 h-9 rounded-xl bg-[#7C3AED]/20 border border-[#A78BFA]/30 flex items-center justify-center text-[#A78BFA]">
                      <Icon className="w-4 h-4" />
                    </div>
                    <h3 className="font-display font-semibold text-sm text-[#F8F7FF]">
                      {s.title}
                    </h3>
                    <p className="text-xs text-[#9993AA] leading-relaxed">{s.desc}</p>
                  </div>
                );
              })}
            </div>

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-sm font-semibold text-white transition cursor-pointer"
              >
                Got It
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
