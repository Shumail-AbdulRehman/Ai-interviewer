# Spec 120 — Interview recording decisions

**Status:** Done
**Depends on:** 119
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** —
**Reuses:** `docs/planning/intake.md`, `ARCHITECTURE.md#data-model`

## Goal

The choices behind saving interview audio are written down before any code. The teacher can hear every interview; nobody else can.

## Scope

- **What is saved:** one file per stretch of student speech (WAV, 16 kHz mono) and one per examiner line (the MP3 that was sent). Lost: one combined file, because a crash would lose all of it and a transcript line could not be played alone.
- **Where:** private Cloudinary files, through the code that already stores PDFs. The database keeps only references. Lost: the server's disk (under 300 MB free), Supabase Storage (a second storage service to look after) and audio inside Postgres.
- **Who can listen:** the teacher who owns the course. The audio goes through the API, which checks that on every request. No link works without signing in.
- **How long:** `VIVA_RECORDING_DAYS`, 90 by default. The worker then deletes the files and their rows. The transcript and the mark stay. The user was asked about 90 days and has not objected or confirmed.
- **Off by default:** `VIVA_RECORD_AUDIO=false`. The live server keeps working without the new table.
- **Students are told** before they start, and only when recording is on.
- **A recording problem never disturbs an interview.** It is logged and that piece is left out.
- **Local first (user, 2026-12-17: "dont live it first do it locally"):** the laptop normally shares the live database, so this feature is tried on a database that runs on the laptop. The migration is not applied to the shared database.
- **Design:** no new design round. The player uses the approved round 5 tokens and classes.

## Explicit non-scope

- Applying the migration to the shared database, pushing or deploying → spec 129 records it as waiting for the user.

## Reuse first

- The private upload, the report's owner check and the transcript section already exist.

## Steps

1. Record the decisions above.

## Done when

- [x] The decisions, the alternatives that lost and the open question on 90 days are in this file. [static]

## Log

- **2026-12-17** — Written by Claude from the user's answers in chat.
