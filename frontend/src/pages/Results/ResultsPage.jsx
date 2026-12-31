import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowLeft, Crown, Loader2, RotateCcw, ShieldCheck, Skull, Trophy } from "lucide-react";
import { AppShell } from "../../components/layout/AppShell";
import { PlayerAvatar } from "../../components/common/PlayerAvatar";
import { useRoomWebSocket } from "../../hooks/useRoomWebSocket";
import { api, ApiError } from "../../services/api/client";
import { useGameStore } from "../../store/useGameStore";
import { soundEngine } from "../../utils/sound";

export function ResultsPage() {
  const { gameId } = useParams();
  const navigate = useNavigate();

  const { roomCode, room, token, playerId, setGameState, clearSession } = useGameStore();
  useRoomWebSocket(roomCode || undefined);

  const [results, setResults] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!gameId || !token) {
      navigate("/");
      return;
    }

    api
      .getResults(gameId, token)
      .then((res) => {
        setResults(res);
        const me = res.players.find((p) => p.player_id === playerId);
        const myWon =
          (res.winner === "innocent" && me?.role === "innocent") ||
          (res.winner === "imposter" && me?.role === "imposter") ||
          (res.winner === "undercover" && me?.role === "undercover");
        soundEngine.play(myWon ? "victory" : "defeat");
      })
      .catch((err) => {
        setError(err instanceof ApiError ? err.message : "Could not load match results.");
      });
  }, [gameId, token, playerId, navigate]);

  const isHost = Boolean(room && playerId && room.host_player_id === playerId);

  const handlePlayAgain = async () => {
    if (!results || !token) return;
    setBusy(true);
    soundEngine.play("click");
    try {
      const res = await api.playAgain(results.room_code, token);
      const st = await api.getGameState(res.game_id, token);
      setGameState(st);
      navigate(`/game/${results.room_code}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not restart match.");
    } finally {
      setBusy(false);
    }
  };

  const handleBackToLobby = async () => {
    if (!results || !token) return;
    setBusy(true);
    soundEngine.play("click");
    try {
      await api.returnToLobby(results.room_code, token);
      setGameState(null);
      navigate(`/lobby/${results.room_code}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not return to lobby.");
    } finally {
      setBusy(false);
    }
  };

  if (!results && !error) {
    return (
      <AppShell>
        <div className="max-w-4xl mx-auto px-4 py-24 text-center">
          <Loader2 className="w-8 h-8 animate-spin text-[#A78BFA] mx-auto" />
          <p className="text-sm text-[#9993AA] mt-3">Compiling match dossier...</p>
        </div>
      </AppShell>
    );
  }

  if (error || !results) {
    return (
      <AppShell>
        <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
          <p className="text-[#FB7185]">{error || "Results unavailable."}</p>
          <button
            type="button"
            onClick={() => {
              clearSession();
              navigate("/");
            }}
            className="px-5 py-2.5 rounded-xl bg-[#1C192A] text-sm cursor-pointer"
          >
            Back Home
          </button>
        </div>
      </AppShell>
    );
  }

  const innocentWon = results.winner === "innocent";
  const mvpPlayer = results.players.find((p) => p.player_id === results.mvp_player_id);

  return (
    <AppShell>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          className={`rounded-3xl border p-7 sm:p-10 text-center space-y-4 ${
            innocentWon
              ? "bg-gradient-to-br from-[#112A22] via-[#14121F] to-[#19162B] border-[#4ADE80]/40"
              : "bg-gradient-to-br from-[#2C1220] via-[#14121F] to-[#19162B] border-[#FB7185]/45"
          }`}
        >
          <div
            className={`w-16 h-16 mx-auto rounded-2xl flex items-center justify-center border ${
              innocentWon
                ? "bg-[#4ADE80]/15 border-[#4ADE80]/40 text-[#4ADE80]"
                : "bg-[#FB7185]/15 border-[#FB7185]/40 text-[#FB7185]"
            }`}
          >
            <Trophy className="w-8 h-8" />
          </div>

          <p className="text-xs uppercase tracking-[0.25em] text-[#9993AA]">Match Complete</p>
          <h1
            className={`font-display text-3xl sm:text-5xl font-bold ${
              innocentWon ? "text-[#4ADE80]" : "text-[#FB7185]"
            }`}
          >
            {innocentWon
              ? "INNOCENTS WIN!"
              : results.winner === "undercover"
              ? "UNDERCOVER WINS!"
              : "IMPOSTER WINS!"}
          </h1>
          <p className="text-sm sm:text-base text-[#F8F7FF]/85 max-w-2xl mx-auto">
            {results.winner_reason}
          </p>

          <div className="pt-4 flex flex-wrap items-center justify-center gap-4">
            <div className="px-5 py-3 rounded-2xl bg-[#0B0A12]/70 border border-white/10">
              <p className="text-[11px] uppercase tracking-widest text-[#9993AA]">Secret Word</p>
              <p className="font-display text-xl font-bold text-[#A78BFA]">{results.secret_word}</p>
            </div>

            {results.word_pair && (
              <div className="px-5 py-3 rounded-2xl bg-[#0B0A12]/70 border border-white/10">
                <p className="text-[11px] uppercase tracking-widest text-[#9993AA]">
                  Undercover Word
                </p>
                <p className="font-display text-xl font-bold text-amber-300">
                  {results.word_pair.undercover}
                </p>
              </div>
            )}

            {mvpPlayer && (
              <div className="px-5 py-3 rounded-2xl bg-[#0B0A12]/70 border border-amber-400/30 flex items-center gap-2.5">
                <Crown className="w-5 h-5 text-amber-400" />
                <div className="text-left">
                  <p className="text-[10px] uppercase tracking-widest text-amber-300">Match MVP</p>
                  <p className="font-display font-bold text-sm text-[#F8F7FF]">
                    {mvpPlayer.username} ({mvpPlayer.points_earned} pts)
                  </p>
                </div>
              </div>
            )}
          </div>
        </motion.div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          {isHost ? (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={handlePlayAgain}
                className="px-7 py-3.5 rounded-2xl bg-gradient-to-r from-[#7C3AED] to-[#A78BFA] font-display font-bold text-sm text-white shadow-lg shadow-purple-900/40 flex items-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Play Again
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleBackToLobby}
                className="px-6 py-3.5 rounded-2xl bg-[#1C192A] border border-white/10 font-display font-semibold text-sm text-[#F8F7FF] flex items-center gap-2 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Return to Lobby
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => navigate(`/lobby/${results.room_code}`)}
              className="px-6 py-3.5 rounded-2xl bg-[#1C192A] border border-white/10 font-display font-semibold text-sm text-[#F8F7FF] cursor-pointer"
            >
              Back to Lobby (Wait for Host)
            </button>
          )}
        </div>

        <div className="rounded-3xl bg-[#14121F] border border-white/10 p-6 space-y-4">
          <h2 className="font-display text-xl font-bold">Roles &amp; Scoring Breakdown</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {results.players.map((p) => {
              const isBad = p.role === "imposter" || p.role === "undercover";
              return (
                <div
                  key={p.player_id}
                  className={`rounded-2xl p-4 border space-y-3 ${
                    isBad
                      ? "bg-[#FB7185]/10 border-[#FB7185]/35"
                      : "bg-[#1C192A] border-white/10"
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <PlayerAvatar avatarId={p.avatar} isAi={p.is_ai} eliminated={p.eliminated} />
                      <div className="min-w-0">
                        <p className="font-display font-semibold text-sm truncate">{p.username}</p>
                        <p
                          className={`text-xs font-bold uppercase flex items-center gap-1 ${
                            isBad ? "text-[#FB7185]" : "text-[#4ADE80]"
                          }`}
                        >
                          {isBad ? <Skull className="w-3 h-3" /> : <ShieldCheck className="w-3 h-3" />}
                          {p.role}
                          {p.private_word ? ` (${p.private_word})` : ""}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-display font-bold text-lg text-[#A78BFA]">
                        +{p.points_earned}
                      </p>
                      <p className="text-[10px] text-[#9993AA] uppercase">pts</p>
                    </div>
                  </div>

                  {p.points_breakdown.length > 0 && (
                    <div className="border-t border-white/5 pt-2 space-y-1">
                      {p.points_breakdown.map((b, i) => (
                        <div key={i} className="flex justify-between text-[11px] text-[#9993AA]">
                          <span>{b.reason}</span>
                          <span className="text-[#4ADE80]">+{b.points}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="space-y-4">
          <h2 className="font-display text-xl font-bold">Round-by-Round Recap</h2>
          {results.rounds.map((rnd) => (
            <div
              key={rnd.round_number}
              className="rounded-3xl bg-[#14121F] border border-white/10 p-6 grid grid-cols-1 md:grid-cols-2 gap-6"
            >
              <div>
                <h3 className="font-display font-semibold text-sm uppercase tracking-wider text-[#A78BFA] mb-3">
                  Round {rnd.round_number} Clues
                </h3>
                <div className="space-y-2">
                  {rnd.clues.map((c) => (
                    <div
                      key={c.player_id}
                      className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#1C192A]"
                    >
                      <span className="text-sm text-[#9993AA]">{c.username}</span>
                      <span className="font-display font-semibold text-sm text-[#F8F7FF]">
                        &ldquo;{c.clue}&rdquo;
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="font-display font-semibold text-sm uppercase tracking-wider text-[#FB7185] mb-3">
                  Round {rnd.round_number} Voting Breakdown
                </h3>
                <div className="space-y-2">
                  {rnd.votes.length === 0 ? (
                    <p className="text-xs text-[#9993AA]">No votes recorded.</p>
                  ) : (
                    rnd.votes.map((v) => (
                      <div
                        key={v.voter_id}
                        className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#1C192A] text-sm"
                      >
                        <span className="text-[#F8F7FF]">{v.voter_name}</span>
                        <span className="text-[#9993AA]">→</span>
                        <span className="text-[#FB7185] font-medium">{v.target_name}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
