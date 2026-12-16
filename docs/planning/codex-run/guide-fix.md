# Live topic guide fix

The one-page DevOps PDF reproduced `GUIDE_INVALID` in two Responses calls with `gpt-5.6-luna`. Both outputs passed Zod and citation validation. The neutral-question check rejected three opening questions in the first output and one in the repair. The guide prompt asked for short Urdu questions but omitted the explicit question forms required by that check.

`topic-guide-v2` gives examples in Roman Urdu and Urdu script, uses the same guidance on repair, and favors three grounded topics for short PDFs. The guide still requires 3–7 topics, at most 5 core topics, and 2–4 understanding points per topic.

The worker logs safe validation paths and messages from generation and repair. Failed assignments store a short internal `prepareError.reason` alongside the teacher-facing message. Diagnostics exclude raw outputs, PDF text, transcripts, and arbitrary keys returned by the model.

The read-only rerun used the same stored PDF and produced a valid three-topic guide in one call, with zero Zod, citation, or opening-question issues. The temporary reproduction script was removed. Server typecheck, all 310 tests, and the build passed.
