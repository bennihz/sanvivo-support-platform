# Sanvivo Support-Plattform

1. Node ≥ 20.9 (`nvm use`), then `npm install && npm run dev` → http://localhost:3000
2. Optional: `cp .env.example .env` and set `OPENAI_API_KEY` — without it every ticket goes to the human queue.
3. `npm test` (unit tests) · `npm run typecheck` · `npm run check-openai` (probe available models).

Task: [CHALLENGE.md](CHALLENGE.md) · Agent spec: [CLAUDE.md](CLAUDE.md)
