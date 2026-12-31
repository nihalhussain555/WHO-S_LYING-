import { getWsBaseUrl } from "../api/client";

export class RoomWebSocketClient {
  constructor(roomCode, token, onEvent, onStatus) {
    this.ws = null;
    this.roomCode = roomCode.toUpperCase();
    this.token = token;
    this.onEvent = onEvent;
    this.onStatus = onStatus;
    this.shouldReconnect = true;
    this.reconnectTimer = null;
    this.pingTimer = null;
    this.backoffMs = 800;
    this.seenIds = new Set();
  }

  connect() {
    this.shouldReconnect = true;
    this.openSocket();
  }

  openSocket() {
    if (!this.shouldReconnect) return;
    this.onStatus("connecting");
    const url = `${getWsBaseUrl()}/ws/rooms/${encodeURIComponent(
      this.roomCode
    )}?token=${encodeURIComponent(this.token)}`;

    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      this.backoffMs = 800;
      this.onStatus("connected");
      this.startPing();
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === "pong") return;
        if (msg.event_id) {
          if (this.seenIds.has(msg.event_id)) return;
          this.seenIds.add(msg.event_id);
          if (this.seenIds.size > 1500) this.seenIds.clear();
        }
        this.onEvent(msg);
      } catch {
        // ignore malformed packets
      }
    };

    ws.onclose = (ev) => {
      this.stopPing();
      this.onStatus("disconnected");
      if (ev.code === 1008) {
        this.shouldReconnect = false;
        return;
      }
      if (this.shouldReconnect) {
        const delay = this.backoffMs;
        this.backoffMs = Math.min(8000, this.backoffMs * 1.6);
        this.reconnectTimer = window.setTimeout(() => this.openSocket(), delay);
      }
    };

    ws.onerror = () => {};
  }

  startPing() {
    this.stopPing();
    this.pingTimer = window.setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: "ping" }));
      }
    }, 15000);
  }

  stopPing() {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  sendTyping(isTyping) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: "typing", is_typing: isTyping }));
    }
  }

  sendReaction(emoji) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: "reaction", emoji }));
    }
  }

  disconnect() {
    this.shouldReconnect = false;
    this.stopPing();
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}
