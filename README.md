# RoboChess Tycoon

A retro robotics-lab idle game prototype built with React, TypeScript, Vite, Tailwind CSS, and chess.js.

## Run locally

```sh
npm install
npm run dev
```

Run `npm run build` for a type-checked production build and `npm run lint` for Oxlint.

## GitHub Pages

The `Deploy to GitHub Pages` workflow builds the site on every push to `main` and on manual dispatch. The Vite base path is configured for the `robochess-tycoon` repository name. Set the repository's Pages source to **GitHub Actions** if it is not already enabled.

## How to play

- Let UNIT-01 train automatically, or switch to 5× / 20× speed and Turbo Batch.
- Choose a sparring opponent to change the difficulty and Compute Credit payout.
- Buy Logic Chips, install up to the available memory slots, and reorder the priority stack. Each turn evaluates rules from top to bottom before falling back to a random legal move.
- Use **Play as White/Black** and **Play vs Your AI** to pause idle farming and test the current rule stack yourself.
- Inspect finished PGNs from the Match Log. Training records, stats, credits, unlocked chips, and memory capacity are saved locally.
- Open **Save** for a compressed Base64 save string, text import, a downloadable JSON backup, or a full reset.
- Offline training rewards resume from the last save timestamp, capped at eight hours.

## Project modules

- `src/ruleEngine.ts` — purchasable chips and legal-move priority evaluation.
- `src/opponents.ts` — training ladder and opponent move strategies.
- `src/saveManager.ts` — local save validation, compressed exports, and offline progress.
- `src/soundEffects.ts` — synthesized Web Audio feedback.
