# Test record, 6 December 2026

Everything here was run against the app on http://localhost:3000, in Microsoft Edge, at phone width (375 px) and desktop width (1366 px). Footage used: the FISU 2019 women's final highlights (CC BY 3.0, see `test-footage/CREDITS.md`), analysed once earlier with Gemini 3.6 Flash. These runs reuse that stored analysis and make no new video-analysis requests.

| File | What it checks | Result |
|---|---|---|
| `1-typecheck.txt` | TypeScript compiles | OK |
| `2-lint.txt` | ESLint | OK |
| `3-unit-tests.txt` | 17 tests: event validation, scoreboard checks, What Changed thresholds, the spoiler gate, stories, AI-wording checks | 17 pass |
| `4-demo-match-walkthrough.txt` | The simulated Falcons v Bulls match, every screen | all pass |
| `5-real-footage-results.txt` | Real footage: goal backed by the scoreboard, "Watch it" jumps the video | all pass |
| `6-real-footage-three-features.txt` | Match, My story and Catch me up on the same real video, plus the spoiler lock | 30 checks pass |

`screenshots/` holds the pictures from those runs (`375-` phone, `1366-` desktop).

## Pages, in the order a viewer meets them

1. **Home** (`*-1-home.png`). Tagline, headline, a phone preview whose score is hidden ("? ?") and whose cards rotate through What changed / Your story / Catch up. Buttons: open the demo match, analyse your own footage, catch up without spoilers.
2. **Follow** (`*-9-follow.png`, demo only). Choose a team and a player to follow, and what to lead with.
3. **Match** (`*-5-match.png`, demo). Score, a momentum timeline you can drag through the match, the What Changed card (before and after pitch maps, signals, "Why we think this"), your player and latest moments.
4. **Evidence** (`*-6-evidence.png`) and **quiet** (`*-7-quiet.png`). The evidence panel behind a claim, and the screen shown when the data does not support a claim.
5. **My story** (`*-8-story.png`, demo). One player's match: stats, wording, touch map, moment by moment, four chapters at full time.
6. **Catch me up** (`*-2-catchup.png`) and **recap** (`*-3-recap.png`). Pick a cutoff and a length; the recap holds nothing after the cutoff. `*-4-locked-match.png` is the match screen under the lock.
7. **Real footage** (`*-footage.png`). Uploaded video, scoreboard that follows the video position, event list with evidence and a status for each, What Changed ("No change to report" here, with the measured table).
8. **Real My story** (`*-real-story.png`). Same layout as the demo, fed by the real events: team or shirt number as read by the AI, never a name.
9. **Real recap** (`*-real-recap.png`) and **locked match** (`*-real-locked.png`). Cutoff 3:00: score 0-0, the 3:34 goal appears nowhere, and the video stops at 3:00.

## Not done

- API-Football: `SPORTS_API_KEY` could not be read from `.env.local` (the app's check returned "missing key"), so nothing from that service has been tested or used. See the session notes.
- No manually verified list of events exists yet for the clip, so event accuracy is checked only by spot-checking still frames.
