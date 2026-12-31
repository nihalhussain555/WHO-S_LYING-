export const AVATAR_OPTIONS = [
  { id: "phantom", label: "Phantom", emoji: "🎭", gradient: "from-violet-600/40 to-indigo-900/60", ring: "ring-violet-400/50" },
  { id: "fox", label: "Sly Fox", emoji: "🦊", gradient: "from-amber-500/40 to-rose-900/60", ring: "ring-amber-400/50" },
  { id: "owl", label: "Night Owl", emoji: "🦉", gradient: "from-cyan-500/40 to-slate-900/60", ring: "ring-cyan-400/50" },
  { id: "raven", label: "Raven", emoji: "🐦‍⬛", gradient: "from-slate-500/40 to-purple-950/70", ring: "ring-purple-400/50" },
  { id: "viper", label: "Viper", emoji: "🐍", gradient: "from-emerald-500/40 to-teal-950/60", ring: "ring-emerald-400/50" },
  { id: "wolf", label: "Lone Wolf", emoji: "🐺", gradient: "from-indigo-500/40 to-slate-900/70", ring: "ring-indigo-400/50" },
  { id: "lynx", label: "Lynx", emoji: "🐆", gradient: "from-yellow-500/40 to-orange-950/60", ring: "ring-yellow-400/50" },
  { id: "specter", label: "Specter", emoji: "👻", gradient: "from-purple-500/40 to-fuchsia-950/60", ring: "ring-fuchsia-400/50" },
  { id: "cipher", label: "Cipher", emoji: "🕶️", gradient: "from-zinc-500/40 to-violet-950/60", ring: "ring-zinc-400/50" },
  { id: "nova", label: "Nova", emoji: "✨", gradient: "from-pink-500/40 to-violet-900/60", ring: "ring-pink-400/50" },
  { id: "ember", label: "Ember", emoji: "🔥", gradient: "from-rose-500/40 to-orange-950/60", ring: "ring-rose-400/50" },
  { id: "frost", label: "Frost", emoji: "❄️", gradient: "from-sky-500/40 to-blue-950/60", ring: "ring-sky-400/50" },
];

export function getAvatarMeta(id) {
  return AVATAR_OPTIONS.find((a) => a.id === id) || AVATAR_OPTIONS[0];
}
