# ChessCoach AI

A browser-based chess training app that pairs Stockfish (WASM) with a streaming LLM coach. You play against Stockfish; after each move pair, the coach explains what happened — citing concrete features of the position (king safety, hanging pieces, forks, pins, pawn structure) instead of generic platitudes.

## Stack

- **Vue 3** + **TypeScript** + **Vite**
- **chess.js** for game state and move legality
- **Stockfish 18 (WASM)** in a Web Worker for evaluation
- **Gemini 2.5 Flash Lite** via raw SSE for streaming coach commentary
- Custom position-analysis module (king safety, pawn structure, development, fork/pin/hanging detection) that grounds every prompt

## Architecture in one paragraph

The board is rendered client-side; chess.js validates user moves. After each user move, Stockfish evaluates the position and the engine module classifies the move (best / good / inaccuracy / mistake / blunder) using eval delta plus a structured snapshot of the resulting position. Stockfish then plays its bestmove. Both moves, both classifications, and the position snapshot are passed to the coach, which streams a single combined comment via Gemini. There is no backend — everything runs in the browser.

## Setup

```bash
npm install   # also copies Stockfish WASM from node_modules into public/stockfish/
cp .env.example .env.local
# edit .env.local and add your Gemini API key
npm run dev
```

Get a Gemini API key at [Google AI Studio](https://aistudio.google.com/app/apikey).

## Scripts

- `npm run dev` — start the Vite dev server
- `npm run build` — type-check and build for production
- `npm run preview` — preview the production build

## Notes

- API keys are read from `VITE_GEMINI_API_KEY` at build time. `.env` and `.env.local` are gitignored. Use `.env.example` as the template.
- The coach is a commentator, not a player. Stockfish chooses every move; the LLM only explains them.
