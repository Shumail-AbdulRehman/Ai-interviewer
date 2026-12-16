# v1 (gpt-taste stage), Midnight studio, 2026-12-10

Replaces the rejected "ledger" direction (kept in `../_rejected/`). User feedback: too white, disliked the font, too plain.

- Theme: dark navy layers (#0b111c → #1f2d43), warm amber brand (#f5a83a), verdict colours teal / gold / coral, sky for info.
- Type: Clash Display (headings, scores), General Sans (UI). Urdu in Noto Naskh Arabic.
- Shell: full-height sidebar with course and assignment navigation (teacher), slimmer sidebar for students.
- Results: four stat tiles, colour-banded 0 to 10 distribution, most-missed concepts, gradebook with a 5-cell concept heat strip per student.
- Report: score ring, verdict legend, concept cards weakest first, each wrong answer as Asked / Said (wrong words marked) / Correct with the reason.
- Live: focused full-screen view, voice bars (amber = examiner, teal = student), progress by concept, clock.
- Fixed during build: `.live` layout class collided with `.pill.live` (renamed `.live-screen`); Fontshare needs one import per family.
