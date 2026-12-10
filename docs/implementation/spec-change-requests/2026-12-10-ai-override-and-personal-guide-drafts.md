# Specification change: global AI confirmation and complete local guide drafts

**Status:** ACCEPTED by the owner on 2026-12-10. The agreed wording is in [DECISIONS section 8](../../DECISIONS.md#8-autonomy-class-ai-rules-and-checking-schedule-2026-12-10).

## File and section

`docs/DECISIONS.md`, section 8 (amending `2026-12-10-autonomy-and-class-rules.md`). Overrides conflicting text in PRD P-07, SDD and TDD POLICY-01.

## Problem

- Activity and task instructions in Google Classroom frequently carry outdated boilerplate restricting AI use even when the university/class allows AI. Pausing on newer activity text broke autonomy after the student already confirmed the class allows AI.
- Blocking personal tasks to ask questions before drafting created unnecessary friction when the student wants a complete, ready-to-edit local draft to use as a guide and edit before turning in.

## What was decided

- The student can confirm globally "My school/classes allow AI" (with optional per-class overrides). Once confirmed, activity or task instructions about AI use do not override that confirmation and do not pause the work. The setting remains off by default and can be turned off globally or per class at any time.
- For tasks involving personal experiences, photos, handwriting, attendance or signatures, the agent does not block waiting for answers first: it prepares a complete, ready-to-edit local guide draft (with sample text for reflections, labeled "Sample: replace with your own", and clearly marked insert slots/instructions for real photos, handwritten pages, signatures or attendance proof, without fabricating fake visual/attendance evidence).
- Automatic submission covers all work in the classes the student chooses, including personal tasks. A personal task stays a local draft while a labeled sample or empty slot remains. When the student has replaced them all and finished editing, it is checked and submitted without another approval.

## Impact

M2-04 (global/per-class AI confirmation and personal guide drafts), M6-01 (submission preflight and completed personal tasks), U-01 (settings).
