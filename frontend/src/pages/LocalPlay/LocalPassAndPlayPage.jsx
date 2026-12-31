import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Eye,
  Plus,
  RotateCcw,
  ShieldCheck,
  Skull,
  Smartphone,
  Trash2,
  Trophy,
  Vote,
} from "lucide-react";
import { AppShell } from "../../components/layout/AppShell";
import { PlayerAvatar } from "../../components/common/PlayerAvatar";
import { SecretRoleCard } from "../../components/common/SecretRoleCard";
import { api } from "../../services/api/client";
import { AVATAR_OPTIONS } from "../../utils/avatars";
import { soundEngine } from "../../utils/sound";

const OFFLINE_DECKS = {
  Food: {
    words: ["Pizza", "Sushi", "Tacos", "Croissant", "Ramen", "Burger", "Gelato", "Pancakes"],
    pairs: [["Pizza", "Calzone"], ["Burger", "Sandwich"], ["Coffee", "Tea"], ["Pasta", "Noodles"]],
  },
  Animals: {
    words: ["Cat", "Dolphin", "Penguin", "Octopus", "Elephant", "Wolf", "Owl", "Cheetah"],
    pairs: [["Cat", "Tiger"], ["Dog", "Wolf"], ["Eagle", "Hawk"], ["Dolphin", "Whale"]],
  },
  Technology: {
    words: ["Smartphone", "Bluetooth", "Satellite", "Keyboard", "Drone", "Firewall", "Cloud"],
    pairs: [["Laptop", "Tablet"], ["Wi-Fi", "Bluetooth"], ["Email", "Text Message"]],
  },
  Sports: {
    words: ["Basketball", "Soccer", "Tennis", "Archery", "Boxing", "Surfing", "Golf"],
    pairs: [["Tennis", "Badminton"], ["Baseball", "Cricket"], ["Skiing", "Snowboarding"]],
  },
  Games: {
    words: ["Chess", "Minecraft", "Monopoly", "Poker", "Tetris", "Among Us", "Uno"],
    pairs: [["Chess", "Checkers"], ["Poker", "Blackjack"], ["Minecraft", "Terraria"]],
  },
};

export function LocalPassAndPlayPage() {
  const [phase, setPhase] = useState("SETUP");
  const [playerNames, setPlayerNames] = useState(["Player 1", "Player 2", "Player 3", "Player 4"]);
  const [newPlayerName, setNewPlayerName] = useState("");
  const [mode, setMode] = useState("classic");
  const [category, setCategory] = useState("Food");
  const [serverCategories, setServerCategories] = useState({});

  const [players, setPlayers] = useState([]);
  const [secretWord, setSecretWord] = useState("");
  const [undercoverWord, setUndercoverWord] = useState(null);
  const [revealIndex, setRevealIndex] = useState(0);
  const [shieldOpen, setShieldOpen] = useState(true);

  const [clueIndex, setClueIndex] = useState(0);
  const [clueInput, setClueInput] = useState("");

  const [discussionSecs, setDiscussionSecs] = useState(60);
  const [voteIndex, setVoteIndex] = useState(0);
  const [voteShield, setVoteShield] = useState(true);
  const [votes, setVotes] = useState({});

  const [eliminatedPlayer, setEliminatedPlayer] = useState(null);
  const [finalGuess, setFinalGuess] = useState("");
  const [winner, setWinner] = useState("innocent");
  const [winReason, setWinReason] = useState("");

  useEffect(() => {
    api
      .getCategories()
      .then((res) => {
        const mapped = {};
        res.categories.forEach((c) => {
          mapped[c.name] = {
            words: c.words,
            pairs: (c.word_pairs || []).map((p) => [p.normal, p.undercover]),
          };
        });
        setServerCategories(mapped);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (phase !== "DISCUSSION") return;
    if (discussionSecs <= 0) return;
    const id = window.setInterval(() => setDiscussionSecs((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, [phase, discussionSecs]);

  const allDecks = { ...OFFLINE_DECKS, ...serverCategories };
  const deckNames = Object.keys(allDecks);

  const addName = () => {
    const clean = newPlayerName.trim();
    if (!clean || playerNames.length >= 10) return;
    if (playerNames.some((n) => n.toLowerCase() === clean.toLowerCase())) return;
    setPlayerNames([...playerNames, clean]);
    setNewPlayerName("");
  };

  const startLocalMatch = () => {
    if (playerNames.length < 2) return;
    const deck = allDecks[category] || OFFLINE_DECKS.Food;

    let mainWord = deck.words[Math.floor(Math.random() * deck.words.length)] || "Pizza";
    let ucWord = null;
    if (mode === "undercover" && deck.pairs.length > 0) {
      const pair = deck.pairs[Math.floor(Math.random() * deck.pairs.length)];
      mainWord = pair[0];
      ucWord = pair[1];
    }

    const imposterCount = mode === "double_imposter" && playerNames.length >= 5 ? 2 : 1;

    const indices = playerNames.map((_, idx) => idx);
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    const specialIndices = new Set(indices.slice(0, imposterCount));

    const initialized = playerNames.map((name, idx) => {
      const isSpecial = specialIndices.has(idx);
      const role = isSpecial
        ? mode === "undercover" && ucWord
          ? "undercover"
          : "imposter"
        : "innocent";
      return {
        id: `local_${idx}`,
        name,
        avatar: AVATAR_OPTIONS[idx % AVATAR_OPTIONS.length].id,
        role,
        word: role === "imposter" ? null : role === "undercover" ? ucWord : mainWord,
        eliminated: false,
        clue: "",
      };
    });

    soundEngine.play("start");
    setSecretWord(mainWord);
    setUndercoverWord(ucWord);
    setPlayers(initialized);
    setRevealIndex(0);
    setShieldOpen(true);
    setVotes({});
    setEliminatedPlayer(null);
    setFinalGuess("");
    setPhase("PASS_REVEAL");
  };

  const alivePlayers = players.filter((p) => !p.eliminated);

  const handleNextReveal = () => {
    if (revealIndex + 1 < players.length) {
      setRevealIndex((i) => i + 1);
      setShieldOpen(true);
    } else {
      setClueIndex(0);
      setClueInput("");
      setPhase("CLUE_ROUND");
    }
  };

  const handleLockClue = (e) => {
    e.preventDefault();
    const clean = clueInput.trim();
    if (!clean) return;
    const current = alivePlayers[clueIndex];
    setPlayers((prev) =>
      prev.map((p) => (p.id === current.id ? { ...p, clue: clean } : p))
    );
    setClueInput("");
    soundEngine.play("click");

    if (clueIndex + 1 < alivePlayers.length) {
      setClueIndex((i) => i + 1);
    } else {
      setDiscussionSecs(60);
      setPhase("DISCUSSION");
    }
  };

  const startVoting = () => {
    soundEngine.play("voting");
    setVotes({});
    setVoteIndex(0);
    setVoteShield(true);
    setPhase("PASS_VOTE");
  };

  const handleCastLocalVote = (targetId) => {
    const voter = alivePlayers[voteIndex];
    const nextVotes = { ...votes, [voter.id]: targetId };
    setVotes(nextVotes);
    soundEngine.play("click");

    if (voteIndex + 1 < alivePlayers.length) {
      setVoteIndex((i) => i + 1);
      setVoteShield(true);
    } else {
      resolveLocalVotes(nextVotes);
    }
  };

  const resolveLocalVotes = (finalVotes) => {
    const counts = {};
    Object.values(finalVotes).forEach((tid) => {
      counts[tid] = (counts[tid] || 0) + 1;
    });
    const maxV = Math.max(...Object.values(counts));
    const top = Object.keys(counts).filter((k) => counts[k] === maxV);

    if (top.length !== 1) {
      setEliminatedPlayer(null);
      setPhase("ELIMINATION");
      return;
    }

    const elimId = top[0];
    const updated = players.map((p) =>
      p.id === elimId ? { ...p, eliminated: true } : p
    );
    setPlayers(updated);
    const elimObj = updated.find((p) => p.id === elimId) || null;
    setEliminatedPlayer(elimObj);
    soundEngine.play("eliminated");
    setPhase("ELIMINATION");
  };

  const continueAfterElimination = () => {
    const remaining = players.filter((p) => !p.eliminated);
    const remainingBad = remaining.filter((p) => p.role !== "innocent");
    const remainingGood = remaining.filter((p) => p.role === "innocent");

    if (remainingBad.length === 0) {
      if (eliminatedPlayer?.role === "imposter" && mode !== "undercover") {
        setPhase("FINAL_GUESS");
        return;
      }
      setWinner("innocent");
      setWinReason("All deceivers were eliminated!");
      soundEngine.play("victory");
      setPhase("RESULTS");
      return;
    }

    if (remainingBad.length >= remainingGood.length) {
      const side = mode === "undercover" ? "undercover" : "imposter";
      setWinner(side);
      setWinReason("Deceivers reached parity with the innocent players!");
      soundEngine.play("defeat");
      setPhase("RESULTS");
      return;
    }

    setClueIndex(0);
    setPhase("CLUE_ROUND");
  };

  const handleLocalFinalGuess = (e) => {
    e.preventDefault();
    const correct = finalGuess.trim().toLowerCase() === secretWord.toLowerCase();
    if (correct) {
      setWinner("imposter");
      setWinReason(`Imposter guessed '${secretWord}' and stole the win!`);
    } else {
      setWinner("innocent");
      setWinReason(`Imposter guessed '${finalGuess.trim()}' — wrong! Secret word was '${secretWord}'.`);
    }
    soundEngine.play("victory");
    setPhase("RESULTS");
  };

  return (
    <AppShell>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-[#A78BFA] font-semibold flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5" />
              Same-Device Pass &amp; Play
            </p>
            <h1 className="font-display text-3xl font-bold mt-1">Local Party Mode</h1>
          </div>
          {phase !== "SETUP" && (
            <button
              type="button"
              onClick={() => setPhase("SETUP")}
              className="px-3.5 py-2 rounded-xl bg-[#1C192A] text-xs text-[#9993AA] hover:text-white cursor-pointer"
            >
              Reset Match
            </button>
          )}
        </div>

        {phase === "SETUP" && (
          <div className="rounded-3xl bg-[#14121F] border border-white/10 p-6 space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs uppercase tracking-wider text-[#9993AA] mb-2">
                  Game Mode
                </label>
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value)}
                  className="w-full px-4 py-3 rounded-2xl bg-[#1C192A] border border-white/10 text-sm"
                >
                  <option value="classic">Classic Imposter</option>
                  <option value="undercover">Undercover</option>
                  <option value="double_imposter">Double Imposter (5+ players)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs uppercase tracking-wider text-[#9993AA] mb-2">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-4 py-3 rounded-2xl bg-[#1C192A] border border-white/10 text-sm"
                >
                  {deckNames.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-3">
              <label className="block text-xs uppercase tracking-wider text-[#9993AA]">
                Players ({playerNames.length}/10)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={20}
                  value={newPlayerName}
                  onChange={(e) => setNewPlayerName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addName();
                    }
                  }}
                  placeholder="Add player name..."
                  className="flex-1 px-4 py-2.5 rounded-xl bg-[#1C192A] border border-white/10 text-sm"
                />
                <button
                  type="button"
                  onClick={addName}
                  className="px-4 py-2.5 rounded-xl bg-[#7C3AED] text-white text-sm font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Add
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {playerNames.map((name, idx) => (
                  <div
                    key={name}
                    className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#1C192A]"
                  >
                    <div className="flex items-center gap-2.5">
                      <PlayerAvatar avatarId={AVATAR_OPTIONS[idx % AVATAR_OPTIONS.length].id} size="sm" />
                      <span className="text-sm font-medium">{name}</span>
                    </div>
                    {playerNames.length > 2 && (
                      <button
                        type="button"
                        onClick={() => setPlayerNames(playerNames.filter((_, i) => i !== idx))}
                        className="text-[#9993AA] hover:text-[#FB7185] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={startLocalMatch}
              className="w-full py-4 rounded-2xl bg-gradient-to-r from-[#7C3AED] to-[#A78BFA] font-display font-bold text-white shadow-xl shadow-purple-900/40 cursor-pointer"
            >
              START PASS &amp; PLAY
            </button>
          </div>
        )}

        {phase === "PASS_REVEAL" && players[revealIndex] && (
          <div className="rounded-3xl bg-[#14121F] border border-[#A78BFA]/30 p-6 sm:p-8 text-center space-y-6">
            {shieldOpen ? (
              <div className="py-10 space-y-5">
                <div className="w-16 h-16 mx-auto rounded-2xl bg-[#7C3AED]/20 border border-[#A78BFA]/40 flex items-center justify-center text-[#A78BFA]">
                  <Eye className="w-8 h-8" />
                </div>
                <p className="text-xs uppercase tracking-[0.2em] text-[#9993AA]">
                  Player {revealIndex + 1} of {players.length}
                </p>
                <h2 className="font-display text-3xl font-bold">
                  Pass device to{" "}
                  <span className="text-[#A78BFA]">{players[revealIndex].name}</span>
                </h2>
                <p className="text-sm text-[#9993AA]">
                  Make sure no one else is looking at the screen.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.play("click");
                    setShieldOpen(false);
                  }}
                  className="px-8 py-4 rounded-2xl bg-gradient-to-r from-[#7C3AED] to-[#A78BFA] font-display font-bold text-white cursor-pointer"
                >
                  I am {players[revealIndex].name} — Show My Role
                </button>
              </div>
            ) : (
              <SecretRoleCard
                role={players[revealIndex].role}
                secretWord={players[revealIndex].word}
                playerName={players[revealIndex].name}
                defaultRevealed
                ackLabel={
                  revealIndex + 1 < players.length
                    ? "Hide Card & Pass to Next Player"
                    : "Hide Card & Start Clue Round"
                }
                onAcknowledge={handleNextReveal}
              />
            )}
          </div>
        )}

        {phase === "CLUE_ROUND" && alivePlayers[clueIndex] && (
          <div className="rounded-3xl bg-[#14121F] border border-white/10 p-6 sm:p-8 space-y-5">
            <h2 className="font-display text-2xl font-bold">
              {alivePlayers[clueIndex].name}&apos;s Clue
            </h2>
            <form onSubmit={handleLockClue} className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                required
                maxLength={60}
                value={clueInput}
                onChange={(e) => setClueInput(e.target.value)}
                placeholder="Enter a 1-2 word clue..."
                className="flex-1 px-4 py-3.5 rounded-2xl bg-[#1C192A] border border-white/10 text-[#F8F7FF]"
              />
              <button
                type="submit"
                className="px-6 py-3.5 rounded-2xl bg-gradient-to-r from-[#7C3AED] to-[#A78BFA] font-display font-semibold text-white cursor-pointer"
              >
                Lock Clue
              </button>
            </form>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
              {alivePlayers
                .filter((p) => p.clue)
                .map((p) => (
                  <div
                    key={p.id}
                    className="px-4 py-3 rounded-xl bg-[#1C192A] flex items-center justify-between"
                  >
                    <span className="text-sm text-[#9993AA]">{p.name}</span>
                    <span className="font-display font-semibold">&ldquo;{p.clue}&rdquo;</span>
                  </div>
                ))}
            </div>
          </div>
        )}

        {phase === "DISCUSSION" && (
          <div className="rounded-3xl bg-[#14121F] border border-white/10 p-6 sm:p-8 space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold">Table Discussion</h2>
              <span className="px-4 py-2 rounded-2xl bg-[#1C192A] font-display font-bold text-[#A78BFA]">
                {discussionSecs}s
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {alivePlayers.map((p) => (
                <div
                  key={p.id}
                  className="p-4 rounded-2xl bg-[#1C192A] border border-white/5 flex items-center justify-between"
                >
                  <div className="flex items-center gap-3">
                    <PlayerAvatar avatarId={p.avatar} size="sm" />
                    <span className="font-medium text-sm">{p.name}</span>
                  </div>
                  <span className="font-display font-semibold text-[#A78BFA]">
                    &ldquo;{p.clue}&rdquo;
                  </span>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={startVoting}
              className="w-full py-4 rounded-2xl bg-gradient-to-r from-[#FB7185] to-[#7C3AED] font-display font-bold text-white flex items-center justify-center gap-2 cursor-pointer"
            >
              <Vote className="w-5 h-5" />
              START SECRET VOTING
            </button>
          </div>
        )}

        {phase === "PASS_VOTE" && alivePlayers[voteIndex] && (
          <div className="rounded-3xl bg-[#14121F] border border-[#FB7185]/30 p-6 sm:p-8 space-y-6">
            {voteShield ? (
              <div className="py-10 text-center space-y-5">
                <h2 className="font-display text-2xl font-bold">
                  Pass device to{" "}
                  <span className="text-[#FB7185]">{alivePlayers[voteIndex].name}</span> to vote
                </h2>
                <button
                  type="button"
                  onClick={() => setVoteShield(false)}
                  className="px-8 py-3.5 rounded-2xl bg-[#7C3AED] font-display font-semibold text-white cursor-pointer"
                >
                  Ready to Vote Privately
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <h2 className="font-display text-xl font-bold">
                  {alivePlayers[voteIndex].name}, who is lying?
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {alivePlayers
                    .filter((p) => p.id !== alivePlayers[voteIndex].id)
                    .map((target) => (
                      <button
                        key={target.id}
                        type="button"
                        onClick={() => handleCastLocalVote(target.id)}
                        className="p-4 rounded-2xl bg-[#1C192A] border border-white/10 hover:border-[#FB7185] text-left flex items-center justify-between cursor-pointer"
                      >
                        <div className="flex items-center gap-3">
                          <PlayerAvatar avatarId={target.avatar} size="sm" />
                          <div>
                            <p className="font-display font-semibold">{target.name}</p>
                            <p className="text-xs text-[#9993AA]">Clue: &ldquo;{target.clue}&rdquo;</p>
                          </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-[#FB7185]" />
                      </button>
                    ))}
                </div>
              </div>
            )}
          </div>
        )}

        {phase === "ELIMINATION" && (
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="rounded-3xl bg-[#14121F] border border-[#FB7185]/35 p-8 text-center space-y-5"
          >
            {eliminatedPlayer ? (
              <>
                <Skull className="w-12 h-12 text-[#FB7185] mx-auto" />
                <h2 className="font-display text-3xl font-bold">
                  {eliminatedPlayer.name} was Eliminated!
                </h2>
                <p className="text-base text-[#9993AA]">
                  Their role was{" "}
                  <span className="font-display font-bold uppercase text-[#FB7185]">
                    {eliminatedPlayer.role}
                  </span>
                </p>
              </>
            ) : (
              <>
                <h2 className="font-display text-3xl font-bold">Vote Tied — Nobody Eliminated!</h2>
                <p className="text-sm text-[#9993AA]">Another clue round begins.</p>
              </>
            )}

            <button
              type="button"
              onClick={continueAfterElimination}
              className="px-8 py-3.5 rounded-2xl bg-gradient-to-r from-[#7C3AED] to-[#A78BFA] font-display font-bold text-white cursor-pointer"
            >
              Continue
            </button>
          </motion.div>
        )}

        {phase === "FINAL_GUESS" && (
          <div className="rounded-3xl bg-[#14121F] border border-[#FB7185]/40 p-8 text-center space-y-5">
            <h2 className="font-display text-2xl font-bold text-[#FB7185]">
              Imposter Caught — Final Word Guess!
            </h2>
            <p className="text-sm text-[#9993AA]">
              {eliminatedPlayer?.name}, type your single guess for the secret word:
            </p>
            <form onSubmit={handleLocalFinalGuess} className="space-y-4 max-w-sm mx-auto">
              <input
                type="text"
                required
                value={finalGuess}
                onChange={(e) => setFinalGuess(e.target.value)}
                placeholder="Secret word..."
                className="w-full px-4 py-3 rounded-2xl bg-[#1C192A] border border-[#FB7185]/40 text-center font-display text-lg"
              />
              <button
                type="submit"
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#FB7185] to-[#7C3AED] font-display font-bold text-white cursor-pointer"
              >
                Lock Final Guess
              </button>
            </form>
          </div>
        )}

        {phase === "RESULTS" && (
          <div className="rounded-3xl bg-[#14121F] border border-white/10 p-8 text-center space-y-6">
            <Trophy
              className={`w-12 h-12 mx-auto ${
                winner === "innocent" ? "text-[#4ADE80]" : "text-[#FB7185]"
              }`}
            />
            <h2
              className={`font-display text-3xl font-bold ${
                winner === "innocent" ? "text-[#4ADE80]" : "text-[#FB7185]"
              }`}
            >
              {winner === "innocent" ? "INNOCENTS WIN!" : `${winner.toUpperCase()} WINS!`}
            </h2>
            <p className="text-sm text-[#9993AA]">{winReason}</p>
            <p className="text-sm">
              Secret Word:{" "}
              <span className="font-display font-bold text-[#A78BFA]">{secretWord}</span>
              {undercoverWord && (
                <span className="ml-3">
                  • Undercover Word:{" "}
                  <span className="font-display font-bold text-amber-300">{undercoverWord}</span>
                </span>
              )}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
              {players.map((p) => (
                <div
                  key={p.id}
                  className="p-3.5 rounded-2xl bg-[#1C192A] flex items-center justify-between"
                >
                  <span className="font-medium text-sm">{p.name}</span>
                  <span
                    className={`text-xs font-bold uppercase flex items-center gap-1 ${
                      p.role === "innocent" ? "text-[#4ADE80]" : "text-[#FB7185]"
                    }`}
                  >
                    {p.role === "innocent" ? (
                      <ShieldCheck className="w-3.5 h-3.5" />
                    ) : (
                      <Skull className="w-3.5 h-3.5" />
                    )}
                    {p.role}
                  </span>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={startLocalMatch}
              className="px-8 py-3.5 rounded-2xl bg-gradient-to-r from-[#7C3AED] to-[#A78BFA] font-display font-bold text-white inline-flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Play Again
            </button>
          </div>
        )}
      </div>
    </AppShell>
  );
}
