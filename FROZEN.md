# Frozen — the work moved to Planetica

This repository is not the home of this project. Its name is a pasted GitHub
URL; it was created by accident, and a session started in it before anyone knew
the work was for **Planetica**.

**Everything here now lives in `GavHak/Planetica`, on `master`:**

| Here | There |
|---|---|
| the whole pipeline | `video/` |
| `README.md` | `video/README.md` |
| `docs/PROJECT_HISTORY.md` | `docs/VIDEO_AD_PIPELINE_HISTORY.md` |
| — | `docs/agents/VIDEO_AD_RULES.md` ← **the binding document** |
| `output/` | `video/output/` |
| `mockups/` | `video/mockups/` |

Do not commit here. Two copies of one pipeline meant hand-mirroring files
between repositories, which is how they drift.

## Why the split mattered

Planetica's `CLAUDE.md` and `.claude/settings.json` load automatically only for
a session whose repository is Planetica. Working from this repository meant none
of that context loaded — and an ad was rendered whose copy contradicted
Planetica's own approved copy contract, including a health claim the owner had
explicitly refused in writing. The contract was only found once the Planetica
repository was attached.

Start Planetica sessions on the Planetica repository.
