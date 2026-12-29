# Git for Prompts

Prompt version control and repeat testing for single-turn AI prompts.

## Language

**Prompt**:
A saved instruction template paired with its model settings and output format.
_Avoid_: System message, snippet, template file

**Version**:
A numbered snapshot of a **Prompt** saved with its model settings and short change note. Once saved, it never changes.
_Avoid_: Revision, draft, checkpoint

**Dev tests**:
The test cases used while editing and comparing **Versions**.
_Avoid_: Training set, tuning split

**Final tests**:
The locked set of test cases saved for a final check before shipping a **Version**. Running them too often weakens the check.
_Avoid_: Holdout, holdout set, held-out split, eval split

**Repeat tests**:
Running the same test case multiple times against one **Version** so lucky or flaky answers stand out.
_Avoid_: Multi-run tests, batch runs, sampling

**API error**:
A failed provider call or unreadable grader reply. Kept separate from pass/fail counts so outages never look like prompt regressions.
_Avoid_: Crash, flake, bad answer

**Compare**:
A side-by-side test of two **Versions** on the same test cases. Says Better, Worse, Can't tell, or Unreliable.
_Avoid_: A/B test, benchmark

**Can't tell**:
The honest **Compare** verdict when the gap is too close or the test set is too small to call a winner.
_Avoid_: Tie, inconclusive, neutral

**Judge check**:
A check of the AI grader against your own pass/fail labels, plus a swap check to see if changing text order flips its grade.
_Avoid_: Calibration, eval-the-eval, meta-eval

**Bisect**:
Stepping through saved **Versions** to find the exact edit where pass rate dropped.
_Avoid_: Regression hunt, blame
