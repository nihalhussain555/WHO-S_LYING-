import { create } from "zustand";
import { persist } from "zustand/middleware";

function generateClientGuestId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return `guest_${crypto.randomUUID().replace(/-/g, "").slice(0, 18)}`;
  }
  return `guest_${Math.random().toString(36).slice(2, 14)}`;
}

export const useSettingsStore = create(
  persist(
    (set) => ({
      soundEnabled: true,
      musicEnabled: false,
      volume: 0.65,
      animationsEnabled: true,
      reducedMotion: false,
      darkTheme: true,
      language: "en",
      notificationsEnabled: true,
      guestId: generateClientGuestId(),
      preferredUsername: "",
      preferredAvatar: "phantom",
      setSetting: (key, value) => set({ [key]: value }),
    }),
    {
      name: "whos-lying-settings-v1",
    }
  )
);
