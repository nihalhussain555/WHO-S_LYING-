const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");

export function getApiBaseUrl() {
  return API_BASE;
}

export function getWsBaseUrl() {
  const configured = (import.meta.env.VITE_WS_BASE_URL || "").replace(/\/$/, "");
  if (configured) return configured;
  if (API_BASE) {
    return API_BASE.replace(/^http/, "ws");
  }
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${proto}//${window.location.host}`;
}

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function request(path, options = {}, token = null) {
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const text = await res.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = {};
  }

  if (!res.ok) {
    const detail =
      typeof data.detail === "string"
        ? data.detail
        : `Request failed (${res.status})`;
    throw new ApiError(detail, res.status);
  }
  return data;
}

export const api = {
  health: () => request("/api/health"),

  upsertGuest: (guest_id, username, avatar) =>
    request("/api/users/guest", {
      method: "POST",
      body: JSON.stringify({ guest_id, username, avatar }),
    }),

  getGuest: (guest_id) => request(`/api/users/guest/${guest_id}`),

  createRoom: (payload) =>
    request("/api/rooms", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  joinRoom: (payload) =>
    request("/api/rooms/join", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getPublicRooms: () => request("/api/rooms/public"),

  getRoom: (roomCode) => request(`/api/rooms/${encodeURIComponent(roomCode)}`),

  updateSettings: (roomCode, settings, token) =>
    request(
      `/api/rooms/${encodeURIComponent(roomCode)}/settings`,
      { method: "PATCH", body: JSON.stringify(settings) },
      token
    ),

  updatePlayerProfile: (roomCode, payload, token) =>
    request(
      `/api/rooms/${encodeURIComponent(roomCode)}/player`,
      { method: "PATCH", body: JSON.stringify(payload) },
      token
    ),

  setReady: (roomCode, is_ready, token) =>
    request(
      `/api/rooms/${encodeURIComponent(roomCode)}/ready`,
      { method: "POST", body: JSON.stringify({ is_ready }) },
      token
    ),

  addAI: (roomCode, payload, token) =>
    request(
      `/api/rooms/${encodeURIComponent(roomCode)}/ai/add`,
      { method: "POST", body: JSON.stringify(payload) },
      token
    ),

  removePlayer: (roomCode, target_player_id, token) =>
    request(
      `/api/rooms/${encodeURIComponent(roomCode)}/players/remove`,
      { method: "POST", body: JSON.stringify({ target_player_id }) },
      token
    ),

  startGame: (roomCode, token) =>
    request(
      `/api/rooms/${encodeURIComponent(roomCode)}/start`,
      { method: "POST" },
      token
    ),

  playAgain: (roomCode, token) =>
    request(
      `/api/rooms/${encodeURIComponent(roomCode)}/play-again`,
      { method: "POST" },
      token
    ),

  returnToLobby: (roomCode, token) =>
    request(
      `/api/rooms/${encodeURIComponent(roomCode)}/return-lobby`,
      { method: "POST" },
      token
    ),

  leaveRoom: (roomCode, token) =>
    request(
      `/api/rooms/${encodeURIComponent(roomCode)}/leave`,
      { method: "POST" },
      token
    ),

  closeRoom: (roomCode, token) =>
    request(
      `/api/rooms/${encodeURIComponent(roomCode)}/close`,
      { method: "POST" },
      token
    ),

  getGameState: (gameId, token) =>
    request(`/api/games/${encodeURIComponent(gameId)}/state`, {}, token),

  ackRole: (gameId, token) =>
    request(
      `/api/games/${encodeURIComponent(gameId)}/ack-role`,
      { method: "POST" },
      token
    ),

  submitClue: (gameId, clue, token) =>
    request(
      `/api/games/${encodeURIComponent(gameId)}/clue`,
      { method: "POST", body: JSON.stringify({ clue }) },
      token
    ),

  sendChat: (gameId, message, token) =>
    request(
      `/api/games/${encodeURIComponent(gameId)}/chat`,
      { method: "POST", body: JSON.stringify({ message }) },
      token
    ),

  advanceVoting: (gameId, token) =>
    request(
      `/api/games/${encodeURIComponent(gameId)}/advance-voting`,
      { method: "POST" },
      token
    ),

  submitVote: (gameId, target_player_id, token) =>
    request(
      `/api/games/${encodeURIComponent(gameId)}/vote`,
      { method: "POST", body: JSON.stringify({ target_player_id }) },
      token
    ),

  submitFinalGuess: (gameId, guess, token) =>
    request(
      `/api/games/${encodeURIComponent(gameId)}/final-guess`,
      { method: "POST", body: JSON.stringify({ guess }) },
      token
    ),

  getResults: (gameId, token) =>
    request(`/api/games/${encodeURIComponent(gameId)}/results`, {}, token),

  getCategories: () => request("/api/categories"),

  createCategory: (payload) =>
    request("/api/categories", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getLeaderboard: () => request("/api/leaderboard"),
};
