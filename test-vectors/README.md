# Golden test vectors

These JSON files are the shared answer key for money maths and crew roles. The Python domain
tests (`backend/tests/domain`) and the web app tests (`frontend/apps/web`) both
read them, so if the two engines ever disagree by a single paisa, a build fails.

| File | What it checks |
| --- | --- |
| `allocation.json` | Splitting a total into shares by weight (equal splits use weight 1) |
| `settle-up.json` | Turning net balances into the fewest transfers |
| `fx-conversion.json` | Converting a foreign-currency amount with a stored rate |
| `roles.json` | Who may add, promote, demote and remove people (ADR-0020) |

Each file states its rule in plain words at the top. To add a case, add it to
the `cases` array with its expected answer worked out by hand, then run both
test suites. Never change an expected value to make a test pass; fix the code.
