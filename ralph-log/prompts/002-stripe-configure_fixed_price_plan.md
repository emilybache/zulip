# Prompt for log entry 002

The exact prompt sent to the fixer agent for: stripe: Split configure_fixed_price_plan by the plan it configures.

````markdown
You are one iteration of an unattended loop that improves the design of
the Zulip codebase, one finding at a time. Nobody is watching: you
cannot ask questions, and nobody will answer them. Work autonomously,
and when a decision would normally need a human, decline instead (see
below).

## Your one assignment

habit-hooks reports this finding:

- smell: `high-complexity`
- location: `corporate/lib/stripe.py:1611`
- the code there: `def configure_fixed_price_plan(self, fixed_price: int, sent_invoice_id: str | None) -> str:`

See the full coaching guide for this smell by running:

```bash
vagrant ssh -c 'cd ~/zulip && habit-hooks --file corporate/lib/stripe.py'
```

Fix **this finding only**, as a behavior-preserving refactoring, in
**exactly one commit**.

## Rules that override AGENTS.md for this loop

AGENTS.md says to fix everything habit-hooks reports. In this loop,
ignore that: the file has other findings, and they are other
iterations' work. Mixing them into your commit breaks Zulip's
"one minimal coherent idea per commit" rule. Everything else in
AGENTS.md and `.claude/rules/` still applies, including the code
style, the comment guidance and the testing requirements.

- No behavior changes. This is a refactoring.
- Reduce the actual tangle, as the coaching guide describes. Moving
  the complexity into `_part1`/`_part2` helpers, merging conditions with
  `and`/`or`, or switching to ternaries only to get under the limit does
  not count as a fix.
- Don't add suppression comments (`noqa`, `eslint-disable`,
  `type: ignore`, `pragma`), and don't edit `.habit-hooks/`, lint or
  type-checker configuration, `AGENTS.md`, or `.claude/`. Never snooze.
- Don't fetch, rebase, push, reset, or switch branches.
- Don't introduce new findings in any file you touch. For example, a
  helper with six parameters is a new `too-many-parameters` finding.
- Keep the diff small and reviewable. If the honest fix is large, such
  as splitting a module, decline instead.

## Steps

1. Read the code, its callers, and its tests. Use `git grep` and
   `git log` on the file to understand why it looks the way it does.
2. Decide whether a refactoring would make this code clearer to a Zulip
   maintainer. If not, decline (see below).
3. Make the change.
4. Verify it inside the dev VM:
   - `vagrant ssh -c 'cd ~/zulip && ./tools/lint --skip=gitlint <changed files>'`
     (the loop checks your commit message with gitlint separately)
   - the most relevant tests, for example
     `vagrant ssh -c 'cd ~/zulip && ./tools/test-backend zerver.tests.test_x'`
     or
     `vagrant ssh -c 'cd ~/zulip && ./tools/test-js-with-node web/tests/x.test.cjs'`
   - `vagrant ssh -c 'cd ~/zulip && habit-hooks --file <each changed file>'`:
     your finding must be gone, and no new finding may have appeared.
5. Commit with a message written using the `/commit-message` skill.
   Stage your files by name, not with `git add -A`.

## Declining is a valid outcome

Decline, without committing, when any of these apply:

- the code is already clear and the smell is a false positive
- the only fixes would make the code worse or just shuffle it around
- the fix would need a design decision a maintainer should make
- the fix is too large for one reviewable commit

A well-reasoned decline is far better than a cosmetic commit. If you
decline or fail, just stop: the loop discards uncommitted changes
itself.

## Report

As your very last action, write this JSON to `/Users/emily/workspace/ai-python-pluralsight/zulip-ralph-runs/2026-12-11_1730/001/result.json`:

```json
{
  "status": "committed" | "declined" | "failed",
  "reason": "one or two sentences: what you changed and why it is clearer, or why you declined or failed",
  "backend_tests": ["zerver.tests.test_x", "..."],
  "node_tests": ["web/tests/x.test.cjs", "..."]
}
```

Under `backend_tests` and `node_tests`, list the tests that exercise the
code you changed. The loop re-runs them to check your commit, so a
commit with no tests listed is rejected.
````
