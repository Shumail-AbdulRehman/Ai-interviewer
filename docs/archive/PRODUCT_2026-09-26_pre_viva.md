> HISTORICAL ARCHIVE — superseded by the oral-assessment refactor on 2026-09-26. This file describes the previous product, not current requirements. Original relative links were written for the repository root.

# Product

Planning context established on 2026-09-24 from PROJECT_CONTEXT.md, the existing
implementation plan, the inspected source code, and this chat. The user delegated
the remaining product-interface decisions to the planning agent. This describes
the target product; it does not claim the implementation is complete.

## Register

product

## Users

Teachers of software engineering courses create classrooms, approve students,
publish assignments, and review evidence of understanding. They work through
rosters and results on ordinary laptops, often reviewing many students in one
sitting. A useful screen helps them identify the next action quickly.

Pakistani university students submit solutions and answer a spoken technical
interview in Urdu, English, or a natural mixture. They may be anxious, using a
small laptop, a phone, inconsistent Wi-Fi, or an inexpensive headset. They need
clear readiness checks, visible recording state, and predictable recovery.

## Product Purpose

Help teachers assess demonstrated understanding of an assigned solution through
a short, assignment-grounded voice interview. The teacher approves the rubric;
the system conducts the interview and prepares evidence-linked findings for
teacher review. The teacher makes the assessment decision.

Classroom membership requires teacher approval. Students can access their own
assignments, solution files, and completion status. Persisted interview transcripts,
question plans, and evaluations are teacher-only. Current spoken questions and
current answer transcription may be shown during an active interview for usability.

The classroom product supersedes the earlier CV-first product. Preserve existing
records during migration. Do not bring back browser-to-provider Realtime/WebRTC,
audio recording downloads, public solution files, or student result/history pages.

## Brand Personality

Calm, precise, credible. The product should feel like a well-organized teaching
workspace. Speak respectfully and directly. An interview ending is not proof of
technical competence; completion language must remain neutral.

## Anti-references

Avoid a promotional landing page inside an authenticated application, decorative
AI orbs, artificial waveforms, animated gradients, excessive dashboard statistics,
deeply nested cards, and vague "success" messages that hide an unfinished workflow.
Avoid terminal styling and game-like scoring for student assessment.

## Design Principles

1. Make the next action and its consequence visible.
2. Protect assessment integrity through server-enforced rules and explicit states.
3. Preserve work through refresh, network failure, and provider failure.
4. Show teachers the evidence behind a finding; show students only permitted data.
5. Keep the interface quiet enough to support concentration and honest answers.

## Accessibility & Inclusion

Target WCAG 2.2 AA with keyboard operation, visible focus, accessible names,
contrast checks, reduced motion, and touch-friendly controls. Validate the target
with automated and manual checks rather than claiming certification.

Use readable English UI text, mixed-script text direction, and a suitable Urdu
font fallback. Language, accent, pauses, confidence, or English fluency are never
evidence of technical understanding. Explain unsupported browser/device behavior
and let students retry preflight without consuming an attempt.

## Implementation References

- UI_REDESIGN_IMPLEMENTATION_PLAN.md: current UI/UX implementation handoff and acceptance tasks; supersedes the older plan's visual prescriptions.
- IMPLEMENTATION_PLAN.md: behavior, architecture, delivery tasks, and acceptance gates.
- DESIGN.md: current academic workspace visual system, screen compositions, and interaction specifications. The previous mineral/teal design is archived.
- PROJECT_CONTEXT.md: historical decisions plus a current-state notice.
