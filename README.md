# מחוץ למפה · Off the Map

A mobile-first Hebrew (RTL) thinking game: you win by giving an answer the AI didn't predict. Every accepted answer becomes a card, opens a new question, and grows a shared tree.

- **Live:** https://off-the-map-ottoto.vercel.app
- **Stack:** Next.js (App Router) on Vercel, shared state in Vercel Blob (private), OpenAI for dealing predictions, judging answers and asking follow-up questions. Without OPENAI_API_KEY it runs in demo mode.
- **Env vars:** OPENAI_API_KEY, BLOB_READ_WRITE_TOKEN, optional BLOB_ACCESS (public|private, default private), optional OFF_THE_MAP_STORE=memory for local dev.

## Develop

    npm ci
    npm run dev
    npm test
    npm run build

## Docs and legacy

- docs/ describes the game rules and design.
- legacy/ holds the earlier single-page Claude-artifact version (Hebrew and English), its local runner and its Python points tests.

Code under MIT; rules, texts and design under CC BY 4.0.
