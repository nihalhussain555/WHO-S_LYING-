import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Check,
  Loader2,
  Maximize2,
  Minimize2,
  Send,
  Skull,
  Sparkles,
  Vote,
} from "lucide-react";
import { AppShell } from "../../components/layout/AppShell";
import { CountdownRing } from "../../components/common/CountdownRing";
import { PlayerAvatar } from "../../components/common/PlayerAvatar";
import { SecretRoleCard } from "../../components/common/SecretRoleCard";
import { useRoomWebSocket } from "../../hooks/useRoomWebSocket";
import { api, ApiError } from "../../services/api/client";
import { useGameStore } from "../../store/useGameStore";
import { soundEngine } from "../../utils/sound";

const QUICK_REACTIONS = ["👀", "🤔", "🚨", "😂", "🫣", "🔥"];

export function GameArenaPage() {
  const { roomCode } = useParams();
  const navigate = useNavigate();

  const {
    room,
    gameState,
    playerId,
    token,
    typingUsers,
    reactions,
    setRoom,
    setGameState,
    clearSession,
  } = useGameStore();
  const { sendTyping, sendReaction } = useRoomWebSocket(roomCode);

  const [clueInput, setClueInput] = useState("");
  const [chatInput, setChatInput] = useState("");
  const [selectedVoteTarget, setSelectedVoteTarget] = useState(null);
  const [finalGuessInput, setFinalGuessInput] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const chatEndRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  useEffect(() => {
    if (!roomCode || !token || !playerId) {
      navigate(roomCode ? `/join/${roomCode}` : "/join");
      return;
    }

    const hydrate = async () => {
      try {
        const r = await api.getRoom(roomCode);
        setRoom(r.room);
        if (r.room.active_game_id) {
          const st = await api.getGameState(r.room.active_game_id, token);
          setGameState(st);
        } else {
          navigate(`/lobby/${r.room.room_code}`);
        }
      } catch {
        clearSession();
        navigate("/join");
      }
    };
    hydrate();
  }, [roomCode, token, playerId, navigate, setRoom, setGameState, clearSession]);

  useEffect(() => {
    if (gameState?.phase === "GAME_OVER") {
      const t = window.setTimeout(() => {
        navigate(`/results/${gameState.game_id}`);
      }, 900);
      return () => clearTimeout(t);
    }
  }, [gameState?.phase, gameState?.game_id, navigate]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [gameState?.messages.length]);

  useEffect(() => {
    if (gameState?.my_vote_target_id) {
      setSelectedVoteTarget(gameState.my_vote_target_id);
    }
  }, [gameState?.my_vote_target_id]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const phaseTotalSeconds = useMemo(() => {
    if (!gameState) return 30;
    switch (gameState.phase) {
      case "ROLE_REVEAL":
        return gameState.settings.role_reveal_seconds;
      case "CLUE_SUBMISSION":
        return gameState.settings.clue_seconds;
      case "DISCUSSION":
        return gameState.settings.discussion_seconds;
      case "VOTING":
        return gameState.settings.voting_seconds;
      case "FINAL_GUESS":
        return gameState.settings.final_guess_seconds;
      default:
        return 10;
    }
  }, [gameState]);

  if (!gameState || !room) {
    return (
      <AppShell hideFooter>
        <div className="max-w-4xl mx-auto px-4 py-24 text-center">
          <Loader2 className="w-8 h-8 animate-spin text-[#A78BFA] mx-auto" />
          <p className="text-sm text-[#9993AA] mt-3">Entering match...</p>
        </div>
      </AppShell>
    );
  }

  const isHost = room.host_player_id === playerId;
  const me = gameState.players.find((p) => p.player_id === playerId);
  const activePlayers = gameState.players.filter((p) => !p.is_spectator);
  const alivePlayers = activePlayers.filter((p) => !p.eliminated);
  const hasSubmittedClue = playerId
    ? gameState.clue_submitted_player_ids.includes(playerId)
    : false;
  const isTurnBased = gameState.settings.clue_submission_mode === "turn_based";
  const isMyTurn = !isTurnBased || gameState.current_turn_player_id === playerId;

  const handleAckRole = async () => {
    if (!token) return;
    setError("");
    try {
      const st = await api.ackRole(gameState.game_id, token);
      setGameState(st);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to continue.");
    }
  };

  const handleClueSubmit = async (e) => {
    e.preventDefault();
    if (!token || !clueInput.trim()) return;
    setError("");
    setSubmitting(true);
    soundEngine.play("click");
    try {
      const st = await api.submitClue(gameState.game_id, clueInput.trim(), token);
      setGameState(st);
      setClueInput("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not submit clue.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleChatSend = async (e) => {
    e.preventDefault();
    if (!token || !chatInput.trim()) return;
    const text = chatInput.trim();
    setChatInput("");
    sendTyping(false);
    try {
      await api.sendChat(gameState.game_id, text, token);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not send message.");
    }
  };

  const handleChatInputChange = (val) => {
    setChatInput(val);
    sendTyping(Boolean(val.trim()));
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = window.setTimeout(() => sendTyping(false), 2000);
  };

  const handleVoteConfirm = async (targetId) => {
    if (!token) return;
    setError("");
    setSelectedVoteTarget(targetId);
    soundEngine.play("click");
    try {
      const st = await api.submitVote(gameState.game_id, targetId, token);
      setGameState(st);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Vote failed.");
    }
  };

  const handleFinalGuess = async (e) => {
    e.preventDefault();
    if (!token || !finalGuessInput.trim()) return;
    setError("");
    setSubmitting(true);
    try {
      const st = await api.submitFinalGuess(
        gameState.game_id,
        finalGuessInput.trim(),
        token
      );
      setGameState(st);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to submit final guess.");
    } finally {
      setSubmitting(false);
    }
  };

  const typingList = Object.values(typingUsers);

  return (
    <AppShell hideFooter>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-5">
        <div className="rounded-3xl bg-[#14121F] border border-white/10 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-1 rounded-full bg-[#7C3AED]/20 border border-[#A78BFA]/30 text-[11px] font-semibold uppercase tracking-wider text-[#A78BFA]">
                Round {gameState.round_number} / {gameState.total_rounds}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-[#1C192A] text-[11px] font-medium text-[#9993AA] capitalize">
                {gameState.game_mode.replace("_", " ")} • {gameState.category}
              </span>
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#F8F7FF]">
              {gameState.phase.replace("_", " ")}
            </h1>
          </div>

          <div className="flex items-center gap-4">
            {gameState.phase_ends_at && (
              <CountdownRing
                endsAt={gameState.phase_ends_at}
                serverTime={gameState.server_time}
                totalSeconds={phaseTotalSeconds}
                label={gameState.phase.replace("_", " ")}
              />
            )}

            <button
              type="button"
              onClick={toggleFullscreen}
              title="Toggle fullscreen"
              className="w-10 h-10 rounded-xl bg-[#1C192A] border border-white/10 flex items-center justify-center text-[#9993AA] hover:text-white cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="fixed bottom-5 right-5 z-40 pointer-events-none space-y-2">
          <AnimatePresence>
            {reactions.slice(-4).map((r) => (
              <motion.div
                key={r.id}
                initial={{ opacity: 0, y: 12, scale: 0.85 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -12 }}
                className="px-3.5 py-2 rounded-2xl bg-[#1C192A]/95 border border-[#A78BFA]/30 shadow-xl flex items-center gap-2 text-sm"
              >
                <span className="text-lg">{r.emoji}</span>
                <span className="text-xs text-[#9993AA]">{r.username}</span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        {error && (
          <div className="p-3.5 rounded-2xl bg-[#FB7185]/15 border border-[#FB7185]/40 text-sm text-[#FB7185]">
            {error}
          </div>
        )}

        {me?.eliminated && gameState.phase !== "FINAL_GUESS" && (
          <div className="rounded-2xl bg-[#FB7185]/10 border border-[#FB7185]/30 p-4 flex items-center gap-3 text-sm text-[#FB7185]">
            <Skull className="w-5 h-5 shrink-0" />
            <span>You have been eliminated! You may watch the rest of the match unfold.</span>
          </div>
        )}

        {gameState.phase === "ROLE_REVEAL" && gameState.my_role && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="py-4"
          >
            <SecretRoleCard
              role={gameState.my_role.role}
              secretWord={gameState.my_role.secret_word}
              teammateNames={gameState.my_role.teammate_names}
              playerName={me?.username}
              acknowledged={gameState.my_role.has_acknowledged}
              onAcknowledge={handleAckRole}
            />
          </motion.div>
        )}

        {(gameState.phase === "CLUE_SUBMISSION" || gameState.phase === "DISCUSSION") && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 space-y-5">
              {gameState.my_role && (
                <div className="rounded-2xl bg-[#14121F] border border-[#A78BFA]/20 px-5 py-3.5 flex items-center justify-between">
                  <div className="flex items-center gap-2.5 text-sm">
                    <Sparkles className="w-4 h-4 text-[#A78BFA]" />
                    <span className="text-[#9993AA]">Your Role:</span>
                    <span
                      className={`font-display font-bold uppercase ${
                        gameState.my_role.role === "imposter"
                          ? "text-[#FB7185]"
                          : "text-[#4ADE80]"
                      }`}
                    >
                      {gameState.my_role.role}
                    </span>
                  </div>
                  {gameState.my_role.secret_word && (
                    <div className="text-sm">
                      <span className="text-[#9993AA] mr-2">Word:</span>
                      <span className="font-display font-bold text-[#A78BFA]">
                        {gameState.my_role.secret_word}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {gameState.phase === "CLUE_SUBMISSION" && !me?.eliminated && !me?.is_spectator && (
                <div className="rounded-3xl bg-[#14121F] border border-[#A78BFA]/30 p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-lg font-semibold">Submit Your Clue</h2>
                    <span className="text-xs text-[#9993AA]">
                      {gameState.clue_submitted_player_ids.length}/{alivePlayers.length} submitted
                    </span>
                  </div>

                  {hasSubmittedClue ? (
                    <div className="p-4 rounded-2xl bg-[#4ADE80]/10 border border-[#4ADE80]/30 text-sm text-[#4ADE80] flex items-center gap-2">
                      <Check className="w-4 h-4" />
                      Clue locked in! Waiting for remaining players...
                    </div>
                  ) : !isMyTurn ? (
                    <div className="p-4 rounded-2xl bg-[#1C192A] border border-white/10 text-sm text-[#9993AA]">
                      Turn-based mode: Waiting for{" "}
                      <span className="text-[#A78BFA] font-semibold">
                        {activePlayers.find((p) => p.player_id === gameState.current_turn_player_id)
                          ?.username || "next player"}
                      </span>
                      ...
                    </div>
                  ) : (
                    <form onSubmit={handleClueSubmit} className="flex flex-col sm:flex-row gap-3">
                      <input
                        type="text"
                        required
                        maxLength={80}
                        value={clueInput}
                        onChange={(e) => setClueInput(e.target.value)}
                        placeholder="Drop a 1-2 word clue (cannot edit after submit)..."
                        className="flex-1 px-4 py-3 rounded-2xl bg-[#1C192A] border border-white/10 text-[#F8F7FF] focus:outline-none focus:border-[#A78BFA]"
                      />
                      <button
                        type="submit"
                        disabled={submitting}
                        className="px-6 py-3 rounded-2xl bg-gradient-to-r from-[#7C3AED] to-[#A78BFA] font-display font-semibold text-sm text-white cursor-pointer disabled:opacity-50"
                      >
                        {submitting ? "Locking..." : "Lock Clue"}
                      </button>
                    </form>
                  )}
                </div>
              )}

              <div className="rounded-3xl bg-[#14121F] border border-white/10 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-semibold">Submitted Clues</h2>
                  {gameState.settings.anonymous_clues && (
                    <span className="text-xs px-2.5 py-1 rounded-full bg-[#1C192A] text-[#A78BFA]">
                      Anonymous Mode
                    </span>
                  )}
                </div>

                {gameState.clues.length === 0 ? (
                  <p className="text-sm text-[#9993AA] py-4 text-center">
                    No clues locked in yet...
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {gameState.clues.map((c) => (
                      <motion.div
                        key={c.clue_id}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="rounded-2xl bg-[#1C192A] border border-white/10 p-3.5 flex items-center gap-3"
                      >
                        <PlayerAvatar avatarId={c.avatar} size="sm" />
                        <div className="min-w-0">
                          <p className="text-xs text-[#9993AA] truncate">{c.username}</p>
                          <p className="font-display font-semibold text-base text-[#F8F7FF] truncate">
                            &ldquo;{c.clue}&rdquo;
                          </p>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                )}

                <div className="pt-2 border-t border-white/5 flex flex-wrap gap-2">
                  {alivePlayers.map((p) => {
                    const done = gameState.clue_submitted_player_ids.includes(p.player_id);
                    return (
                      <span
                        key={p.player_id}
                        className={`text-xs px-2.5 py-1 rounded-full border ${
                          done
                            ? "bg-[#4ADE80]/10 border-[#4ADE80]/30 text-[#4ADE80]"
                            : "bg-[#1C192A] border-white/10 text-[#9993AA]"
                        }`}
                      >
                        {p.username} {done ? "✓" : "..."}
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-3xl bg-[#14121F] border border-white/10 p-5 flex flex-col h-[28rem]">
              <div className="flex items-center justify-between pb-3 border-b border-white/5">
                <h2 className="font-display text-lg font-semibold">Live Interrogation</h2>
                {gameState.phase === "DISCUSSION" && isHost && (
                  <button
                    type="button"
                    onClick={() => token && api.advanceVoting(gameState.game_id, token)}
                    className="px-3 py-1.5 rounded-xl bg-[#7C3AED] text-xs font-semibold text-white hover:brightness-110 cursor-pointer"
                  >
                    Start Vote Now
                  </button>
                )}
              </div>

              <div className="flex-1 overflow-y-auto py-3 space-y-2.5 pr-1">
                {gameState.messages.map((m) => (
                  <div
                    key={m.message_id}
                    className={`rounded-2xl px-3.5 py-2.5 text-sm ${
                      m.is_system
                        ? "bg-[#7C3AED]/15 border border-[#A78BFA]/25 text-[#A78BFA] text-xs text-center"
                        : m.player_id === playerId
                        ? "bg-[#7C3AED]/20 border border-[#A78BFA]/30 ml-6"
                        : "bg-[#1C192A] border border-white/5 mr-6"
                    }`}
                  >
                    {!m.is_system && (
                      <p className="text-[11px] font-semibold text-[#A78BFA] mb-0.5">
                        {m.username}
                      </p>
                    )}
                    <p className="text-[#F8F7FF] break-words">{m.message}</p>
                  </div>
                ))}
                <div ref={chatEndRef} />
              </div>

              {typingList.length > 0 && (
                <p className="text-[11px] text-[#A78BFA] pb-1.5 italic">
                  {typingList.join(", ")} {typingList.length === 1 ? "is" : "are"} typing...
                </p>
              )}

              <div className="flex items-center gap-1.5 pb-2">
                {QUICK_REACTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => sendReaction(emoji)}
                    className="px-2 py-1 rounded-lg bg-[#1C192A] hover:bg-[#27233B] text-sm cursor-pointer transition"
                  >
                    {emoji}
                  </button>
                ))}
              </div>

              <form onSubmit={handleChatSend} className="flex gap-2 pt-2 border-t border-white/5">
                <input
                  type="text"
                  maxLength={300}
                  value={chatInput}
                  onChange={(e) => handleChatInputChange(e.target.value)}
                  placeholder="Accuse someone or defend yourself..."
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#1C192A] border border-white/10 text-sm text-[#F8F7FF] focus:outline-none focus:border-[#A78BFA]"
                />
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-xl bg-[#7C3AED] text-white hover:brightness-110 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          </div>
        )}

        {gameState.phase === "VOTING" && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-3xl bg-[#14121F] border border-[#FB7185]/30 p-6 space-y-6"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-bold flex items-center gap-2">
                  <Vote className="w-6 h-6 text-[#FB7185]" />
                  Cast Your Vote
                </h2>
                <p className="text-sm text-[#9993AA]">
                  Votes remain hidden until everyone submits. You may switch your vote before time
                  expires.
                </p>
              </div>
              <div className="px-4 py-2 rounded-2xl bg-[#1C192A] text-sm font-semibold text-[#A78BFA]">
                {gameState.voted_player_ids.length} / {alivePlayers.length} Voted
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {alivePlayers.map((p) => {
                const isSelf = p.player_id === playerId;
                const isSelected = selectedVoteTarget === p.player_id;
                const clueObj = gameState.clues.find((c) => c.player_id === p.player_id);
                const hasVoted = gameState.voted_player_ids.includes(p.player_id);

                return (
                  <button
                    key={p.player_id}
                    type="button"
                    disabled={isSelf || Boolean(me?.eliminated) || Boolean(me?.is_spectator)}
                    onClick={() => handleVoteConfirm(p.player_id)}
                    className={`text-left rounded-2xl p-5 border transition flex flex-col justify-between gap-3 ${
                      isSelected
                        ? "bg-[#FB7185]/15 border-[#FB7185] shadow-lg shadow-rose-950/30"
                        : isSelf
                        ? "bg-[#1C192A]/40 border-white/5 opacity-55 cursor-not-allowed"
                        : "bg-[#1C192A] border-white/10 hover:border-[#A78BFA]/50 cursor-pointer"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <PlayerAvatar avatarId={p.avatar} isAi={p.is_ai} isHost={p.is_host} />
                        <div>
                          <p className="font-display font-bold text-base">
                            {p.username} {isSelf && "(You)"}
                          </p>
                          {clueObj && (
                            <p className="text-xs text-[#A78BFA]">Clue: &ldquo;{clueObj.clue}&rdquo;</p>
                          )}
                        </div>
                      </div>
                      {hasVoted && (
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#4ADE80]/15 text-[#4ADE80]">
                          Voted
                        </span>
                      )}
                    </div>

                    <div className="text-xs font-semibold">
                      {isSelf ? (
                        <span className="text-[#9993AA]">Cannot self-vote</span>
                      ) : isSelected ? (
                        <span className="text-[#FB7185]">✓ Selected Suspect (Tap another to change)</span>
                      ) : (
                        <span className="text-[#9993AA]">Tap to vote out</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}

        {gameState.phase === "VOTE_RESULT" && (
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="max-w-2xl mx-auto rounded-3xl bg-[#14121F] border border-[#A78BFA]/30 p-8 text-center space-y-5"
          >
            {gameState.eliminated_player_id ? (
              <>
                <div className="w-16 h-16 mx-auto rounded-2xl bg-[#FB7185]/15 border border-[#FB7185]/40 flex items-center justify-center text-[#FB7185]">
                  <Skull className="w-8 h-8" />
                </div>
                <h2 className="font-display text-3xl font-bold text-[#F8F7FF]">
                  {
                    activePlayers.find((p) => p.player_id === gameState.eliminated_player_id)
                      ?.username
                  }{" "}
                  was Eliminated!
                </h2>
                <p className="text-base text-[#9993AA]">
                  Their true identity was:{" "}
                  <span className="font-display font-bold uppercase text-[#FB7185]">
                    {gameState.eliminated_player_role}
                  </span>
                </p>
              </>
            ) : (
              <>
                <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-400/15 border border-amber-400/40 flex items-center justify-center text-amber-300">
                  <AlertTriangle className="w-8 h-8" />
                </div>
                <h2 className="font-display text-3xl font-bold">
                  {gameState.vote_tie ? "Vote Tied — No Elimination!" : "No Votes Cast"}
                </h2>
                <p className="text-sm text-[#9993AA]">Advancing to the next clue round...</p>
              </>
            )}

            <div className="space-y-2 pt-3 text-left">
              {Object.entries(gameState.vote_counts).map(([pid, count]) => {
                const target = activePlayers.find((p) => p.player_id === pid);
                return (
                  <div
                    key={pid}
                    className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-[#1C192A]"
                  >
                    <span className="text-sm font-medium">{target?.username || "Player"}</span>
                    <span className="text-sm font-bold text-[#A78BFA]">{count} votes</span>
                  </div>
                );
              })}
            </div>
          </motion.div>
        )}

        {gameState.phase === "FINAL_GUESS" && (
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="max-w-xl mx-auto rounded-3xl bg-[#14121F] border border-[#FB7185]/40 p-8 text-center space-y-5"
          >
            <h2 className="font-display text-3xl font-bold text-[#FB7185]">
              Imposter Caught — Final Guess!
            </h2>
            {gameState.final_guess_player_id === playerId ? (
              <form onSubmit={handleFinalGuess} className="space-y-4">
                <p className="text-sm text-[#F8F7FF]/85">
                  You were eliminated, but you have ONE final shot! Guess the secret word correctly
                  to steal the victory.
                </p>
                <input
                  type="text"
                  required
                  value={finalGuessInput}
                  onChange={(e) => setFinalGuessInput(e.target.value)}
                  placeholder="Type the secret word..."
                  className="w-full px-4 py-3.5 rounded-2xl bg-[#1C192A] border border-[#FB7185]/40 text-center font-display text-xl text-[#F8F7FF]"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#FB7185] to-[#7C3AED] font-display font-bold text-white cursor-pointer"
                >
                  {submitting ? "Checking..." : "SUBMIT FINAL GUESS"}
                </button>
              </form>
            ) : (
              <p className="text-sm text-[#9993AA]">
                Waiting for the caught Imposter (
                <span className="text-[#FB7185] font-semibold">
                  {
                    activePlayers.find((p) => p.player_id === gameState.final_guess_player_id)
                      ?.username
                  }
                </span>
                ) to make their final guess at the secret word...
              </p>
            )}
          </motion.div>
        )}
      </div>
    </AppShell>
  );
}
