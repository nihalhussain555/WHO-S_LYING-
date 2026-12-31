import React, { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { Bot, Loader2, Lock, Sparkles, Unlock } from "lucide-react";
import { AppShell } from "../../components/layout/AppShell";
import { AvatarPicker } from "../../components/common/AvatarPicker";
import { api, ApiError } from "../../services/api/client";
import { useGameStore } from "../../store/useGameStore";
import { useSettingsStore } from "../../store/useSettingsStore";
import { soundEngine } from "../../utils/sound";

export function CreateRoomPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isAiQuickstart = searchParams.get("ai") === "1";

  const { guestId, preferredUsername, preferredAvatar, setSetting } = useSettingsStore();
  const setSession = useGameStore((s) => s.setSession);

  const [username, setUsername] = useState(preferredUsername || "");
  const [avatar, setAvatar] = useState(preferredAvatar || "phantom");
  const [categories, setCategories] = useState([]);
  const [fillWithAi, setFillWithAi] = useState(isAiQuickstart);
  const [aiCount, setAiCount] = useState(3);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [settings, setSettings] = useState({
    room_name: isAiQuickstart ? "AI Deduction Arena" : "Midnight Syndicate",
    max_players: 6,
    imposter_count: 1,
    game_mode: "classic",
    category: "Random",
    num_rounds: 3,
    role_reveal_seconds: 15,
    clue_seconds: 45,
    discussion_seconds: 60,
    voting_seconds: 35,
    final_guess_seconds: 25,
    clue_submission_mode: "simultaneous",
    anonymous_clues: false,
    allow_imposter_final_guess: true,
    allow_ai_players: true,
    allow_late_joining: false,
    is_public: false,
    host_migration: true,
    tie_rule: "no_elimination",
  });

  useEffect(() => {
    api
      .getCategories()
      .then((res) => setCategories(res.categories))
      .catch(() => {});
  }, []);

  const updateSetting = (key, val) => {
    setSettings((prev) => {
      const next = { ...prev, [key]: val };
      if (key === "game_mode" && val === "double_imposter") {
        next.imposter_count = Math.max(2, next.imposter_count);
        next.max_players = Math.max(5, next.max_players);
      }
      if (key === "game_mode" && val === "timed_challenge") {
        next.clue_seconds = 25;
        next.discussion_seconds = 35;
        next.voting_seconds = 20;
      }
      return next;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    const trimmed = username.trim();
    if (trimmed.length < 2) {
      setError("Enter a username (at least 2 characters).");
      return;
    }

    setLoading(true);
    soundEngine.play("click");
    try {
      setSetting("preferredUsername", trimmed);
      setSetting("preferredAvatar", avatar);

      const res = await api.createRoom({
        host_username: trimmed,
        host_avatar: avatar,
        guest_id: guestId,
        settings,
      });

      let finalRoom = res.room;
      if (fillWithAi && settings.allow_ai_players) {
        const count = Math.min(aiCount, settings.max_players - 1);
        for (let i = 0; i < count; i++) {
          const added = await api.addAI(res.room.room_code, {}, res.token);
          finalRoom = added.room;
        }
      }

      setSession(finalRoom.room_code, res.player_id, res.token, finalRoom);
      soundEngine.play("join");
      navigate(`/lobby/${finalRoom.room_code}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create room.");
    } finally {
      setLoading(false);
    }
  };

  const maxImposters = Math.max(1, Math.floor((settings.max_players - 1) / 2));

  return (
    <AppShell>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
          <div className="mb-8">
            <p className="text-xs uppercase tracking-[0.2em] text-[#A78BFA] font-semibold">
              Host Controls
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold mt-1">
              Create a Private Room
            </h1>
            <p className="text-sm text-[#9993AA] mt-1">
              Configure your match rules, invite friends with a code, or add AI agents.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="rounded-3xl bg-[#14121F] border border-white/10 p-6 space-y-5">
              <h2 className="font-display text-lg font-semibold flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#A78BFA]" />
                Your Host Identity
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label className="block text-xs uppercase tracking-wider text-[#9993AA] mb-2">
                    Host Username
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={24}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. ShadowFox"
                    className="w-full px-4 py-3 rounded-2xl bg-[#1C192A] border border-white/10 text-[#F8F7FF] placeholder-[#9993AA]/50 focus:outline-none focus:border-[#A78BFA]"
                  />
                </div>
                <div>
                  <label className="block text-xs uppercase tracking-wider text-[#9993AA] mb-2">
                    Room Name
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={settings.room_name}
                    onChange={(e) => updateSetting("room_name", e.target.value)}
                    placeholder="e.g. Friday Night Bluff"
                    className="w-full px-4 py-3 rounded-2xl bg-[#1C192A] border border-white/10 text-[#F8F7FF] placeholder-[#9993AA]/50 focus:outline-none focus:border-[#A78BFA]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs uppercase tracking-wider text-[#9993AA] mb-2">
                  Choose Avatar
                </label>
                <AvatarPicker selected={avatar} onChange={setAvatar} />
              </div>
            </div>

            <div className="rounded-3xl bg-[#14121F] border border-white/10 p-6 space-y-5">
              <h2 className="font-display text-lg font-semibold">Rules &amp; Mode</h2>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { id: "classic", label: "Classic Imposter" },
                  { id: "undercover", label: "Undercover" },
                  { id: "double_imposter", label: "Double Imposter" },
                  { id: "timed_challenge", label: "Timed Challenge" },
                ].map((mode) => {
                  const active = settings.game_mode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => {
                        soundEngine.play("click");
                        updateSetting("game_mode", mode.id);
                      }}
                      className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                        active
                          ? "bg-[#7C3AED]/20 border-[#A78BFA] text-[#F8F7FF]"
                          : "bg-[#1C192A] border-white/5 text-[#9993AA] hover:border-white/20"
                      }`}
                    >
                      <p className="font-display font-semibold text-sm">{mode.label}</p>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs uppercase tracking-wider text-[#9993AA] mb-2">
                    Category
                  </label>
                  <select
                    value={settings.category}
                    onChange={(e) => updateSetting("category", e.target.value)}
                    className="w-full px-4 py-3 rounded-2xl bg-[#1C192A] border border-white/10 text-[#F8F7FF] focus:outline-none focus:border-[#A78BFA]"
                  >
                    <option value="Random">Random Category</option>
                    {categories.map((c) => (
                      <option key={c.category_id} value={c.name}>
                        {c.name} {!c.is_builtin ? "(Custom)" : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs uppercase tracking-wider text-[#9993AA] mb-2">
                    Max Players ({settings.max_players})
                  </label>
                  <input
                    type="range"
                    min={2}
                    max={10}
                    value={settings.max_players}
                    onChange={(e) => updateSetting("max_players", Number(e.target.value))}
                    className="w-full accent-[#A78BFA] mt-2"
                  />
                  <div className="flex justify-between text-[11px] text-[#9993AA]">
                    <span>2</span>
                    <span>6</span>
                    <span>10</span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs uppercase tracking-wider text-[#9993AA] mb-2">
                    Imposters ({Math.min(settings.imposter_count, maxImposters)})
                  </label>
                  <input
                    type="range"
                    min={settings.game_mode === "double_imposter" ? Math.min(2, maxImposters) : 1}
                    max={Math.max(1, Math.min(3, maxImposters))}
                    value={Math.min(settings.imposter_count, maxImposters)}
                    onChange={(e) => updateSetting("imposter_count", Number(e.target.value))}
                    className="w-full accent-[#FB7185] mt-2"
                  />
                  <div className="flex justify-between text-[11px] text-[#9993AA]">
                    <span>1</span>
                    <span>Max {Math.min(3, maxImposters)}</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs uppercase tracking-wider text-[#9993AA] mb-2">
                    Rounds
                  </label>
                  <select
                    value={settings.num_rounds}
                    onChange={(e) => updateSetting("num_rounds", Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#1C192A] border border-white/10 text-sm text-[#F8F7FF]"
                  >
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                      <option key={n} value={n}>
                        {n} {n === 1 ? "Round" : "Rounds"}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs uppercase tracking-wider text-[#9993AA] mb-2">
                    Clue Timer
                  </label>
                  <select
                    value={settings.clue_seconds}
                    onChange={(e) => updateSetting("clue_seconds", Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#1C192A] border border-white/10 text-sm text-[#F8F7FF]"
                  >
                    {[20, 30, 45, 60, 90].map((s) => (
                      <option key={s} value={s}>
                        {s}s
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs uppercase tracking-wider text-[#9993AA] mb-2">
                    Discussion
                  </label>
                  <select
                    value={settings.discussion_seconds}
                    onChange={(e) => updateSetting("discussion_seconds", Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#1C192A] border border-white/10 text-sm text-[#F8F7FF]"
                  >
                    {[30, 45, 60, 90, 120, 180].map((s) => (
                      <option key={s} value={s}>
                        {s}s
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs uppercase tracking-wider text-[#9993AA] mb-2">
                    Voting
                  </label>
                  <select
                    value={settings.voting_seconds}
                    onChange={(e) => updateSetting("voting_seconds", Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#1C192A] border border-white/10 text-sm text-[#F8F7FF]"
                  >
                    {[15, 25, 35, 45, 60].map((s) => (
                      <option key={s} value={s}>
                        {s}s
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div>
                  <label className="block text-xs uppercase tracking-wider text-[#9993AA] mb-2">
                    Clue Submission Rules
                  </label>
                  <select
                    value={settings.clue_submission_mode}
                    onChange={(e) => updateSetting("clue_submission_mode", e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#1C192A] border border-white/10 text-sm text-[#F8F7FF]"
                  >
                    <option value="simultaneous">Simultaneous (Everyone at once)</option>
                    <option value="turn_based">Turn-Based (One player at a time)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs uppercase tracking-wider text-[#9993AA] mb-2">
                    Room Visibility
                  </label>
                  <button
                    type="button"
                    onClick={() => updateSetting("is_public", !settings.is_public)}
                    className="w-full px-4 py-2.5 rounded-xl bg-[#1C192A] border border-white/10 flex items-center justify-between text-sm text-[#F8F7FF] cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      {settings.is_public ? (
                        <>
                          <Unlock className="w-4 h-4 text-[#4ADE80]" />
                          Public Room (Listed in browser)
                        </>
                      ) : (
                        <>
                          <Lock className="w-4 h-4 text-[#A78BFA]" />
                          Private Room (Invite code only)
                        </>
                      )}
                    </span>
                    <span className="text-xs text-[#A78BFA]">Toggle</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                {[
                  {
                    key: "anonymous_clues",
                    label: "Anonymous Clues",
                    desc: "Hide who wrote each clue until game over",
                  },
                  {
                    key: "allow_imposter_final_guess",
                    label: "Imposter Final Guess",
                    desc: "Caught imposter gets 1 shot to guess the word",
                  },
                  {
                    key: "allow_ai_players",
                    label: "Allow AI Players",
                    desc: "Permit AI agents to fill empty seats",
                  },
                  {
                    key: "allow_late_joining",
                    label: "Allow Late Joining",
                    desc: "Let newcomers join mid-match as spectators",
                  },
                ].map((item) => (
                  <label
                    key={item.key}
                    className="flex items-start gap-3 p-3.5 rounded-2xl bg-[#1C192A]/70 border border-white/5 cursor-pointer hover:border-white/15"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(settings[item.key])}
                      onChange={(e) => updateSetting(item.key, e.target.checked)}
                      className="mt-1 accent-[#A78BFA] w-4 h-4"
                    />
                    <div>
                      <p className="text-sm font-medium text-[#F8F7FF]">{item.label}</p>
                      <p className="text-xs text-[#9993AA]">{item.desc}</p>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            {settings.allow_ai_players && (
              <div className="rounded-3xl bg-[#14121F] border border-[#A78BFA]/20 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={fillWithAi}
                    onChange={(e) => setFillWithAi(e.target.checked)}
                    className="accent-[#A78BFA] w-4 h-4"
                  />
                  <div>
                    <p className="font-display font-semibold text-sm flex items-center gap-2">
                      <Bot className="w-4 h-4 text-[#A78BFA]" />
                      Auto-add AI Players on Launch
                    </p>
                    <p className="text-xs text-[#9993AA]">
                      Great for instant solo or small-group play.
                    </p>
                  </div>
                </label>

                {fillWithAi && (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-[#9993AA]">Bots:</span>
                    <select
                      value={aiCount}
                      onChange={(e) => setAiCount(Number(e.target.value))}
                      className="px-3 py-2 rounded-xl bg-[#1C192A] border border-white/10 text-sm"
                    >
                      {Array.from(
                        { length: Math.max(1, settings.max_players - 1) },
                        (_, idx) => idx + 1
                      ).map((n) => (
                        <option key={n} value={n}>
                          {n} AI
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            {error && (
              <div className="p-4 rounded-2xl bg-[#FB7185]/15 border border-[#FB7185]/40 text-sm text-[#FB7185]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-4 rounded-2xl bg-gradient-to-r from-[#7C3AED] to-[#A78BFA] font-display font-bold text-base tracking-wide text-white shadow-xl shadow-purple-900/40 hover:brightness-110 active:scale-[0.99] transition flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : null}
              {loading ? "Creating Room..." : "CREATE ROOM & ENTER LOBBY"}
            </button>
          </form>
        </motion.div>
      </div>
    </AppShell>
  );
}
