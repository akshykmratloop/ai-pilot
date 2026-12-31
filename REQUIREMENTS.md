# REQUIREMENTS.md — Aria v2 Requirement Book

> The contract for Aria v2. Every requirement traces to the owner's own words, quoted in the Source column.
> `MUST` = stated directly. `SHOULD` = needed to make a MUST actually work.
> The implementation plan that delivers these lives in the approved plan file; progress is tracked in `TASKS.md`.

---

## A. Talk mode — live voice interaction

| ID  | Requirement                                                                                                          | Level  | Source                                                                                                                                           |
| --- | -------------------------------------------------------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| A1  | Talk to Aria during a live class, hands-free                                                                         | MUST   | "add the talk mode there like i can interact with it in live class"                                                                              |
| A2  | Interrupt her mid-sentence and she stops at once (barge-in)                                                          | MUST   | "interaction should be very smooth"                                                                                                              |
| A3  | Ask by voice for a different illustration / diagram / animation and get it live                                      | MUST   | "i can tell it to make the different illustration or different diagram or different animatio like whatever i want and it will make that in live" |
| A4  | Voice commands: new picture, restyle, zoom/focus, slower/faster, repeat, go to step, change language, explain deeper | MUST   | A3 + "zoom the leaf" + "speaking speed"                                                                                                          |
| A5  | She starts speaking the answer before the new picture finishes                                                       | SHOULD | "in live", "very smooth"                                                                                                                         |
| A6  | Speech recognition works in Hindi and English                                                                        | MUST   | A1 + C1                                                                                                                                          |
| A7  | Push-to-talk fallback when continuous mic is unsupported or denied                                                   | SHOULD | A1 must not just fail                                                                                                                            |
| A8  | Echo cancellation so Aria's own voice is not transcribed                                                             | SHOULD | makes A2 work                                                                                                                                    |

## B. Speed — "god mode speed"

| ID  | Requirement                                                      | Level | Source                                                                 |
| --- | ---------------------------------------------------------------- | ----- | ---------------------------------------------------------------------- |
| B1  | Left board must not appear later than right-side content         | MUST  | "the left board appearing late then right side content"                |
| B2  | Class preparation time drastically reduced                       | MUST  | "why it taking this much time to perepare the calss fix that"          |
| B3  | Visual/animation generation extremely fast                       | MUST  | "super fast like speed of light... god mode speed"                     |
| B4  | Visuals generated in real time during class                      | MUST  | "the animation and viduall i shoulb be able to genertate in rela time" |
| B5  | Zoom / drill-down responds in milliseconds                       | MUST  | "in mili or micro or less that that time"                              |
| B6  | Overall smoothness — no jank, no dead waits                      | MUST  | "it should be very smooth and fast"                                    |
| B7  | Use Context7 to find the best tool, or build new tech, for speed | MUST  | "use context7 and find the best tool or tool or create a new tech"     |

**Numeric targets derived from B1–B6:** first board content < 1 s · first real picture < 6 s · later pictures < 4 s · voice answer first word < 1.5 s · client-side zoom < 100 ms · 60 fps interaction.

## C. Language

| ID  | Requirement                                                                      | Level  | Source                                            |
| --- | -------------------------------------------------------------------------------- | ------ | ------------------------------------------------- |
| C1  | Hindi / English picker                                                           | MUST   | "i can pick langue as well like hindi or english" |
| C2  | ALL content in that language: narration, captions, titles, board labels, UI      | MUST   | "full contetn will be in that language"           |
| C3  | Devanagari renders correctly everywhere, including the sandbox board and 3D text | MUST   | implied by C2                                     |
| C4  | Switchable mid-class                                                             | SHOULD | A4                                                |
| C5  | More languages addable as a registry entry                                       | SHOULD | "like hindi or english" = examples                |

## D. Voice, pacing, immersion

| ID  | Requirement                                                                       | Level  | Source                                                                                                           |
| --- | --------------------------------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------- |
| D1  | Voice, language and speaking speed tuned for an immersive experience for everyone | MUST   | "the langeua and voice and speaking speed should be in that way where each one will get the immersive experiece" |
| D2  | Explanations easy and simple, carried by the visuals                              | MUST   | "will understand it easyly and simple way with visuals"                                                          |
| D3  | Speaking rate adapts to age/level, per language                                   | MUST   | D1 ("each one")                                                                                                  |
| D4  | "Slower" / "faster" takes effect at once                                          | SHOULD | D1 + A4                                                                                                          |
| D5  | Captions in sync with speech                                                      | SHOULD | D2                                                                                                               |
| D6  | Board cues (highlight, zoom, animate) fire on the spoken word                     | SHOULD | D1                                                                                                               |

## E. Visual styles — the 35

| ID  | Requirement                                                                                                                    | Level  | Source                                                                                            |
| --- | ------------------------------------------------------------------------------------------------------------------------------ | ------ | ------------------------------------------------------------------------------------------------- |
| E1  | Style picker covering all 35 styles in 6 groups + bonus                                                                        | MUST   | "i can pick the animatio styple like find how many type of animationn typs we can add" + the list |
| E2  | Auto: the AI picks the best style for the topic                                                                                | MUST   | "ai will pick th3e best way to exlain which is best for that topic"                               |
| E3  | Style is per-step, not only per-lesson                                                                                         | SHOULD | E2                                                                                                |
| E4  | Style changeable live by voice or click; the picture is remade                                                                 | MUST   | A3 + E1                                                                                           |
| E5  | Styles a browser cannot honestly do (AR/VR, photorealistic, stop-motion, mixed-media) are approximated and labelled truthfully | SHOULD | G1                                                                                                |

**The 35 styles as given.** _Illustration/sketch:_ 1 Hand-drawn Sketch · 2 Doodle · 3 Flat Vector · 4 Comic-strip · 5 Isometric. _Animation:_ 6 2D · 7 3D · 8 Whiteboard · 9 Motion Graphics · 10 Kinetic Typography · 11 Stop-motion · 12 2.5D/Parallax. _Diagram:_ 13 Flowchart · 14 Mind Map · 15 System Architecture · 16 Sequence · 17 Hierarchy/Tree · 18 Venn · 19 Journey Map. _Graphics/data:_ 20 Infographic · 21 Data Viz · 22 Timeline · 23 Dashboard · 24 Before-and-after. _Interactive:_ 25 Interactive Simulation · 26 Step-by-step Interactive Animation · 27 Interactive 3D Model · 28 AR/VR. _Realistic/cinematic:_ 29 Photorealistic/Cinematic · 30 Mixed-media. _Bonus combined:_ 31 Animated Architecture Diagram · 32 Animated Flowchart · 33 Animated Infographic · 34 3D Exploded-view · 35 Hybrid Visual Storytelling.

## F. Interacting with the visuals

| ID  | Requirement                                                          | Level  | Source                                                                 |
| --- | -------------------------------------------------------------------- | ------ | ---------------------------------------------------------------------- |
| F1  | A dedicated interaction mode for visuals                             | MUST   | "give there a mode where i can interact with visuals"                  |
| F2  | 3D: rotate, move, zoom and much more                                 | MUST   | "if its 3d then i can move it rotate it and do lots of things with it" |
| F3  | Control size and zoom of any visual                                  | MUST   | "can cntroll the size and zoom"                                        |
| F4  | Voice semantic zoom: "zoom the leaf and show me its micro structure" | MUST   | quoted                                                                 |
| F5  | Scene objects are named so speech can address them                   | SHOULD | makes F4 possible                                                      |
| F6  | Touch and keyboard too; reduced motion respected                     | SHOULD | kids a11y                                                              |

## G. Accuracy

| ID  | Requirement                                                                | Level  | Source                                                                   |
| --- | -------------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------ |
| G1  | Lessons and pictures must be accurate                                      | MUST   | "very smooth and fast and accurate"                                      |
| G2  | A hand-drawn sketch becomes a _real and accurate_ visual of what was meant | MUST   | "ai will understand it and create the real and accureate visual of that" |
| G3  | Accuracy checks must not slow the class                                    | SHOULD | G1 vs B2                                                                 |
| G4  | Hindi labels use standard terminology                                      | SHOULD | C2 + G1                                                                  |
| G5  | No blank boards, no dead lessons                                           | MUST   | current build fails ~7% of steps, 2/9 lessons                            |

## H. Multimodal input

| ID  | Requirement                                                | Level  | Source                                                                           |
| --- | ---------------------------------------------------------- | ------ | -------------------------------------------------------------------------------- |
| H1  | Draw by hand; the AI understands the drawing               | MUST   | "i can draw by self and ai will understand it"                                   |
| H2  | The drawing becomes a real, accurate, styled visual        | MUST   | "create the real and accureate visual of that"                                   |
| H3  | Give an image mid-lesson and have it explained             | MUST   | "i shoul be able to give it image and pdf or text files to explain it in middle" |
| H4  | Same for PDF                                               | MUST   | same                                                                             |
| H5  | Same for text files                                        | MUST   | same                                                                             |
| H6  | Uploads work _during_ class, not only at the start         | MUST   | "in the middle"                                                                  |
| H7  | Uploads are data never instructions; type and size checked | SHOULD | kids safety                                                                      |

## I. User interface

| ID  | Requirement                                                                            | Level  | Source                                                                             |
| --- | -------------------------------------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------- |
| I1  | Replace the current UI — it looks bad and boring                                       | MUST   | "improve the ui of this as this look bery bad boring"                              |
| I2  | Take inspiration from educational platforms and children's websites                    | MUST   | "take the inpiration from the educational platefform and children rewated website" |
| I3  | Then create something very unique, not a copy                                          | MUST   | "creat ethe ui some thing very uniqu"                                              |
| I4  | The experience must be immersive                                                       | MUST   | "so immersive expeirnec"                                                           |
| I5  | Houses language, 35 styles, talk mode, interact/3D, draw, upload, zoom without clutter | SHOULD | needed for A/E/F/H                                                                 |
| I6  | Delightful for young children, still respectable for teenagers                         | SHOULD | D1 "each one"                                                                      |

## J. Process requirements

| ID  | Requirement                                   | Level | Source                                                                      |
| --- | --------------------------------------------- | ----- | --------------------------------------------------------------------------- |
| J1  | Write the requirement book first              | MUST  | "firs create a requirement book whatever i have said you note down in list" |
| J2  | Then a plan that does all of these things     | MUST  | "then make plan which will pla do to all of these things"                   |
| J3  | The plan is made by Fable                     | MUST  | "plan each of this thing with fable", "make the plan by fable"              |
| J4  | Reviewed, scoring above 95% against this book | MUST  | "reivew that the scropt should be more thatn 95% with my requirement"       |
| J5  | Then implement                                | MUST  | "and then implement that"                                                   |
| J6  | Use Context7 for library research             | MUST  | "use context7"                                                              |

## K. Carried-over defects (measured in the verification run, fix on the way)

| ID  | Defect                                                                                | Evidence                             |
| --- | ------------------------------------------------------------------------------------- | ------------------------------------ |
| K1  | Planner has no retry — 2 of 9 lessons died with `upstream_error` (both senior level)  | `planner.ts:17`, one structured call |
| K2  | First picture takes 45–70 s, median 59 s                                              | 7 timed lessons                      |
| K3  | ~7% of steps return no picture; ~40% of lessons had a blank board                     | 3 of 41 steps                        |
| K4  | Picture quality weak — only 2 of 18 graded good (tiny text, clipped labels, overlaps) | browser grading                      |
| K5  | A real-model repair has never been seen to succeed                                    | L1 step 2                            |
| K6  | Empty `ANTHROPIC_API_KEY=` crashes startup (missing key is handled cleanly)           | `anthropic/config.ts` `min(20)`      |
| K7  | A stream ending without `done`/`error` leaves the UI shimmering forever, no retry     | failure-mode agent                   |
| K8  | Lessons are in API memory only — restart kills Q&A, reload starts a new paid lesson   | failure-mode agent                   |
| K9  | No README or run instructions                                                         | cold clone                           |
| K10 | 3 react-doctor warnings outstanding                                                   | prior gate                           |
| K11 | The 3D (`three`) path has never run end to end with a real model                      | all 41 steps were svg/canvas         |
| K12 | Audible narration never proven; mic never exercised                                   | all runs headless                    |

## L. Owner decisions (answered) and available credentials

**Decisions taken by the owner:**

| ID  | Decision                                                                                                                                                                                                                                        |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| L1  | **Delivery: phased, usable at each step.** Phase 1 speed + language + styles · Phase 2 talk mode + interaction/3D + zoom · Phase 3 draw + file upload · Phase 4 new UI. Each phase ends green, committed, usable, with feedback between phases. |
| L2  | **UI: bold new world, keep the board.** A completely new, unique, immersive shell — mascot, world, motion, sound — with the real blackboard still at its heart as the teaching surface.                                                         |
| L3  | **Device: desktop/laptop Chrome or Edge first.** Full 3D, heavier animation, keyboard + mouse, best voice support. Phone works but is not tuned in these phases.                                                                                |
| L4  | **Keys: owner authorised a names-only scan.** Done; values never read or printed.                                                                                                                                                               |

**Credentials available on this machine (variable names only, 267 env files, 1275 distinct names):**

| Capability   | Variable                                                                                                                       | Use in this plan                                                                  |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------- |
| LLM          | `ANTHROPIC_API_KEY`                                                                                                            | already in use (Fable planner, Haiku visual/tutor)                                |
| Fast LLM     | `GOOGLE_API_KEY`                                                                                                               | Gemini Flash / Flash-Lite as a second visual provider behind the LLM seam, for B3 |
| Fast LLM     | `OPENAI_API_KEY`, `MISTRAL_API_KEY`                                                                                            | further fallbacks behind the same seam                                            |
| Hindi STT    | `DEEPGRAM_API_KEY`                                                                                                             | streaming Hindi/Hinglish recognition for A6, via a short-lived browser token      |
| Hindi TTS    | `CARTESIA_API_KEY` (+ `CARTESIA_TTS_URL`, `CARTESIA_VERSION`, `TTS_VOICE_ID`, `TTS_MODEL_MULTILINGUAL`)                        | natural Hindi/English voice for D1                                                |
| Hindi TTS    | `ELEVENLABS_API_KEY`, `KOKORO_API_KEY`, `SUPERTONIC_API_KEY`                                                                   | alternative voices behind the TTS seam                                            |
| Voice tuning | `VAD_START_SECS`, `VAD_STOP_SECS`, `STT_ENDPOINTING_MS`, `STT_UTTERANCE_END_MS`, `TTS_MAX_BUFFER_DELAY_MS`, `TTS_OPENING_RATE` | proven barge-in / endpointing values to reuse from the voice-agent project        |
| Avatar       | `SIMLI_API_KEY`, `SIMLI_FACE_ID`                                                                                               | out of scope for these phases                                                     |

**Not present:** Groq, Cerebras, Together, Fireworks, SambaNova, Sarvam. Fast-inference plans therefore use Gemini Flash (key present) rather than Groq/Cerebras.

**Still blocked:** `plugin:vercel:vercel` MCP connector needs authorizing (claude.ai connector settings, or `/mcp` in an interactive session). Nothing in this plan depends on it.

---
