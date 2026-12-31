import React, { useEffect, useState } from "react";
import { Award, Crown, Shield, Trophy } from "lucide-react";
import { AppShell } from "../../components/layout/AppShell";
import { PlayerAvatar } from "../../components/common/PlayerAvatar";
import { api } from "../../services/api/client";
import { useSettingsStore } from "../../store/useSettingsStore";

export function LeaderboardPage() {
  const { guestId } = useSettingsStore();
  const [entries, setEntries] = useState([]);
  const [myStats, setMyStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api.getLeaderboard().then((r) => setEntries(r.leaderboard)),
      api.getGuest(guestId).then((r) => {
        if (r.user && typeof r.user.statistics === "object") {
          setMyStats(r.user.statistics);
        }
      }),
    ])
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [guestId]);

  return (
    <AppShell>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-[#A78BFA] font-semibold">
            Hall of Deception
          </p>
          <h1 className="font-display text-3xl font-bold mt-1">Global Leaderboard</h1>
        </div>

        {myStats && (
          <div className="rounded-3xl bg-gradient-to-br from-[#1C192A] to-[#14121F] border border-[#A78BFA]/25 p-6">
            <div className="flex items-center gap-2 mb-4">
              <Shield className="w-4 h-4 text-[#A78BFA]" />
              <h2 className="font-display font-semibold text-base">Your Guest Career Stats</h2>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
              {[
                { label: "Points", val: myStats.total_points ?? 0 },
                { label: "Total Wins", val: myStats.total_wins ?? 0 },
                { label: "Matches", val: myStats.games_played ?? 0 },
                { label: "Innocent Wins", val: myStats.innocent_wins ?? 0 },
                { label: "Imposter Wins", val: myStats.imposter_wins ?? 0 },
                { label: "Correct Guesses", val: myStats.correct_guesses ?? 0 },
                { label: "MVPs", val: myStats.mvp_count ?? 0 },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-2xl bg-[#0B0A12]/60 border border-white/5 p-3 text-center"
                >
                  <p className="font-display text-xl font-bold text-[#F8F7FF]">{stat.val}</p>
                  <p className="text-[11px] text-[#9993AA] mt-0.5">{stat.label}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="rounded-3xl bg-[#14121F] border border-white/10 overflow-hidden">
          {loading ? (
            <div className="p-10 text-center text-sm text-[#9993AA]">Loading rankings...</div>
          ) : entries.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <Trophy className="w-8 h-8 text-[#A78BFA] mx-auto" />
              <p className="font-display font-semibold">No ranked matches yet</p>
              <p className="text-sm text-[#9993AA]">
                Complete an online match to claim the top spot!
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/5">
              {entries.map((entry, index) => (
                <div
                  key={entry.player_id}
                  className={`flex items-center justify-between px-5 py-4 ${
                    entry.player_id === guestId ? "bg-[#7C3AED]/10" : ""
                  }`}
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="w-8 text-center font-display font-bold text-base">
                      {index === 0 ? (
                        <Crown className="w-5 h-5 text-amber-400 mx-auto" />
                      ) : index === 1 ? (
                        <Award className="w-5 h-5 text-zinc-300 mx-auto" />
                      ) : index === 2 ? (
                        <Award className="w-5 h-5 text-amber-600 mx-auto" />
                      ) : (
                        <span className="text-[#9993AA]">#{index + 1}</span>
                      )}
                    </div>
                    <PlayerAvatar avatarId={entry.avatar} size="sm" />
                    <div className="min-w-0">
                      <p className="font-display font-semibold text-sm truncate">
                        {entry.username}
                        {entry.player_id === guestId && (
                          <span className="ml-2 text-[11px] text-[#A78BFA]">(You)</span>
                        )}
                      </p>
                      <p className="text-xs text-[#9993AA]">
                        {entry.total_wins} wins • {entry.games_played} played
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-display font-bold text-lg text-[#A78BFA]">
                      {entry.total_points}
                    </p>
                    <p className="text-[11px] uppercase tracking-wider text-[#9993AA]">pts</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
