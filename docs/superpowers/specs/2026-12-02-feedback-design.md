# Feedback to GitHub: design (short)

**Intent.** Users can ask for new features or report bugs, and it lands as an issue on github.com/bachkoutou/tilawati.

**Goals.** One button in the app; two GitHub issue forms (feature, bug). **Non-goals:** posting without a GitHub
account. **Anti-goals:** anything sent from the app on its own; a backend; recitation data in the link.

**Approaches.**
- GitHub's "new issue" page with issue forms (picked by the user: a GitHub account is fine, no server).
- A small server holding a GitHub token (works without an account; breaks "no backend").
- Email (no account needed; the user's address would be public in the app).

**Decided.**
- About page, under the share button: «اقترح ميزة أو أبلغ عن مشكلة» opens the new-issue chooser in a new tab.
- `.github/ISSUE_TEMPLATE/`: `feature.yml` (label `enhancement`): what, why. `bug.yml` (label `bug`): what
  happened, what was expected, an optional diagnostics report, and the app version and system, prefilled by the link.
  Labels in Arabic and English. `config.yml` keeps blank issues off.
- Prefilled: the app version (build hash) and the system ("iPhone, iOS 18.7"), visible and editable before sending.

**Left to the builder.** Wording; how the version is read; the link format.
