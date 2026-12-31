import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, Globe, Loader2, RefreshCw, Users } from "lucide-react";
import { AppShell } from "../../components/layout/AppShell";
import { AvatarPicker } from "../../components/common/AvatarPicker";
import { api, ApiError } from "../../services/api/client";
import { useGameStore } from "../../store/useGameStore";
import { useSettingsStore } from "../../store/useSettingsStore";
import { soundEngine } from "../../utils/sound";

export function JoinRoomPage() {
  const { roomCode: paramCode } = useParams();
  const navigate = useNavigate();

  const { guestId, preferredUsername, preferredAvatar, setSetting } = useSettingsStore();
  const setSession = useGameStore((s) => s.setSession);

  const [roomCode, setRoomCode] = useState((paramCode || "").toUpperCase());
  const [username, setUsername] = useState(preferredUsername || "");
  const [avatar, setAvatar] = useState(preferredAvatar || "fox");
  const [publicRooms, setPublicRooms] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadingPublic, setLoadingPublic] = useState(false);
  const [error, setError] = useState("");

  const fetchPublic = () => {
    setLoadingPublic(true);
    api
      .getPublicRooms()
      .then((res) => setPublicRooms(res.rooms))
      .catch(() => {})
      .finally(() => setLoadingPublic(false));
  };

  useEffect(() => {
    fetchPublic();
  }, []);

  useEffect(() => {
    if (paramCode) {
      setRoomCode(paramCode.toUpperCase());
    }
  }, [paramCode]);

  const handleJoin = async (e) => {
    e.preventDefault();
    setError("");

    const code = roomCode.trim().toUpperCase();
    const cleanName = username.trim();
    if (code.length < 4) {
      setError("Please enter a valid room code.");
      return;
    }
    if (cleanName.length < 2) {
      setError("Username must be at least 2 characters.");
      return;
    }

    setLoading(true);
    soundEngine.play("click");
    try {
      setSetting("preferredUsername", cleanName);
      setSetting("preferredAvatar", avatar);

      const res = await api.joinRoom({
        room_code: code,
        username: cleanName,
        avatar,
        guest_id: guestId,
      });

      setSession(res.room.room_code, res.player_id, res.token, res.room);
      soundEngine.play("join");
      if (res.room.active_game_id && res.room.status === "in_game") {
        navigate(`/game/${res.room.room_code}`);
      } else {
        navigate(`/lobby/${res.room.room_code}`);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to join room.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppShell>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="lg:col-span-7 rounded-3xl bg-[#14121F] border border-white/10 p-6 sm:p-8"
          >
            <p className="text-xs uppercase tracking-[0.2em] text-[#A78BFA] font-semibold">
              Enter the Table
            </p>
            <h1 className="font-display text-3xl font-bold mt-1 mb-6">Join a Room</h1>

            <form onSubmit={handleJoin} className="space-y-5">
              <div>
                <label className="block text-xs uppercase tracking-wider text-[#9993AA] mb-2">
                  Room Code
                </label>
                <input
                  type="text"
                  required
                  maxLength={10}
                  value={roomCode}
                  onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                  placeholder="e.g. X7K9PQ"
                  className="w-full px-4 py-3.5 rounded-2xl bg-[#1C192A] border border-[#A78BFA]/30 font-display text-2xl font-bold tracking-[0.28em] text-center uppercase text-[#F8F7FF] placeholder-[#9993AA]/40 focus:outline-none focus:border-[#A78BFA]"
                />
              </div>

              <div>
                <label className="block text-xs uppercase tracking-wider text-[#9993AA] mb-2">
                  Your Username
                </label>
                <input
                  type="text"
                  required
                  maxLength={24}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Choose a display name"
                  className="w-full px-4 py-3 rounded-2xl bg-[#1C192A] border border-white/10 text-[#F8F7FF] placeholder-[#9993AA]/50 focus:outline-none focus:border-[#A78BFA]"
                />
              </div>

              <div>
                <label className="block text-xs uppercase tracking-wider text-[#9993AA] mb-2">
                  Select Avatar
                </label>
                <AvatarPicker selected={avatar} onChange={setAvatar} />
              </div>

              {error && (
                <div className="p-3.5 rounded-2xl bg-[#FB7185]/15 border border-[#FB7185]/40 text-sm text-[#FB7185]">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-4 rounded-2xl bg-gradient-to-r from-[#7C3AED] to-[#A78BFA] font-display font-bold text-sm tracking-wide text-white shadow-xl shadow-purple-900/40 hover:brightness-110 transition flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
                {loading ? "Joining..." : "JOIN ROOM"}
              </button>
            </form>
          </motion.div>

          <div className="lg:col-span-5 rounded-3xl bg-[#14121F] border border-white/10 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-[#A78BFA]" />
                <h2 className="font-display text-lg font-semibold">Open Public Rooms</h2>
              </div>
              <button
                type="button"
                onClick={fetchPublic}
                className="p-2 rounded-xl bg-[#1C192A] text-[#9993AA] hover:text-white cursor-pointer"
                title="Refresh public rooms"
              >
                <RefreshCw className={`w-4 h-4 ${loadingPublic ? "animate-spin" : ""}`} />
              </button>
            </div>

            {publicRooms.length === 0 ? (
              <div className="rounded-2xl bg-[#1C192A]/50 border border-white/5 p-6 text-center text-sm text-[#9993AA]">
                No public lobbies open right now. Enter a private room code or host your own!
              </div>
            ) : (
              <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                {publicRooms.map((r) => (
                  <button
                    key={r.room_code}
                    type="button"
                    onClick={() => {
                      soundEngine.play("click");
                      setRoomCode(r.room_code);
                    }}
                    className="w-full text-left p-4 rounded-2xl bg-[#1C192A] border border-white/5 hover:border-[#A78BFA]/40 transition flex items-center justify-between cursor-pointer"
                  >
                    <div>
                      <p className="font-display font-semibold text-sm text-[#F8F7FF]">
                        {r.room_name}
                      </p>
                      <p className="text-xs text-[#9993AA] mt-0.5">
                        {r.game_mode.replace("_", " ")} • {r.category}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#A78BFA]">
                        <Users className="w-3.5 h-3.5" />
                        {r.player_count}/{r.max_players}
                      </span>
                      <p className="text-[11px] font-mono text-[#9993AA] mt-0.5">{r.room_code}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
