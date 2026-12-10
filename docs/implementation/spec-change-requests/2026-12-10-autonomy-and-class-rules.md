# Specification change: autonomy, class AI rules and checking schedule

**Status:** ACCEPTED by the owner on 2026-12-10, then partly replaced the same day by [a later request](2026-12-10-ai-override-and-personal-guide-drafts.md). The once-per-class confirmation and the rules for personal work below are no longer current. The agreed wording is in [DECISIONS section 8](../../DECISIONS.md#8-autonomy-class-ai-rules-and-checking-schedule-2026-12-10).

## File and section

`docs/DECISIONS.md`, new section 8. It overrides PRD P-07 and TDD POLICY-01 where they conflict.

## Problem

- The specifications said sources are checked "periodically", with no schedule.
- Written AI restrictions always limited the work, even when the student knows the teacher's current rule allows AI.
- It was unclear how much the agent should do on personal tasks.
- Automatic submission was described as depending on school permission. Google's restriction on which apps can turn in work also matters.

## What was decided

Students can confirm once per class that the teacher allows AI. The agent does as much personal work as possible from the student's real
answers. Two limits stay in place: it never invents personal evidence, and it does not ignore AI restrictions by default.

## Impact

M2-01 and M3-04 (schedule), M2-04 (class rules and personal work), M6-01 and M6-02 (submission), and U-01 (settings).
