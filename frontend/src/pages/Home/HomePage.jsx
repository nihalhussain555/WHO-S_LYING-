import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Bot,
  Clock,
  Layers,
  Plus,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Users,
  VenetianMask,
} from "lucide-react";
import { AppShell } from "../../components/layout/AppShell";
import { PlayerAvatar } from "../../components/common/PlayerAvatar";
import { soundEngine } from "../../utils/sound";

const FLOATING_SUSPECTS = [
  { name: "Aria", avatar: "fox", clue: "Italian", delay: 0 },
  { name: "Noah", avatar: "owl", clue: "Crust", delay: 0.15 },
  { name: "ViperBot", avatar: "viper", clue: "Weekend", delay: 0.3, sus: true },
  { name: "Zara", avatar: "raven", clue: "Cheese", delay: 0.45 },
];

const GAME_MODES = [
  {
    icon: VenetianMask,
    title: "Classic Imposter",
    desc: "Most players share one secret word. One imposter improvises clues and gets a final guess if caught.",
    badge: "Most Popular",
  },
  {
    icon: Layers,
    title: "Undercover",
    desc: "Undercover agents receive a deceptively similar word (Cat vs Tiger). Nobody knows if their word is the odd one out.",
    badge: "Mind Games",
  },
  {
    icon: ShieldAlert,
    title: "Double Imposter",
    desc: "Two hidden imposters work in the shadows to outnumber the innocent squad.",
    badge: "5–10 Players",
  },
  {
    icon: Bot,
    title: "AI Players",
    desc: "Fill empty seats with 6 distinct AI personalities — from analytical Detectives to deceptive Bluffers.",
    badge: "Solo or Co-op",
  },
  {
    icon: Clock,
    title: "Timed Challenge",
    desc: "Rapid-fire clues, tight debates, quick votes, and bonus points for sharp instincts.",
    badge: "Fast Pace",
  },
  {
    icon: Smartphone,
    title: "Pass & Play",
    desc: "Playing in the same room? Pass one phone around with private tap-to-reveal role shields.",
    badge: "Local Mode",
  },
];

export function HomePage() {
  const [previewFlipped, setPreviewFlipped] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (window.location.hash === "#game-modes") {
      document.getElementById("game-modes")?.scrollIntoView({ behavior: "smooth" });
    }
  }, []);

  return (
    <AppShell>
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-10 pb-16 sm:pt-16 sm:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="lg:col-span-6 space-y-6"
          >
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#1C192A] border border-[#A78BFA]/25 text-xs font-medium text-[#A78BFA]">
              <Sparkles className="w-3.5 h-3.5" />
              TRUST NO ONE. FIND THE LIAR.
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight leading-[1.08] text-[#F8F7FF]">
              Everyone has a secret.{" "}
              <span className="bg-gradient-to-r from-[#A78BFA] via-[#C4B5FD] to-[#FB7185] bg-clip-text text-transparent">
                Someone is lying.
              </span>
            </h1>

            <p className="text-base sm:text-lg text-[#9993AA] max-w-xl leading-relaxed">
              Read between the clues. Trust your instincts. Find the imposter before they
              find you. No sign-up required — launch a private room in seconds.
            </p>

            <div className="flex flex-col sm:flex-row flex-wrap gap-3 pt-2">
              <Link
                to="/create"
                onClick={() => soundEngine.play("click")}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-gradient-to-r from-[#7C3AED] to-[#A78BFA] font-display font-semibold text-sm tracking-wide text-white shadow-xl shadow-purple-900/40 hover:brightness-110 active:scale-[0.98] transition"
              >
                <Plus className="w-4 h-4" />
                CREATE ROOM
              </Link>
              <Link
                to="/join"
                onClick={() => soundEngine.play("click")}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-[#1C192A] border border-[#A78BFA]/30 font-display font-semibold text-sm tracking-wide text-[#F8F7FF] hover:bg-[#242038] active:scale-[0.98] transition"
              >
                <Users className="w-4 h-4 text-[#A78BFA]" />
                JOIN ROOM
              </Link>
              <button
                type="button"
                onClick={() => {
                  soundEngine.play("click");
                  navigate("/create?ai=1");
                }}
                className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl bg-[#14121F] border border-white/10 font-display font-semibold text-sm tracking-wide text-[#9993AA] hover:text-[#F8F7FF] hover:border-[#A78BFA]/30 transition cursor-pointer"
              >
                <Bot className="w-4 h-4 text-[#A78BFA]" />
                PLAY WITH AI
              </button>
            </div>

            <div className="pt-2 flex flex-wrap items-center gap-4 text-xs text-[#9993AA]">
              <Link
                to="/local"
                onClick={() => soundEngine.play("click")}
                className="inline-flex items-center gap-1.5 text-[#A78BFA] hover:underline font-medium"
              >
                <Smartphone className="w-3.5 h-3.5" />
                Or start Same-Device Pass &amp; Play →
              </Link>
              <span>•</span>
              <span>2–10 Players</span>
              <span>•</span>
              <span>Free Guest Play</span>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="lg:col-span-6 relative"
          >
            <div className="relative rounded-3xl bg-[#14121F]/90 border border-[#A78BFA]/20 p-5 sm:p-7 shadow-2xl shadow-purple-950/30">
              <div
                onClick={() => {
                  soundEngine.play("reveal");
                  setPreviewFlipped((v) => !v);
                }}
                className="perspective-1000 cursor-pointer mb-6"
              >
                <motion.div
                  animate={{ rotateY: previewFlipped ? 180 : 0 }}
                  transition={{ duration: 0.55, type: "spring", stiffness: 200, damping: 22 }}
                  className="relative h-44 preserve-3d"
                >
                  <div className="absolute inset-0 backface-hidden rounded-2xl bg-gradient-to-br from-[#1C192A] to-[#12101D] border border-[#A78BFA]/30 p-5 flex flex-col justify-between">
                    <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.2em] text-[#A78BFA]">
                      <span>Secret Role Card</span>
                      <span>Click to Flip</span>
                    </div>
                    <div>
                      <p className="font-display text-xl font-bold text-[#F8F7FF]">
                        You are INNOCENT
                      </p>
                      <p className="text-sm text-[#9993AA] mt-1">
                        Secret Word:{" "}
                        <span className="text-[#4ADE80] font-semibold tracking-wide">PIZZA</span>
                      </p>
                    </div>
                    <div className="text-[11px] text-[#9993AA]">
                      Someone at the table has no idea what the word is...
                    </div>
                  </div>

                  <div className="absolute inset-0 backface-hidden rotate-y-180 rounded-2xl bg-gradient-to-br from-[#2B1220] to-[#14121F] border border-[#FB7185]/45 p-5 flex flex-col justify-between">
                    <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.2em] text-[#FB7185]">
                      <span>Imposter Dossier</span>
                      <span>Click to Flip</span>
                    </div>
                    <div>
                      <p className="font-display text-xl font-bold text-[#FB7185]">
                        You are THE IMPOSTER
                      </p>
                      <p className="text-sm text-[#F8F7FF]/80 mt-1">
                        No secret word. Read their clues, bluff smoothly, survive the vote.
                      </p>
                    </div>
                    <div className="text-[11px] text-[#FB7185]/80">
                      Caught? Guess the word to steal victory!
                    </div>
                  </div>
                </motion.div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {FLOATING_SUSPECTS.map((s) => (
                  <motion.div
                    key={s.name}
                    animate={{ y: [0, -4, 0] }}
                    transition={{
                      duration: 3.4,
                      repeat: Infinity,
                      delay: s.delay,
                      ease: "easeInOut",
                    }}
                    className={`rounded-2xl p-3.5 border flex items-center gap-3 ${
                      s.sus
                        ? "bg-[#FB7185]/10 border-[#FB7185]/35"
                        : "bg-[#1C192A]/85 border-white/10"
                    }`}
                  >
                    <PlayerAvatar avatarId={s.avatar} size="sm" isAi={s.name.includes("Bot")} />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#9993AA] truncate">{s.name}</p>
                      <p className="font-display font-semibold text-sm text-[#F8F7FF] truncate">
                        &ldquo;{s.clue}&rdquo;
                      </p>
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-16">
        <div className="rounded-3xl bg-[#14121F] border border-white/5 p-6 sm:p-10 grid grid-cols-1 md:grid-cols-3 gap-6">
          <div>
            <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[#A78BFA]">
              01 • Secret Words
            </span>
            <h3 className="font-display text-lg font-bold mt-2">One Word, Hidden Roles</h3>
            <p className="text-sm text-[#9993AA] mt-1.5 leading-relaxed">
              Every innocent player receives the same word. The imposter enters blind and must decode
              the room in real time.
            </p>
          </div>
          <div>
            <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[#A78BFA]">
              02 • Bluff &amp; Debate
            </span>
            <h3 className="font-display text-lg font-bold mt-2">One-Word Mind Games</h3>
            <p className="text-sm text-[#9993AA] mt-1.5 leading-relaxed">
              Drop a clue that proves you belong without handing the secret word to the imposter on a
              silver platter.
            </p>
          </div>
          <div>
            <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[#A78BFA]">
              03 • Final Twist
            </span>
            <h3 className="font-display text-lg font-bold mt-2">Last-Second Redemption</h3>
            <p className="text-sm text-[#9993AA] mt-1.5 leading-relaxed">
              Even if you vote out the imposter, they can still steal the win if they deduce the
              secret word from your clues.
            </p>
          </div>
        </div>
      </section>

      <section id="game-modes" className="max-w-7xl mx-auto px-4 sm:px-6 pb-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-[#A78BFA] font-semibold">
              6 Ways to Play
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold mt-1">
              Game Modes Built for Tension
            </h2>
          </div>
          <Link
            to="/create"
            onClick={() => soundEngine.play("click")}
            className="text-sm font-semibold text-[#A78BFA] hover:underline"
          >
            Configure a custom match →
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {GAME_MODES.map((m) => {
            const Icon = m.icon;
            return (
              <div
                key={m.title}
                className="rounded-3xl bg-[#14121F] border border-white/5 hover:border-[#A78BFA]/30 p-6 transition group"
              >
                <div className="flex items-center justify-between mb-4">
                  <div className="w-11 h-11 rounded-2xl bg-[#1C192A] border border-[#A78BFA]/20 flex items-center justify-center text-[#A78BFA] group-hover:scale-105 transition">
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full bg-[#1C192A] text-[#9993AA]">
                    {m.badge}
                  </span>
                </div>
                <h3 className="font-display text-lg font-bold text-[#F8F7FF]">{m.title}</h3>
                <p className="text-sm text-[#9993AA] mt-2 leading-relaxed">{m.desc}</p>
              </div>
            );
          })}
        </div>
      </section>
    </AppShell>
  );
}
