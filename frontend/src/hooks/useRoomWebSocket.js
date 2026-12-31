import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../services/api/client";
import { RoomWebSocketClient } from "../services/websocket/roomSocket";
import { useGameStore } from "../store/useGameStore";
import { soundEngine } from "../utils/sound";

export function useRoomWebSocket(roomCode) {
  const navigate = useNavigate();
  const token = useGameStore((s) => s.token);
  const playerId = useGameStore((s) => s.playerId);
  const setRoom = useGameStore((s) => s.setRoom);
  const setGameState = useGameStore((s) => s.setGameState);
  const setWsStatus = useGameStore((s) => s.setWsStatus);
  const setTypingUser = useGameStore((s) => s.setTypingUser);
  const addReaction = useGameStore((s) => s.addReaction);
  const clearSession = useGameStore((s) => s.clearSession);

  const clientRef = useRef(null);
  const typingTimeoutsRef = useRef({});

  useEffect(() => {
    if (!roomCode || !token) return;
    const code = roomCode.toUpperCase();

    const syncGameState = async (gameId) => {
      try {
        const st = await api.getGameState(gameId, token);
        setGameState(st);
      } catch {
        // ignore transient fetch errors
      }
    };

    const handleEvent = (msg) => {
      const payload = msg.payload || {};

      if (msg.type === "state_sync") {
        setGameState(payload);
        return;
      }

      if (payload.room) {
        setRoom(payload.room);
      }

      switch (msg.type) {
        case "player_joined":
          soundEngine.play("join");
          break;
        case "player_left":
          if (payload.kicked && payload.player_id === playerId) {
            clearSession();
            navigate("/join");
            return;
          }
          break;
        case "room_updated":
          if (payload.closed) {
            clearSession();
            navigate("/");
            return;
          }
          break;
        case "game_started": {
          soundEngine.play("start");
          const gid = payload.game_id;
          if (gid) {
            syncGameState(gid).then(() => navigate(`/game/${code}`));
          }
          break;
        }
        case "game_restarted": {
          setGameState(null);
          navigate(`/lobby/${code}`);
          break;
        }
        case "role_revealed":
        case "clue_submitted":
        case "discussion_started":
        case "voting_started":
        case "player_voted":
        case "voting_completed":
        case "player_eliminated":
        case "final_guess_submitted":
        case "round_started":
        case "game_finished": {
          if (msg.type === "voting_started") soundEngine.play("voting");
          if (msg.type === "player_eliminated") soundEngine.play("eliminated");
          const gid =
            payload.game_id ||
            useGameStore.getState().gameState?.game_id ||
            useGameStore.getState().room?.active_game_id;
          if (gid) {
            syncGameState(gid);
          }
          break;
        }
        case "message_received": {
          const messageObj = payload.message;
          if (messageObj) {
            const current = useGameStore.getState().gameState;
            if (current) {
              const exists = current.messages.some(
                (m) => m.message_id === messageObj.message_id
              );
              if (!exists) {
                setGameState({
                  ...current,
                  messages: [...current.messages, messageObj],
                });
              }
            }
          }
          break;
        }
        case "typing_indicator": {
          const pid = payload.player_id;
          const uname = payload.username;
          const isTyping = Boolean(payload.is_typing);
          if (pid && pid !== playerId) {
            setTypingUser(pid, uname, isTyping);
            if (typingTimeoutsRef.current[pid]) {
              clearTimeout(typingTimeoutsRef.current[pid]);
            }
            if (isTyping) {
              typingTimeoutsRef.current[pid] = window.setTimeout(() => {
                setTypingUser(pid, uname, false);
              }, 3000);
            }
          }
          break;
        }
        case "emoji_reaction": {
          const uname = payload.username || "Player";
          const emoji = payload.emoji || "";
          if (emoji) addReaction(uname, emoji);
          break;
        }
      }
    };

    const client = new RoomWebSocketClient(code, token, handleEvent, setWsStatus);
    clientRef.current = client;
    client.connect();

    return () => {
      client.disconnect();
      clientRef.current = null;
      Object.values(typingTimeoutsRef.current).forEach((t) => clearTimeout(t));
    };
  }, [roomCode, token, playerId, setRoom, setGameState, setWsStatus, setTypingUser, addReaction, clearSession, navigate]);

  return {
    sendTyping: (isTyping) => clientRef.current?.sendTyping(isTyping),
    sendReaction: (emoji) => clientRef.current?.sendReaction(emoji),
  };
}
