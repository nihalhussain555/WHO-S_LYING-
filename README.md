# WHO'S LYING? — Multiplayer Social Deduction Game

**Tagline:** *TRUST NO ONE. FIND THE LIAR.*

A full-stack, real-time multiplayer social deduction party game built with **React + Vite + Tailwind CSS + Framer Motion + Zustand** and **FastAPI + WebSockets + MongoDB (Motor)**.

---

## Implemented Features

- **Server-Authoritative Game Engine (`backend/app/services/game_service.py`)**:
  - Full state machine (`ROLE_REVEAL` → `CLUE_SUBMISSION` → `DISCUSSION` → `VOTING` → `VOTE_RESULT` / `FINAL_GUESS` → `GAME_OVER`).
  - Cryptographically secure server-side role assignment (`secrets.SystemRandom`), room-scoped JWT session tokens, and strict role privacy (imposters never receive the secret word; clients never receive other players' roles).
  - Backend-managed UTC deadlines with atomic phase transition locks.
- **All 6 Game Modes**:
  - **Classic Imposter**: Innocents share a secret word; Imposter improvises and gets a final guess if eliminated.
  - **Undercover**: Undercover players receive a closely related alternate word (e.g. *Cat* vs *Tiger*).
  - **Double Imposter**: Two imposters coordinate in secret.
  - **AI Players**: 6 distinct AI personalities (*The Detective*, *The Confident One*, *The Quiet One*, *The Funny One*, *The Bluffer*, *The Random One*) with optional OpenAI/Gemini/Groq LLM integration and a zero-key rule-based fallback.
  - **Custom Categories**: 12 built-in decks + Random + MongoDB-persisted custom categories with word pair validation.
  - **Timed Challenge**: Fast timers + bonus points for correct identifications.
- **Real-Time Multiplayer & Reconnection**:
  - Room-isolated FastAPI WebSockets (`/ws/rooms/{room_code}`) with token authentication, typing indicators, emoji reactions, reconnection state restoration, host disconnect grace period & host migration, and MongoDB-backed cross-worker event polling.
- **Same-Device Pass & Play (`/local`)**:
  - Privacy-shielded local mode for 2–10 friends sharing one device.
- **Scoring & Leaderboards**:
  - Idempotent per-event scoring (+100 identify imposter, +25 innocent survives, +50 imposter survives vote, +150 imposter word guess, +150 undercover wins, +50 correct final vote), MVP tracking, guest career statistics, and global leaderboard.
- **Audio, Settings & PWA**:
  - Web Audio API synthesized sound effects + optional ambient pad, mute/volume/reduced-motion/language settings, `manifest.webmanifest`, service worker, and offline fallback page.

---

## Local Development Setup

### Prerequisites
- Python 3.11+
- Node.js 20+
- MongoDB running locally on `mongodb://localhost:27017` (or a MongoDB Atlas connection string)

### 1. Backend Setup
```bash
cd backend
cp .env.example .env
pip install -r requirements.txt
python run.py
```

### 2. Frontend Setup
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```
Open `http://localhost:5173`. Vite proxies `/api` and `/ws` to `http://localhost:8000` automatically during local development.

---

## Running Tests

### Backend Automated Suite (pytest)
```bash
cd backend
python -m pytest -v
```

### Frontend Production Build
```bash
cd frontend
npm run build
```

---

## Deployment Guide

### 1. Database — MongoDB Atlas
1. Create a free M0 cluster in MongoDB Atlas.
2. Create a database user and allow network access (`0.0.0.0/0` for Render, or Render's outbound IPs).
3. Copy your `mongodb+srv://...` URI. Database name: `whos_lying`.

### 2. Backend — Render
1. Push this repository to GitHub.
2. In Render, create a new **Blueprint** (using `render.yaml`) or **Web Service**:
   - Root Directory: `backend`
   - Build Command: `pip install -r requirements.txt`
   - Start Command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
3. Set Environment Variables on Render:
   - `MONGODB_URL` = your MongoDB Atlas URI
   - `DATABASE_NAME` = `whos_lying`
   - `CORS_ORIGINS` = `https://your-vercel-app.vercel.app`
   - `SECRET_KEY` = strong random secret
   - `AI_PROVIDER` = `fallback` (or `openai` / `gemini` / `groq`)
   - `AI_API_KEY` = optional provider key

### 3. Frontend — Vercel
1. Import the repository into Vercel and set Root Directory to `frontend`.
2. Set Environment Variables in Vercel:
   - `VITE_API_BASE_URL` = `https://your-render-service.onrender.com`
   - `VITE_WS_BASE_URL` = `wss://your-render-service.onrender.com`
3. Deploy! `frontend/vercel.json` handles client-side React Router rewrites.
