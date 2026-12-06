# BeyondScore

*There's more to every match.*

A concept app built around one question: **what changed in this match, why does it matter, and what should I watch next?** It has a simulated demo match and a way to analyse your own footage.

## What it does

- **What changed:** compares two phases of the match and reports a change only when at least 3 of 5 signals agree. Shows the evidence, a labelled interpretation and other possible readings.
- **My story:** follows one player through shots, chances made, cards and how deep they play. At full time it adds the match in four chapters.
- **Catch me up:** a recap up to a minute you choose, in three lengths. The spoiler lock then applies to the whole app until you reveal the live match.
- **Momentum timeline:** drag or replay the match and every screen follows.

## Run it

Needs Node 22.18 or newer.

```bash
npm install
npm run dev
```

AI wording is optional. Copy `.env.local.example` to `.env.local` and add a free Google AI Studio key. Without one, the app shows its own written text.

```bash
npm test                          # engine, spoiler lock and AI checks
node scripts/flow-test.mjs        # browser walk-through in Edge, with the app running
node scripts/make-match.mjs       # regenerate the match feed
```

## Real footage

"Analyse your own footage" on the homepage takes an MP4, WebM or MOV up to 25 minutes. It needs the Gemini key.

```
upload → stored in data/ → Gemini watches one minute at a time → validation → events, score check, phase comparison → UI
```

- Each request carries only that minute's slice of video, so nothing logged for a minute can come from later footage.
- `src/lib/real/analysis.ts` validates replies, drops replays, checks goals against the on-screen score and compares phases.
- `src/lib/real/server.ts` stores videos and runs the job. It needs one long-running Node server; it will not work on serverless hosting.
- Events are AI observations until the scoreboard backs them or you confirm them. You can remove wrong ones.
- No frame extraction tools or object tracking are used, so there are no player positions, distances, possession figures or formations.
- Player identity is not established from video. A shirt number the model reads is shown as unverified.
- My story and Catch me up still use the simulated match.

Free-tier limits are per project and day; check yours in Google AI Studio. Each minute of footage is at least one request.

## How the demo match works

```
simulated event feed → engine (plain code) → written text → optional Gemini rewording → checks → UI
```

- `src/lib/engine.ts` computes every number, headline and recap. It has no AI in it.
- `src/app/api/narrate` works out the facts on the server from events up to the requested minute, so the model never receives later ones.
- `src/lib/guard.ts` rejects AI text with new numbers, unfamiliar names, or an interpretation stated as fact.

## Limits

- The data is invented, and the second-half shift was designed into it. The engine's thresholds are untested on real matches.
- "Average position" means where a player's passes and shots happened. It is not tracking data, so off-ball movement is not described.
- Share of passes stands in for possession.
- The spoiler lock controls what is shown and what the AI sees. The whole feed is still in the browser bundle; a real product would send only permitted events from the server.
- The AI checks catch common mistakes, not every false statement.
- One sport, no accounts, no live data. Choices in the demo are not saved between visits.
- No user testing yet.

### One video, three features

After a video is analysed, the same stored result feeds **Match**, **My story** and **Catch me up**. A spoiler lock is enforced on the server: `GET /api/matches/<id>?upTo=<seconds>` and the narration route drop every minute that ends after the cutoff before anything is built or sent to the model. Check it with `node scripts/real-flow-test.mjs` while the app runs.
