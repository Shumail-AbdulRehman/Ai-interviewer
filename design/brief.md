# Design brief — AI Viva (written 2026-12-10)

## The product
A university oral-assessment tool. A professor uploads an assignment PDF and picks a date range — nothing else.
The system builds the assessment itself, gives every student a personal interview slot, runs a 5–10 minute
spoken viva (Urdu / English / mixed) and hands the professor a finished gradebook: a score out of 10 per student,
and for each student exactly which answers were wrong, which concepts were not understood, and why.

**The one job:** a professor opens the results and, within seconds, knows who understands the assignment, who
doesn't, and on what — and trusts it enough to put the mark in the register (they may override any score).

**Users:**
- Professors / teachers — busy, desktop, skeptical of AI grading. The results must show evidence (the student's own words) next to every judgment.
- Students — often on a laptop, nervous, being examined. The interview screen must feel calm, clear and fair.

## Screens to design (these set the visual language)
1. **Create assignment** (teacher) — title, PDF upload, date range (+ optional daily hours). One screen, one primary action. Shows "what happens next" (AI builds questions → students get slots → you get results).
2. **Assignment results / gradebook** (teacher) — every student: slot time, status (scheduled / in progress / done / missed), score /10, weakest concept; sort and filter; class-level summary of the most-missed concepts.
3. **Student report** (teacher) — score /10 (editable override with reason), per-concept verdict (understood / partial / not understood) with *why*, each wrong answer quoted from the transcript with the question asked and what was wrong, full transcript (may contain Urdu script RTL and Roman Urdu).
4. **My interview** (student) — assigned slot with countdown, join window state (too early / open / missed), mic + speaker check.
5. **Live interview** (student) — the voice conversation: who is speaking (AI speaking / listening / you're speaking / thinking), current question text, live transcript of what they say, time remaining, "finish answer" control, connection state. Must stay legible in under-1-second state changes.
6. **Assignment plan (optional view)** (teacher) — read-only by default, the AI's concepts and sample questions, with an "edit" affordance. Secondary; teachers never need it.

## Stack constraints
React 19 + Vite + Tailwind CSS 4. Screens will be **rebuilt as React components** from the prototype; prototypes are plain HTML/CSS/JS, open from disk. No component library assumed (the app has some shadcn-style primitives). Must support an Urdu (Nastaliq/Naskh — Noto Sans Arabic is already installed) font for RTL transcript text.

## Brand input
**Open** — no existing brand constraint. The pipeline decides the look for the whole app.

## Quality bar (user requirement, verbatim intent)
"make sure the design is very good UI/UX and doesn't look AI generated … looks professional."
This is a hard acceptance criterion at v3 approval.

## Anti-goals — it must NOT look like
- A generic AI-generated SaaS template: purple/indigo gradients, glassmorphism, glowing blobs, sparkle ✨ icons, "AI-powered" badges.
- Inter/system-font-everything with identical rounded cards in a 3-column grid; card-in-card nesting.
- Emoji as icons; gradient text; decorative hero illustrations; dashboard "KPI tile" walls with meaningless sparklines.
- Grey-on-grey low contrast; pill buttons everywhere; centred-everything layouts.
- Childish/gamified (no confetti, no mascots) — this is academic assessment.
- Anything that makes a student feel surveilled (no webcam-style framing, no red recording dot as the main visual).

## It should feel like
An academic instrument made by people who care: editorial clarity, confident typography, dense-but-calm data for teachers, quiet focus for students. Professional enough for a university registrar.

## Revision 2026-12-10 (user feedback on the "ledger" direction)
User: "I don't like the design, it's too white, plus what the hell is that font, the design is so simple, I want something good and use good colors, it's very basic design, I want completely new good UI and UX."
Chosen direction (AskUserQuestion): **Midnight studio (dark)** — premium dark pro-tool look. Deep navy background, warm amber
buttons and highlights, teal = understood, coral = wrong. Fonts: Clash Display headings, General Sans text.
These are now fixed inputs for v1–v3. The rejected ledger design is kept in `_rejected/`.

## Revision 2 (2026-12-10): Midnight studio rejected
User: "I don't like the design, it's too dark plus it has a lot of colors. I want you to think like a product designer:
how would you design the UI of this, also making sure the UX is good."
Combined with revision 1 ("too white", disliked the serif/Satoshi pairing, "too simple"), the constraints are:
- Light, but not stark white: tinted canvas and sidebar, real surfaces and depth.
- Very few colours. Colour must carry meaning; everything else is ink and grey.
- Not plain: richness comes from layout, data and detail, not from colour.
- A clean, familiar, professional sans (no serif display, no quirky geometric display face).
Also product correction (2026-12-10): topics come from the PDF and the AI digs deeper with live follow-ups; the
report must show that probing. See docs/planning/pipeline-design.md.
Product-design framing for this round: design/ux-framing.md.

## Revision 3 (2026-12-12): round 3 "product-designer" look rejected
User: "current Ui looks shit and is very bad ui. deisgn a new one a unique and make it look unique but extremenly good i mena it"
Intake (docs/planning/intake.md, round 4): what's wrong = "looks generic/plain"; liked references = Stripe / Arc,
Linear / Vercel, Notion / Apple; approach = three very different directions of one screen first, user picks, then
the full v1 → v2 → v3 pipeline in the chosen direction.
Carried constraints: not stark white with a serif (round 1), not all-dark with many colours (round 2), not
generic grey + one blue (round 3). Colour still carries meaning for verdicts (understood / partly / not understood).
Direction samples: design/directions/ (the class results screen in each direction).

## Revision 4 (2026-12-15): round 4 "paper + signal" rejected
User: "the current design looks weird, I don't like it, it's normal, I don't like the colours and how the font looks because it looks AI generated. I want something which looks good. Also improve the student account pages because they look very bad." (verbatim in docs/planning/brief.md, round 5)

Fixed inputs from the intake (docs/planning/intake.md, round 5). They override any stage's own preferences:
- Style: clean and sharp, like Mercor or Linear's light mode. White and soft grey, near-black text, one strong accent, crisp modern font.
- Accent: deep, rich blue. Not the plain grey-and-blue of round 3, so the blue is used in solid areas with a job, not only on buttons.
- Students still see no marks or feedback. No server changes.
- Students use phones and laptops equally, so each student screen has a designed layout at 390 and 1440.

Do not bring back: sage, forest green, ochre, Bricolage Grotesque, Figtree, Hanken Grotesk, serif display, dark theme, tinted page backgrounds.

Problems to fix, seen in the current screens:
- The student setup check appears on My interviews and again on the live page. Run it once, right before the interview.
- Start interview is about 1,500 px down on a phone. It must be in the first screen.
- Courses is a nav item that only opens a list. Joining a class has no visible entry point.
- Everything shares one tint, so the important thing on a page does not stand out.
- A focus outline is drawn around page titles.

Screens this round. Student: home, get ready, live, finished, join class, sign in. Teacher: home, class results, student report, new assignment. Plus states.
