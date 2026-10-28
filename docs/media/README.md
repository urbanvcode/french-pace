# FrenchPrep cinematic tour

[Watch the 70-second MP4](frenchprep-feature-tour.mp4)

Real app interactions, moving close-ups and perspective animation connect the learning features. Kling 4.0 supplies the opening, listening detail, paper transition and closing. Real interface captures are composited onto the laptop screens; app text is never synthesized by the video model. The FrenchPrep logo is the only added on-screen wording: no presentation titles, captions, chapter labels, counters, progress bars or versions.

The existing original ElevenLabs score, transition effect and chime are reused. Music lowers during an eight-second French dialogue excerpt, adjusted to the player’s 0.95× playback speed. See [soundtrack provenance](audio/README.md) and [generated-footage provenance](footage/provenance.json).

## Internal scene guide

These names are production notes and do not appear as video overlays.

| Time | Action |
| :--- | :--- |
| 0:00 | Moving study-desk opening; real dashboard appears on the laptop |
| 0:04 | Move into the dashboard and its word of the day |
| 0:08 | Planner and daily programme |
| 0:11.5 | Headphone detail |
| 0:13 | Listening playback, animated speakers, waveform and transcript |
| 0:22.2 | Choose listening goals in the activity generator |
| 0:25 | Paper transition |
| 0:26 | Dictionary mini-card collection |
| 0:29.5 | Hover permettre, open contextual actions and select a phrase |
| 0:35.5 | Explore word-card examples and conjugation |
| 0:39 | Grammar in context |
| 0:42 | Reading activity |
| 0:45 | Assessment and review |
| 0:47.5 | Quiz feedback |
| 0:50.5 | Writing with Formules, Idées, Plan and Exemple |
| 0:57 | Saved writing feedback and corrections |
| 1:01 | News browsing |
| 1:05 | Moving study-desk closing and logo |

## Rebuilding the film

The tools in `scripts/media-tour/` use the existing Node/Playwright dependencies plus Python with OpenCV, NumPy, Pillow and imageio-ffmpeg. Segoe UI or DejaVu Sans supplies the wordmark font. Run from the repository root with the local app available at `http://127.0.0.1:3000` (override with `TOUR_BASE_URL`):

```powershell
node scripts/media-tour/capture.mjs
python scripts/media-tour/render.py --prepare
python scripts/media-tour/render.py
python scripts/media-tour/render.py --mix
python scripts/media-tour/verify.py tmp/cinematic-tour/final.mp4
```

Capture depends on the original local demonstration records, including saved listening, writing and assessment data. Those records are intentionally not bundled. A single scene can be recaptured with, for example, `node scripts/media-tour/capture.mjs listen`. Adjust the capture selectors/records and the timeline when using a different demo database.

Each raw capture contains a small magenta start marker in the sidebar. Preparation locates that marker in decoded frames, removes loading/pre-roll frames, and derives actual source lengths. Every final crop excludes the sidebar marker. Rendering reads a fixed frame timeline, uses reviewed laptop-screen tracks, and never plays/restarts browser videos. `timeline.json` holds durations and camera settings; `screen-tracks.json` holds corners for the selected generated shots. Changed source shots require reviewed tracks.

The renderer writes to ignored `tmp/cinematic-tour/`. Review the preview and transitions before replacing the published MP4 and poster. `tmp/tour-dialogue.wav` is the intentional eight-second excerpt from the existing saved listening audio; it must be prepared from that same recording when rebuilding on a clean checkout.

## Media and privacy

The screenshot gallery remains available for home, planning, listening, activities, word tools, grammar, comprehension, news, speaking and writing. The earlier gallery was captured from a production build; the revised film uses clean local captures with development indicators, footer versions and the personal queue hidden only during capture.

The quiz uses original seeded questions with an intercepted correction response, avoiding a saved promotional attempt. Other assessment and assistance panels show saved results. Curated screenshots, the poster, finished MP4, selected generated footage and the three original soundtrack assets are intentional repository media. Raw app recordings, alternate takes, source databases, private audio and credentials remain outside Git.
