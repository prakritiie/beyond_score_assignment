# BeyondScore

**There's more to every match.** BeyondScore is a football match-intelligence app: it explains what changed in a match, tells each fan's own story of it, and catches late joiners up without spoilers.
It works on a built-in demo match and on real match footage that you upload.

## Demo

![BeyondScore demo: home, follow, match, My story, Catch me up and the spoiler lock](docs/demo.gif)

*A 33-second overview of the demo match, sped up. Home, follow a player, What Changed and the replay, My story, then Catch me up with the spoiler lock.*

### Full walkthrough video

<video src="https://github.com/prakritiie/beyond_score_assignment/raw/main/docs/walkthrough.mp4" poster="https://github.com/prakritiie/beyond_score_assignment/raw/main/docs/thumbnail.png" controls muted playsinline width="100%">
  Your browser cannot play this video. <a href="docs/walkthrough.mp4">Open the walkthrough video</a>.
</video>


*Walkthrough with captions (2 min 9 s), or [open the file directly](docs/walkthrough.mp4): home, following a team and a player, What Changed with its evidence, the replay, My story, Catch me up and the spoiler lock, then revealing the live match.*

## What fan problem are you solving?

The score tells a fan what happened, not why.

- **Fans miss the turning point.** A team starts to dominate and nothing on a scoreboard says when or why.
- **Fans follow people, not just teams.** Someone watching for one player gets a generic match report.
- **Fans who join late get spoiled.** Catching up usually means seeing the score or a headline first.

## How does your solution help?

Three features share one match and one set of events:

- **What Changed?** Compares two phases of a match and reports a change only when enough independent signals agree. It shows what was seen, an interpretation labelled as one, and the evidence. If the data is thin it says "No change to report" and shows what it measured.
- **Personal Match Story.** A chronological story for a team, or for a shirt number the AI could read, with stats and timestamps. It never invents a player's name or an event.
- **Spoiler-Free Catch-up.** A 30-second, 2-minute or detailed recap up to a minute the fan chooses. The cutoff is enforced on the server, so footage after it is never sent to the browser or to the AI model.

Every event is labelled as an AI observation, backed by the on-screen scoreboard, or checked by you, and any event can be played back from its timestamp.

## Which AI tools did you use?

- **Google Gemini, in the app:**
  - `gemini-3.6-flash` watches uploaded footage one minute at a time. It reads the scoreboard, logs events and notes where play is happening.
  - `gemini-3.5-flash-lite` words the stories and recaps from facts that plain code has already worked out. A checker rejects wording that adds numbers, names or guesses stated as fact, and the app falls back to written text.
- **Claude Code, to build it:** the app was developed with Claude Code (Anthropic) as the coding assistant.

No object tracking or football data API is used, so there are no player positions, possession figures or formations.

## How to run the app

Needs Node 22.18 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. The demo match works without any key.

For AI wording and for analysing your own footage, copy `.env.local.example` to `.env.local` and add a free Google AI Studio key:

```
GEMINI_API_KEY=your-key
```

To analyse footage, choose **Analyse your own footage** on the home page and upload an MP4, WebM or MOV of up to 25 minutes. The video is stored on your computer in `data/` and sent to Gemini, so use only footage you are allowed to use. This part needs a long-running Node server, so it does not work on serverless hosting such as Vercel; the demo match does.

Tests:

```bash
npm test                          # unit tests, including the spoiler gate
node scripts/flow-test.mjs        # demo match walk-through in Edge, with the app running
node scripts/real-flow-test.mjs   # all three features on one analysed video
```

A recorded run, with notes on every page, is in `test-records/`.
