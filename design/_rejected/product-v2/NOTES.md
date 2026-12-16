# v2 (animate), round 3, 2026-12-10
Copy of v1 plus `motion.css`. Only state changes move.

| What | Why | How |
| --- | --- | --- |
| Button press, hover | Feedback | scale 0.97 / colour, 120 to 150 ms |
| Topic bars, progress, score histogram | Data arriving | grow once, 500 to 600 ms, 40 ms stagger |
| Examiner orb | Who is speaking | bars move + soft ring only while the examiner speaks; slow fade while thinking |
| Answer box | Your turn | blue border and ring fade in, 220 ms |
| New question | Something new to read | fade up 6 px, 280 ms |
| Spinners, inline reveal (change score) | Work in progress, new controls | 800 ms spin; 240 ms fade up |
| Countdown | Time passing | text updates each second, no animation |
Nothing else moves. Reduced motion: all of it collapses to 1 ms.
