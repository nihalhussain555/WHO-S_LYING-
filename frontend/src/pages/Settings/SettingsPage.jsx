import React from "react";
import { Bell, Globe, Moon, Music, Sparkles, Volume2 } from "lucide-react";
import { AppShell } from "../../components/layout/AppShell";
import { useSettingsStore } from "../../store/useSettingsStore";
import { soundEngine } from "../../utils/sound";

export function SettingsPage() {
  const settings = useSettingsStore();

  const toggleMusic = (enabled) => {
    settings.setSetting("musicEnabled", enabled);
    soundEngine.syncAmbientMusic();
  };

  return (
    <AppShell>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-[#A78BFA] font-semibold">
            Preferences
          </p>
          <h1 className="font-display text-3xl font-bold mt-1">Game Settings</h1>
          <p className="text-sm text-[#9993AA] mt-1">
            Audio, motion, and interface settings are saved automatically on this device.
          </p>
        </div>

        <div className="rounded-3xl bg-[#14121F] border border-white/10 p-6 space-y-5">
          <h2 className="font-display text-lg font-semibold flex items-center gap-2">
            <Volume2 className="w-4 h-4 text-[#A78BFA]" />
            Audio &amp; Atmosphere
          </h2>

          <div className="flex items-center justify-between py-2">
            <div>
              <p className="text-sm font-medium">Sound Effects</p>
              <p className="text-xs text-[#9993AA]">Clicks, card flips, countdown ticks, reveals</p>
            </div>
            <input
              type="checkbox"
              checked={settings.soundEnabled}
              onChange={(e) => {
                settings.setSetting("soundEnabled", e.target.checked);
                if (e.target.checked) soundEngine.play("click");
              }}
              className="w-5 h-5 accent-[#A78BFA] cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between py-2 border-t border-white/5">
            <div>
              <p className="text-sm font-medium flex items-center gap-2">
                <Music className="w-4 h-4 text-[#A78BFA]" />
                Ambient Suspense Music
              </p>
              <p className="text-xs text-[#9993AA]">Subtle dark ambient synth drone</p>
            </div>
            <input
              type="checkbox"
              checked={settings.musicEnabled}
              onChange={(e) => toggleMusic(e.target.checked)}
              className="w-5 h-5 accent-[#A78BFA] cursor-pointer"
            />
          </div>

          <div className="pt-2 border-t border-white/5">
            <div className="flex justify-between text-sm mb-2">
              <span>Master Volume</span>
              <span className="text-[#A78BFA] font-semibold">
                {Math.round(settings.volume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.volume}
              onChange={(e) => {
                settings.setSetting("volume", Number(e.target.value));
                soundEngine.syncAmbientMusic();
              }}
              className="w-full accent-[#A78BFA]"
            />
          </div>
        </div>

        <div className="rounded-3xl bg-[#14121F] border border-white/10 p-6 space-y-5">
          <h2 className="font-display text-lg font-semibold flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#A78BFA]" />
            Visuals &amp; Accessibility
          </h2>

          <div className="flex items-center justify-between py-2">
            <div>
              <p className="text-sm font-medium">Card &amp; UI Animations</p>
              <p className="text-xs text-[#9993AA]">Smooth transitions and card flips</p>
            </div>
            <input
              type="checkbox"
              checked={settings.animationsEnabled}
              onChange={(e) => settings.setSetting("animationsEnabled", e.target.checked)}
              className="w-5 h-5 accent-[#A78BFA] cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between py-2 border-t border-white/5">
            <div>
              <p className="text-sm font-medium">Reduced Motion</p>
              <p className="text-xs text-[#9993AA]">Minimize motion effects for comfort</p>
            </div>
            <input
              type="checkbox"
              checked={settings.reducedMotion}
              onChange={(e) => settings.setSetting("reducedMotion", e.target.checked)}
              className="w-5 h-5 accent-[#A78BFA] cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between py-2 border-t border-white/5">
            <div>
              <p className="text-sm font-medium flex items-center gap-2">
                <Moon className="w-4 h-4 text-[#A78BFA]" />
                Midnight Dark Theme
              </p>
              <p className="text-xs text-[#9993AA]">High-contrast mysterious dark palette</p>
            </div>
            <input
              type="checkbox"
              checked={settings.darkTheme}
              onChange={(e) => settings.setSetting("darkTheme", e.target.checked)}
              className="w-5 h-5 accent-[#A78BFA] cursor-pointer"
            />
          </div>
        </div>

        <div className="rounded-3xl bg-[#14121F] border border-white/10 p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-[#A78BFA]" />
              <span className="text-sm font-medium">Language</span>
            </div>
            <select
              value={settings.language}
              onChange={(e) => settings.setSetting("language", e.target.value)}
              className="px-3.5 py-2 rounded-xl bg-[#1C192A] border border-white/10 text-sm"
            >
              <option value="en">English</option>
              <option value="es">Español (UI)</option>
              <option value="fr">Français (UI)</option>
            </select>
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-white/5">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#A78BFA]" />
              <div>
                <p className="text-sm font-medium">Turn &amp; Phase Alerts</p>
                <p className="text-xs text-[#9993AA]">Highlight urgent voting and turn cues</p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.notificationsEnabled}
              onChange={(e) => settings.setSetting("notificationsEnabled", e.target.checked)}
              className="w-5 h-5 accent-[#A78BFA] cursor-pointer"
            />
          </div>
        </div>
      </div>
    </AppShell>
  );
}
