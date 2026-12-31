import { create } from "zustand";
import { persist } from "zustand/middleware";

export const useGameStore = create(
  persist(
    (set) => ({
      roomCode: null,
      playerId: null,
      token: null,
      room: null,
      gameState: null,
      wsStatus: "disconnected",
      typingUsers: {},
      reactions: [],
      setSession: (roomCode, playerId, token, room) =>
        set({ roomCode: roomCode.toUpperCase(), playerId, token, room }),
      setRoom: (room) => set({ room }),
      setGameState: (gameState) => set({ gameState }),
      setWsStatus: (wsStatus) => set({ wsStatus }),
      setTypingUser: (playerId, username, isTyping) =>
        set((state) => {
          const next = { ...state.typingUsers };
          if (isTyping) {
            next[playerId] = username;
          } else {
            delete next[playerId];
          }
          return { typingUsers: next };
        }),
      addReaction: (username, emoji) =>
        set((state) => {
          const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          const next = [...state.reactions.slice(-7), { id, username, emoji }];
          return { reactions: next };
        }),
      clearSession: () =>
        set({
          roomCode: null,
          playerId: null,
          token: null,
          room: null,
          gameState: null,
          wsStatus: "disconnected",
          typingUsers: {},
          reactions: [],
        }),
    }),
    {
      name: "whos-lying-session-v1",
      partialize: (state) => ({
        roomCode: state.roomCode,
        playerId: state.playerId,
        token: state.token,
      }),
    }
  )
);
