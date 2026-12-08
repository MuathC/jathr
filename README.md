# Jathr · Explain once

Telethon 2026 prototype (Track 02, Challenge 2.1): a three-layer AI system that fixes a telecom complaint, or routes it to exactly the right owner, so the customer explains the problem once.

- **Layer 1, Detect:** if-statements flag lines that suddenly go silent; an agent tries a remote fix on flagged lines only.
- **Layer 2, Talk:** one mini agent on WhatsApp and calls, in Saudi Arabic, starting from the shared case record.
- **Layer 3, Route:** Jev (TypeSafe System One) picks the owner, urgency and field visit, then raises the ticket.

## Run

```bash
npm install
npm run set-key   # asks for your OpenAI key, saves it to .env (git-ignored)
npm run dev       # web on :5173, API on :3001
```

Production is one Docker image on port 3000 (`server/index.mjs` serves the app and the API). Set `OPENAI_API_KEY` on the container. Optional: `AGENT_MODEL`, `STT_MODEL`, `TTS_MODEL`, `TTS_VOICE`, `ROUTE_MODEL`.

## Pages

| Route | What it shows |
| --- | --- |
| `#/` | The site: what Jathr does, a live call you take as the customer (real speech-to-text → agent → voice, routed by Jev), and how it works |
| `#/track/<ticket>` | The customer's case tracker, linked from the WhatsApp update after a call |

During a call you can just talk (it hears when you stop), hold the button or Space to talk in a noisy room (holding also cuts the assistant off), or type.
