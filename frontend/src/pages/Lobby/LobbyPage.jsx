import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  Loader2,
  LogOut,
  Play,
  Sliders,
  Trash2,
  UserPlus,
  Users,
  XCircle,
} from "lucide-react";
import { AppShell } from "../../components/layout/AppShell";
import { AvatarPicker } from "../../components/common/AvatarPicker";
import { PlayerAvatar } from "../../components/common/PlayerAvatar";
import { useRoomWebSocket } from "../../hooks/useRoomWebSocket";
import { api, ApiError } from "../../services/api/client";
import { useGameStore } from "../../store/useGameStore";
import { soundEngine } from "../../utils/sound";

const AI_PERSONALITIES = [
  "The Detective",
  "The Confident One",
  "The Quiet One",
  "The Funny One",
  "The Bluffer",
  "The Random One",
];

export function LobbyPage() {
  const { roomCode } = useParams();
  const navigate = useNavigate();

  const { room, playerId, token, wsStatus, setRoom, clearSession } = useGameStore();
  useRoomWebSocket(roomCode);

  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [newName, setNewName] = useState("");
  const [newAvatar, setNewAvatar] = useState("phantom");
  const [selectedPersonality, setSelectedPersonality] = useState("");
  const [editingSettings, setEditingSettings] = useState(false);
  const [draftSettings, setDraftSettings] = useState(null);
  const [categories, setCategories] = useState([]);

  useEffect(() => {
    if (!roomCode) return;
    if (!token || !playerId) {
      navigate(`/join/${roomCode.toUpperCase()}`);
      return;
    }

    api
      .getRoom(roomCode)
      .then((res) => {
        setRoom(res.room);
        if (res.room.status === "in_game" && res.room.active_game_id) {
          navigate(`/game/${res.room.room_code}`);
        }
      })
      .catch(() => {
        clearSession();
        navigate("/join");
      });

    api
      .getCategories()
      .then((r) => setCategories(r.categories))
      .catch(() => {});
  }, [roomCode, token, playerId, navigate, setRoom, clearSession]);

  const me = room?.players.find((p) => p.player_id === playerId);
  const isHost = Boolean(room && playerId && room.host_player_id === playerId);

  const copyInvite = async () => {
    if (!room) return;
    const url = `${window.location.origin}/join/${room.room_code}`;
    await navigator.clipboard.writeText(url);
    soundEngine.play("click");
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleToggleReady = async () => {
    if (!room || !token || !me) return;
    soundEngine.play("click");
    try {
      const res = await api.setReady(room.room_code, !me.is_ready, token);
      setRoom(res.room);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update ready state.");
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!room || !token) return;
    setError("");
    try {
      const res = await api.updatePlayerProfile(
        room.room_code,
        { username: newName.trim() || undefined, avatar: newAvatar },
        token
      );
      setRoom(res.room);
      setEditingProfile(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update profile.");
    }
  };

  const handleAddAI = async () => {
    if (!room || !token) return;
    setError("");
    soundEngine.play("click");
    try {
      const res = await api.addAI(
        room.room_code,
        selectedPersonality ? { personality: selectedPersonality } : {},
        token
      );
      setRoom(res.room);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not add AI player.");
    }
  };

  const handleRemovePlayer = async (targetId) => {
    if (!room || !token) return;
    soundEngine.play("click");
    try {
      const res = await api.removePlayer(room.room_code, targetId, token);
      setRoom(res.room);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not remove player.");
    }
  };

  const handleSaveSettings = async () => {
    if (!room || !token || !draftSettings) return;
    setError("");
    try {
      const res = await api.updateSettings(room.room_code, draftSettings, token);
      setRoom(res.room);
      setEditingSettings(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to save settings.");
    }
  };

  const handleStart = async () => {
    if (!room || !token) return;
    setError("");
    setBusy(true);
    soundEngine.play("click");
    try {
      await api.startGame(room.room_code, token);
      navigate(`/game/${room.room_code}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Cannot start game yet.");
    } finally {
      setBusy(false);
    }
  };

  const handleLeave = async () => {
    if (!room || !token) return;
    soundEngine.play("click");
    try {
      await api.leaveRoom(room.room_code, token);
    } catch {
      // ignore
    }
    clearSession();
    navigate("/");
  };

  const handleCloseRoom = async () => {
    if (!room || !token) return;
    try {
      await api.closeRoom(room.room_code, token);
    } catch {
      // ignore
    }
    clearSession();
    navigate("/");
  };

  if (!room) {
    return (
      <AppShell>
        <div className="max-w-4xl mx-auto px-4 py-20 text-center">
          <Loader2 className="w-8 h-8 animate-spin text-[#A78BFA] mx-auto" />
          <p className="text-sm text-[#9993AA] mt-3">Connecting to lobby...</p>
        </div>
      </AppShell>
    );
  }

  const activePlayers = room.players.filter((p) => !p.is_spectator);
  const emptySlots = Math.max(0, room.settings.max_players - activePlayers.length);
  const allReady = activePlayers.every(
    (p) => p.player_id === room.host_player_id || p.is_ai || p.is_ready
  );
  const canStart = isHost && activePlayers.length >= 2 && allReady;

  return (
    <AppShell>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="rounded-3xl bg-[#14121F] border border-[#A78BFA]/20 p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div>
            <div className="flex items-center gap-2.5">
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  wsStatus === "connected" ? "bg-[#4ADE80]" : "bg-amber-400 animate-pulse"
                }`}
              />
              <span className="text-xs uppercase tracking-[0.2em] text-[#9993AA]">
                {wsStatus === "connected" ? "Live Lobby Synced" : "Syncing..."}
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold mt-1">
              {room.settings.room_name}
            </h1>
            <p className="text-sm text-[#9993AA] mt-0.5">
              {room.settings.game_mode.replace("_", " ").toUpperCase()} • Category:{" "}
              <span className="text-[#F8F7FF]">{room.settings.category}</span> •{" "}
              {room.settings.num_rounds} Rounds
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="px-4 py-2.5 rounded-2xl bg-[#1C192A] border border-[#A78BFA]/30 text-center">
              <p className="text-[10px] uppercase tracking-[0.2em] text-[#9993AA]">Room Code</p>
              <p className="font-display text-xl font-bold tracking-[0.24em] text-[#A78BFA]">
                {room.room_code}
              </p>
            </div>

            <button
              type="button"
              onClick={copyInvite}
              className="px-4 py-3 rounded-2xl bg-[#1C192A] border border-white/10 hover:border-[#A78BFA]/40 text-sm font-medium flex items-center gap-2 cursor-pointer transition"
            >
              {copied ? <Check className="w-4 h-4 text-[#4ADE80]" /> : <Copy className="w-4 h-4 text-[#A78BFA]" />}
              {copied ? "Link Copied" : "Invite Link"}
            </button>

            <button
              type="button"
              onClick={handleLeave}
              className="px-4 py-3 rounded-2xl bg-[#1C192A] border border-white/10 hover:border-[#FB7185]/40 text-sm text-[#9993AA] hover:text-[#FB7185] flex items-center gap-2 cursor-pointer transition"
            >
              <LogOut className="w-4 h-4" />
              Leave
            </button>
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-2xl bg-[#FB7185]/15 border border-[#FB7185]/40 text-sm text-[#FB7185]">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 rounded-3xl bg-[#14121F] border border-white/10 p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-lg font-semibold flex items-center gap-2">
                <Users className="w-4 h-4 text-[#A78BFA]" />
                Players ({activePlayers.length}/{room.settings.max_players})
              </h2>

              {me && (
                <button
                  type="button"
                  onClick={() => {
                    setNewName(me.username);
                    setNewAvatar(me.avatar);
                    setEditingProfile((v) => !v);
                  }}
                  className="text-xs font-medium text-[#A78BFA] hover:underline flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit My Name / Avatar
                </button>
              )}
            </div>

            {editingProfile && (
              <form
                onSubmit={handleSaveProfile}
                className="rounded-2xl bg-[#1C192A] border border-[#A78BFA]/30 p-4 space-y-3"
              >
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="text"
                    maxLength={24}
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="New username"
                    className="flex-1 px-3.5 py-2 rounded-xl bg-[#0B0A12] border border-white/10 text-sm"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#7C3AED] text-xs font-semibold text-white cursor-pointer"
                  >
                    Save Profile
                  </button>
                </div>
                <AvatarPicker selected={newAvatar} onChange={setNewAvatar} />
              </form>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {activePlayers.map((p) => (
                <motion.div
                  key={p.player_id}
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="rounded-2xl bg-[#1C192A] border border-white/10 p-4 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <PlayerAvatar
                      avatarId={p.avatar}
                      isHost={p.is_host}
                      isAi={p.is_ai}
                      connectionStatus={p.connection_status}
                    />
                    <div className="min-w-0">
                      <p className="font-display font-semibold text-sm truncate">
                        {p.username}
                        {p.player_id === playerId && (
                          <span className="ml-1.5 text-[11px] text-[#A78BFA]">(You)</span>
                        )}
                      </p>
                      <p className="text-xs text-[#9993AA] truncate">
                        {p.is_host
                          ? "Room Host"
                          : p.is_ai
                          ? p.ai_personality || "AI Agent"
                          : p.is_ready
                          ? "Ready to play"
                          : "Not ready"}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {p.is_ready || p.is_host || p.is_ai ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#4ADE80]/15 text-[#4ADE80] text-[11px] font-semibold">
                        <CheckCircle2 className="w-3 h-3" />
                        Ready
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 rounded-full bg-white/5 text-[#9993AA] text-[11px]">
                        Waiting
                      </span>
                    )}

                    {isHost && p.player_id !== playerId && (
                      <button
                        type="button"
                        onClick={() => handleRemovePlayer(p.player_id)}
                        title="Remove player"
                        className="p-1.5 rounded-lg text-[#9993AA] hover:text-[#FB7185] hover:bg-[#FB7185]/10 transition cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </motion.div>
              ))}

              {Array.from({ length: emptySlots }).map((_, i) => (
                <div
                  key={`empty-${i}`}
                  className="rounded-2xl border border-dashed border-white/10 bg-[#0B0A12]/40 p-4 flex items-center gap-3 text-[#9993AA]"
                >
                  <div className="w-11 h-11 rounded-2xl bg-white/5 animate-pulse flex items-center justify-center">
                    <UserPlus className="w-4 h-4 opacity-50" />
                  </div>
                  <div>
                    <p className="text-xs font-medium">Open Seat</p>
                    <p className="text-[11px] opacity-70">Waiting for player...</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-4 space-y-5">
            <div className="rounded-3xl bg-[#14121F] border border-white/10 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-[#A78BFA]" />
                  Match Rules
                </h2>
                {isHost && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraftSettings({ ...room.settings });
                      setEditingSettings((v) => !v);
                    }}
                    className="text-xs font-semibold text-[#A78BFA] hover:underline cursor-pointer"
                  >
                    {editingSettings ? "Cancel" : "Change"}
                  </button>
                )}
              </div>

              {editingSettings && draftSettings ? (
                <div className="space-y-3 text-xs">
                  <div>
                    <label className="text-[#9993AA] block mb-1">Mode</label>
                    <select
                      value={draftSettings.game_mode}
                      onChange={(e) =>
                        setDraftSettings({
                          ...draftSettings,
                          game_mode: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[#1C192A] border border-white/10 text-sm"
                    >
                      <option value="classic">Classic Imposter</option>
                      <option value="undercover">Undercover</option>
                      <option value="double_imposter">Double Imposter</option>
                      <option value="timed_challenge">Timed Challenge</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[#9993AA] block mb-1">Category</label>
                    <select
                      value={draftSettings.category}
                      onChange={(e) =>
                        setDraftSettings({ ...draftSettings, category: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[#1C192A] border border-white/10 text-sm"
                    >
                      <option value="Random">Random</option>
                      {categories.map((c) => (
                        <option key={c.category_id} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[#9993AA] block mb-1">Imposters</label>
                      <input
                        type="number"
                        min={1}
                        max={3}
                        value={draftSettings.imposter_count}
                        onChange={(e) =>
                          setDraftSettings({
                            ...draftSettings,
                            imposter_count: Number(e.target.value),
                          })
                        }
                        className="w-full px-3 py-2 rounded-xl bg-[#1C192A] border border-white/10 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-[#9993AA] block mb-1">Rounds</label>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={draftSettings.num_rounds}
                        onChange={(e) =>
                          setDraftSettings({
                            ...draftSettings,
                            num_rounds: Number(e.target.value),
                          })
                        }
                        className="w-full px-3 py-2 rounded-xl bg-[#1C192A] border border-white/10 text-sm"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveSettings}
                    className="w-full py-2.5 rounded-xl bg-[#7C3AED] text-white font-semibold cursor-pointer"
                  >
                    Apply Settings
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-[#9993AA]">Mode</span>
                    <span className="font-medium capitalize">
                      {room.settings.game_mode.replace("_", " ")}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#9993AA]">Category</span>
                    <span className="font-medium">{room.settings.category}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#9993AA]">Imposters</span>
                    <span className="font-medium text-[#FB7185]">{room.settings.imposter_count}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#9993AA]">Clue Rule</span>
                    <span className="font-medium capitalize">
                      {room.settings.clue_submission_mode.replace("_", " ")}
                      {room.settings.anonymous_clues ? " • Anon" : ""}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#9993AA]">Timers</span>
                    <span className="font-medium">
                      {room.settings.clue_seconds}s / {room.settings.discussion_seconds}s /{" "}
                      {room.settings.voting_seconds}s
                    </span>
                  </div>
                </div>
              )}
            </div>

            {isHost && room.settings.allow_ai_players && emptySlots > 0 && (
              <div className="rounded-3xl bg-[#14121F] border border-white/10 p-5 space-y-3">
                <h3 className="font-display text-sm font-semibold flex items-center gap-2">
                  <Bot className="w-4 h-4 text-[#A78BFA]" />
                  Add AI Seat
                </h3>
                <select
                  value={selectedPersonality}
                  onChange={(e) => setSelectedPersonality(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#1C192A] border border-white/10 text-xs text-[#F8F7FF]"
                >
                  <option value="">Random AI Personality</option>
                  {AI_PERSONALITIES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleAddAI}
                  className="w-full py-2.5 rounded-xl bg-[#1C192A] border border-[#A78BFA]/30 hover:bg-[#242038] text-xs font-semibold text-[#A78BFA] cursor-pointer transition"
                >
                  + Add AI Player
                </button>
              </div>
            )}

            <div className="space-y-3">
              {!isHost && me && (
                <button
                  type="button"
                  onClick={handleToggleReady}
                  className={`w-full py-4 rounded-2xl font-display font-bold text-sm tracking-wide transition cursor-pointer ${
                    me.is_ready
                      ? "bg-[#1C192A] border border-[#4ADE80]/40 text-[#4ADE80]"
                      : "bg-gradient-to-r from-[#7C3AED] to-[#A78BFA] text-white shadow-xl shadow-purple-900/40"
                  }`}
                >
                  {me.is_ready ? "READY ✓ (Click to Cancel)" : "MARK AS READY"}
                </button>
              )}

              {isHost && (
                <>
                  <button
                    type="button"
                    disabled={!canStart || busy}
                    onClick={handleStart}
                    className="w-full py-4 rounded-2xl bg-gradient-to-r from-[#7C3AED] to-[#A78BFA] font-display font-bold text-sm tracking-wide text-white shadow-xl shadow-purple-900/40 hover:brightness-110 disabled:opacity-45 disabled:cursor-not-allowed transition flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {busy ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Play className="w-4 h-4" />
                    )}
                    {activePlayers.length < 2
                      ? "NEED AT LEAST 2 PLAYERS"
                      : !allReady
                      ? "WAITING FOR PLAYERS TO READY UP"
                      : "START GAME"}
                  </button>

                  <button
                    type="button"
                    onClick={handleCloseRoom}
                    className="w-full py-2.5 rounded-xl bg-transparent border border-white/10 hover:border-[#FB7185]/40 text-xs text-[#9993AA] hover:text-[#FB7185] flex items-center justify-center gap-1.5 cursor-pointer transition"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    Close Room
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
