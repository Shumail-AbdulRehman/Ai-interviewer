# Continue after a lost connection: what was checked

2026-12-17, on the laptop. Not live.

- Unit tests: server 708 of 708, client 238 of 238. Browser tests: 181 of 181. Typecheck and both builds pass.
- Trial on the local PostgreSQL with stand-in speech and marking: start, drop, return after one minute with the same question
  and clock, a server that stopped without warning, the limit, the end as a lost connection, the flagged mark, the retake.
- An old tab against the new server: its `ping` gets no answer and the connection stays open (trial and unit test).
- The new website against an old server: no limits arrive, so it sends no `ping` and keeps the plain 2-minute screen.

Not proven: a real voice on weak internet, a phone that switches from Wi-Fi to mobile data, Safari and Firefox, and how many
interviews the small server and the speech service can carry at once.

Going live, only when the user asks and nobody is in an interview: migration `20261218000000_interview_disconnections`
(adds two columns), then the server, then the website.
