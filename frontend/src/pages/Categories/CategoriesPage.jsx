import React, { useEffect, useState } from "react";
import { BookOpen, Plus, Sparkles } from "lucide-react";
import { AppShell } from "../../components/layout/AppShell";
import { api, ApiError } from "../../services/api/client";
import { soundEngine } from "../../utils/sound";

export function CategoriesPage() {
  const [categories, setCategories] = useState([]);
  const [name, setName] = useState("");
  const [wordsText, setWordsText] = useState("");
  const [pairsText, setPairsText] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [saving, setSaving] = useState(false);

  const load = () => {
    api
      .getCategories()
      .then((r) => setCategories(r.categories))
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    const words = wordsText
      .split(/[\n,]+/)
      .map((w) => w.trim())
      .filter(Boolean);

    const pairs = pairsText
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [normal, undercover] = line.split(/[:|-]/).map((s) => s.trim());
        return { normal: normal || "", undercover: undercover || "" };
      })
      .filter((p) => p.normal && p.undercover);

    if (words.length < 3) {
      setError("Add at least 3 words separated by commas or new lines.");
      return;
    }

    setSaving(true);
    try {
      await api.createCategory({ name: name.trim(), words, word_pairs: pairs });
      soundEngine.play("join");
      setSuccess(`Category '${name.trim()}' saved!`);
      setName("");
      setWordsText("");
      setPairsText("");
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to save category.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-[#A78BFA] font-semibold">
            Word Vault
          </p>
          <h1 className="font-display text-3xl font-bold mt-1">Categories &amp; Custom Decks</h1>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form
            onSubmit={handleCreate}
            className="lg:col-span-5 rounded-3xl bg-[#14121F] border border-[#A78BFA]/25 p-6 space-y-4"
          >
            <h2 className="font-display text-lg font-semibold flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#A78BFA]" />
              Create Custom Category
            </h2>

            <div>
              <label className="block text-xs uppercase tracking-wider text-[#9993AA] mb-1.5">
                Category Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Anime Classics"
                className="w-full px-4 py-2.5 rounded-xl bg-[#1C192A] border border-white/10 text-sm text-[#F8F7FF]"
              />
            </div>

            <div>
              <label className="block text-xs uppercase tracking-wider text-[#9993AA] mb-1.5">
                Secret Words (comma or newline separated)
              </label>
              <textarea
                rows={4}
                required
                value={wordsText}
                onChange={(e) => setWordsText(e.target.value)}
                placeholder="Naruto, Death Note, Attack on Titan, Spirited Away"
                className="w-full px-4 py-2.5 rounded-xl bg-[#1C192A] border border-white/10 text-sm text-[#F8F7FF]"
              />
            </div>

            <div>
              <label className="block text-xs uppercase tracking-wider text-[#9993AA] mb-1.5">
                Undercover Word Pairs (Optional, one per line: Normal : Undercover)
              </label>
              <textarea
                rows={3}
                value={pairsText}
                onChange={(e) => setPairsText(e.target.value)}
                placeholder="Naruto : Sasuke&#10;Batman : Iron Man"
                className="w-full px-4 py-2.5 rounded-xl bg-[#1C192A] border border-white/10 text-sm text-[#F8F7FF]"
              />
            </div>

            {error && (
              <p className="text-xs text-[#FB7185] bg-[#FB7185]/10 p-3 rounded-xl">{error}</p>
            )}
            {success && (
              <p className="text-xs text-[#4ADE80] bg-[#4ADE80]/10 p-3 rounded-xl">{success}</p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#7C3AED] to-[#A78BFA] font-display font-semibold text-sm text-white cursor-pointer disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Custom Deck"}
            </button>
          </form>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {categories.map((cat) => (
              <div
                key={cat.category_id}
                className="rounded-2xl bg-[#14121F] border border-white/10 p-5 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-semibold text-base flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-[#A78BFA]" />
                    {cat.name}
                  </h3>
                  <span
                    className={`text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full ${
                      cat.is_builtin
                        ? "bg-[#1C192A] text-[#9993AA]"
                        : "bg-[#7C3AED]/20 text-[#A78BFA]"
                    }`}
                  >
                    {cat.is_builtin ? "Built-in" : "Custom"}
                  </span>
                </div>
                <p className="text-xs text-[#9993AA]">
                  {cat.words.length} words • {cat.word_pairs?.length || 0} undercover pairs
                </p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {cat.words.slice(0, 6).map((w) => (
                    <span
                      key={w}
                      className="text-[11px] px-2 py-0.5 rounded-lg bg-[#1C192A] text-[#F8F7FF]/80"
                    >
                      {w}
                    </span>
                  ))}
                  {cat.words.length > 6 && (
                    <span className="text-[11px] px-2 py-0.5 text-[#9993AA] flex items-center gap-0.5">
                      <Sparkles className="w-3 h-3" />+{cat.words.length - 6} more
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
