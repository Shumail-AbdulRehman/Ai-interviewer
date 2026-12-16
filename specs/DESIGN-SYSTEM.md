# Design system

**Source: design/v3 (approved 2026-12-15).** Transcribed from `design/v3/styles.css`, `design/v3/motion.css`, `design/v3/shell.js`
(charts) and `design/v2/NOTES.md` (motion). Round 5, "The floor". This is a closed list: a token not listed here does not exist.
It replaces the round 4 list (sage, forest, Bricolage Grotesque, Figtree), kept in `design/_rejected/paper-signal-v3/`.

## Direction

Clean and sharp: white pages on a soft grey frame, near-black text, one deep blue. Blue means one thing: who has the floor, and what
to do next. In the live interview the blue half slides between the examiner and the student. Every screen works on a phone and on a laptop.

## Colour tokens

CSS custom properties in `client/src/index.css`, exposed to Tailwind 4 with the same names.

| Token | Value | Use |
| --- | --- | --- |
| `white` | `#ffffff` | page, cards, inputs, text on blue |
| `shell` | `#f5f6f8` | sidebar area behind the page, quiet panels, tab track |
| `hover` | `#eef0f3` | hover, empty bar track, neutral avatar |
| `line` | `#e3e6eb` | rules and card borders |
| `line-strong` | `#c6cbd4` | input and button borders, chart baseline |
| `ink` | `#0c111b` | text |
| `ink-2` | `#434a57` | secondary text |
| `ink-3` | `#626a78` | labels and small notes |
| `blue` | `#0a3cb0` | the one accent: main button, links, whoever has the floor, understood |
| `blue-press` | `#072c86` | hover and press on blue, text on blue-soft |
| `blue-line` | `#4168c6` | borders on a blue area |
| `blue-soft` | `#dbe6fc` | selected item, pills, second timeline bar |
| `blue-tint` | `#eef3fe` | information notice, examiner thinking |
| `on-blue-2` | `#cfddfb` | second text colour on blue |
| `red` | `#c62a1d` | not understood, missed, marks under 5, errors |
| `red-tint` | `#fdefed` | error notice |
| `amber` | `#e79a1c` | partly understood |
| `amber-ink` | `#875000` | text that means check this |
| `amber-tint` | `#fdf4e2` | check this notice and count pill |
| `tile` | `#e3e7ee` | course letters tile, neutral |
| `mark-mid` | `#f6f8fc` | marks grid, ordinary mark |
| `mark-high` | `#d3e0fb` | marks grid, 8 and above |
| `mark-low` | `#fbdcd8` | marks grid, below 5 |
| `red-press` | `#8c1a10` | text on mark-low |

Verdicts never rely on colour alone: understood is a filled blue square, partly is half amber, not understood is a red outline, not
asked is a grey square. Each has text or an `aria-label`.

## Typography

- **Schibsted Grotesk** (variable, `@fontsource-variable/schibsted-grotesk`) for everything. Weights 400, 450, 500, 550, 600, 650.
- **Noto Naskh Arabic** for Urdu runs only, marked `lang="ur"`, 1.15em, line height 1.9.
- No capitals-only labels, no text under 12.5px, no `tabular-nums` (this font spaces out "6.5").

| Token | Laptop | Phone | Use |
| --- | --- | --- | --- |
| `t-sm` | 13.5px | same | small notes, table headers |
| `t` | 15px | same | body |
| `t-md` | 17px | same | lead text, item titles |
| `t-lg` | 21px | same | section titles |
| `t-xl` | 32px | 27px | page title |
| `t-2xl` | 40px | 32px | focus page title, sign in |
| `t-live` | 38px | 27px | live question |

Headings: 600, letter spacing -0.02em, line height 1.2. One-off sizes in `design/v3/styles.css` (report mark 68px, course number strip
30px, hero title 36px) are allowed where that file uses them.

## Spacing, radii, elevation

- Spacing: 4, 8, 12, 16, 24, 32, 48, 72 px (`s1` to `s8`).
- Radii: `r` 7px (buttons, inputs), `r-lg` 12px (cards, page frame). Circles for avatars and dots.
- One shadow, `pop`, for things that float: menu, tooltip. Cards use a 1px `line` border.

## Layout

- **Shell:** 276px sidebar on `shell`, page as a white sheet with an 8px margin. Brand, All courses (Home for a student), every course
  with its letters tile, code and count, then New course (Join a course), account card at the bottom. A teacher's open course becomes a
  white card with Overview, Assignments and Students. An amber pill counts what needs the teacher.
- **Phone, 900px and under:** sticky header with the mark, a menu named after the current course, and for a teacher three tabs.
- **Focus pages** (Get ready, live interview, sign in): no sidebar.
- **Grids:** `g2` is 1.55fr and 1fr, `g2 e` is halves; both stack at 1180px and under.

## Component conventions

| Component | Rule |
| --- | --- |
| Button | 40px high, `s` 34px, `lg` 50px. Main is blue, one per view. Default is white with a border, `quiet` has none, `inv` is white on blue |
| Input | 44px high, blue 2px outline on focus, label above, hint below |
| Tabs | `shell` track, the selected one is white. Use `aria-pressed` and counts |
| Panel | 1px `line`, `r-lg`, 22px by 24px padding, title 18px and one grey line under it |
| Number strip | cells split by 1px lines, label above a 30px number |
| Needs you | rows with a count, what it is, where, and one button |
| Course tile | 36px or 44px square, two letters |
| Notice | tint background, text, one action. `blue`, `amber`, `red` |
| Menu | `pop` shadow, 12px radius, closes on Escape, outside click and navigation |
| Transcript | its own section, always visible, with the message count and a search. A chat: examiner left on `shell`, student right on `blue-tint`, time under each turn, topic name as a divider, wrong words underlined red |

## Charts

Bars at most 24px wide with a 4px rounded end, 2px lines, dots 8px or more with a white ring, 2px gaps, hairline grid. One axis. Text in
text colours. A legend for two or more series. A tooltip on hover and keyboard focus. Each chart has an `aria-label` or a table with the numbers.

| Chart | Where | Data |
| --- | --- | --- |
| Interviews taken per day | All courses, Results | count per day |
| Marks by assignment: median line over the middle half of the class | Course overview | median, quartiles, 0 to 10 |
| Who took it: taken, missed, not yet | Course overview, Assignments | counts |
| Hardest topics | Course overview | share who did not understand |
| Trend line, 2 to 10, grey line at 5 | Students, All courses, Report | marks in order |
| Marks grid: 8 and above, ordinary, below 5 | Students | marks |
| Marks histogram, whole marks 0 to 10 | Results, Report | `distribution` |
| Progress, coming up, interview length | Student home | states, deadlines, minutes. Never marks |

## States and motion

`e-out` cubic-bezier(.23, 1, .32, 1), `e-io` cubic-bezier(.77, 0, .175, 1). `d1` 140ms, `d2` 200ms, `d3` 420ms.

| What | Motion |
| --- | --- |
| Live: blue half | slides 100% to the other side, `d3` `e-io`. Text and borders recolour in 240ms. Thinking fades to `blue-tint` |
| Voice bars, level bars | `scaleY` from the real level where there is one, else an uneven loop of 640 to 900ms |
| Thinking dots | opacity, 1.2s loop |
| Get ready tick | colour and scale .8 to 1, `d2` `e-out` |
| Buttons | colour `d1`, press scale .97 |
| Menu, change mark form, confirmations | opacity with a small scale or 6px move, `d2` `e-out` |

Pages, charts and tabs never animate in. Under `prefers-reduced-motion` the blue half jumps, loops stop, and only opacity fades.
Every data screen has loading, empty, error and full states; `design/v3/states.html` is the reference.

## Accessibility floor

- Text contrast 4.5:1 or more on every background it sits on.
- Focus: 2px `blue` outline, 2px offset, white on blue areas. Page titles that receive focus on navigation show no outline.
- Targets 44px on phones. Live changes go through one polite live region.
- No sideways scrolling at 320px, except inside the marks grid.
