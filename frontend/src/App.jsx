import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { MotionConfig } from "framer-motion";
import { useSettingsStore } from "./store/useSettingsStore";
import { HomePage } from "./pages/Home/HomePage";
import { CreateRoomPage } from "./pages/CreateRoom/CreateRoomPage";
import { JoinRoomPage } from "./pages/JoinRoom/JoinRoomPage";
import { LobbyPage } from "./pages/Lobby/LobbyPage";
import { GameArenaPage } from "./pages/Game/GameArenaPage";
import { ResultsPage } from "./pages/Results/ResultsPage";
import { LeaderboardPage } from "./pages/Leaderboard/LeaderboardPage";
import { SettingsPage } from "./pages/Settings/SettingsPage";
import { CategoriesPage } from "./pages/Categories/CategoriesPage";
import { LocalPassAndPlayPage } from "./pages/LocalPlay/LocalPassAndPlayPage";

export function App() {
  const reducedMotion = useSettingsStore((s) => s.reducedMotion);
  const animationsEnabled = useSettingsStore((s) => s.animationsEnabled);

  return (
    <MotionConfig reducedMotion={reducedMotion || !animationsEnabled ? "always" : "user"}>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/create" element={<CreateRoomPage />} />
          <Route path="/join" element={<JoinRoomPage />} />
          <Route path="/join/:roomCode" element={<JoinRoomPage />} />
          <Route path="/lobby/:roomCode" element={<LobbyPage />} />
          <Route path="/game/:roomCode" element={<GameArenaPage />} />
          <Route path="/results/:gameId" element={<ResultsPage />} />
          <Route path="/local" element={<LocalPassAndPlayPage />} />
          <Route path="/leaderboard" element={<LeaderboardPage />} />
          <Route path="/categories" element={<CategoriesPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </MotionConfig>
  );
}

export default App;
