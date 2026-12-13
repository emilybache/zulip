# Ralph loop log

One entry per commit made by the Ralph loop (demo/ralph/ralph.py). Each
entry is committed in the same commit as the change it describes, so
`git show <commit>` shows the change, what habit-hooks reported, and a
link to the exact prompt the agent was given.

## 001: attachments: Split validate_attachment_request by access path.

- **When:** 2026-12-11 10:03 · run `2026-12-11_1000`, attempt 001 · session `8c7135fe-7fbc-4510-a20d-bb85b75c500a`
- **Finding:** `high-complexity` at `zerver/lib/attachments.py:111`: `def validate_attachment_request(`
- **Prompt:** [001-attachments-validate_attachment_request.md](prompts/001-attachments-validate_attachment_request.md)
- **Tests re-run by the loop:** `zerver.tests.test_subs`, `zerver.tests.test_upload`, `zerver.tests.test_thumbnail`, `zerver.tests.test_attachments` (282 backend tests passed)
- **Reviewer:** improvement

habit-hooks findings in the changed files (the targeted one in bold):

| File | Before | After |
|---|---|---|
| `zerver/lib/attachments.py` | high-complexity (**111**), oversized-file, swallowed-exception (54) | oversized-file, swallowed-exception (54) |

**Agent's explanation:**

> Split validate_attachment_request into a dispatcher plus a logged-in-user access helper that mirrors the existing spectator helper, with the message-based and group-based access checks extracted into named functions; the deleted-mid-request case is now handled in one place. The checks, their order, and the queries are unchanged.

**Reviewer's explanation:**

> Design: the old function is now a dispatcher that calls two helpers with the same shape (spectator vs logged-in user, both returning bool | None). This removes the duplicated handling of an attachment deleted while the request was running. The other helpers follow the real tiers of the check (owner/realm-public -> access via messages/subscriptions -> group-based access) and have clear, greppable names. They are not _part1/_part2 splits. Behavior: the checks, their order and the early returns are unchanged, and the return values are the same ((False, None) when the attachment is missing or was deleted). The query count is unchanged: the message_channels QuerySet is fully loaded and cached by the earlier loop, so passing it to the group helper doesn't fetch it again. The dropped isinstance assert is covered by the union type and the else branch. The set comprehension gives the same result. Commit message follows Zulip style and explains why. Nits: the loop-to-set-comprehension rewrite is a small separate change the message doesn't mention, and the group helper's QuerySet parameter relies on its caller having already loaded it.

## 002: stripe: Split configure_fixed_price_plan by the plan it configures.

- **When:** 2026-12-11 17:33 · run `2026-12-11_1730`, attempt 001 · session `5274d3c6-da63-4f74-b40c-ec95455682a7`
- **Finding:** `high-complexity` at `corporate/lib/stripe.py:1611`: `def configure_fixed_price_plan(self, fixed_price: int, sent_invoice_id: str | None) -> str:`
- **Prompt:** [002-stripe-configure_fixed_price_plan.md](prompts/002-stripe-configure_fixed_price_plan.md)
- **Tests re-run by the loop:** `corporate.tests.test_billing_lib`, `corporate.tests.test_support_views`, `corporate.tests.test_stripe_remote_realm`, `corporate.tests.test_stripe_remote_server` (119 backend tests passed)
- **Reviewer:** improvement

habit-hooks findings in the changed files (the targeted one in bold):

| File | Before | After |
|---|---|---|
| `corporate/lib/stripe.py` | high-complexity (**1611**, 1996, 2476, 2724, 2938, 3192, 3551, 3898, 4393, 4779, 5225, 6117), oversized-file, oversized-function (1996, 2476, 2724, 2938, 3192, 3551, 3898), swallowed-exception (1668, 1695, 1730), too-many-parameters (880, 1019, 1888, 1996, 5744) | high-complexity (2027, 2507, 2755, 2969, 3223, 3582, 3929, 4424, 4810, 5256, 6148), oversized-file, oversized-function (2027, 2507, 2755, 2969, 3223, 3582, 3929), swallowed-exception (1686, 1711, 1761), too-many-parameters (880, 1019, 1919, 2027, 5775) |

**Agent's explanation:**

> Split configure_fixed_price_plan into a short dispatcher plus schedule_fixed_price_plan_after_current_plan, configure_fixed_price_plan_offer, and get_stripe_customer_id_for_sent_invoice, so each of its two independent paths (renewal after a billable plan vs. plan offer with optional invoice verification) is a named method; code moved without changing checks, messages, or transactions.

**Reviewer's explanation:**

> The commit passes all four questions. Its weak spots are small style points, not problems.
>
> **Design:** The old function mixed two separate flows in one body: scheduling a fixed-price renewal on top of a current billable plan, and configuring a plan offer that may come with a sent invoice. The new `configure_fixed_price_plan` makes that choice in a few lines and hands off to two well-named methods, `schedule_fixed_price_plan_after_current_plan` and `configure_fixed_price_plan_offer`. The Stripe invoice check is now in `get_stripe_customer_id_for_sent_invoice`, and the name says what it returns. These are real named concepts, not `_part1`/`_part2` helpers, and no conditions were merged or squeezed into ternaries. Each transaction block now sits in a smaller function, so it's easier to change without breaking the other flow. Minor points:
> - `required_plan_tier` is passed separately from `customer`, which keeps mypy's not-`None` narrowing.
> - `name_from_tier` is now called in both helpers instead of once.
> - The invoice helper sits between the two flows rather than next to the offer method that uses it.
> - The TODO about the 'pay by invoice' flow stayed in the dispatcher, just above the offer call, where it still reads correctly.
>
> **Behavior:** It's a pure refactoring.
> - The checks, error messages, `transaction.atomic(durable=True)` blocks, IntegrityError/Exception handling and early returns are all the same.
> - The invoice helper's `raise` statements are still inside the same `try`/`except Exception`, so errors are wrapped in `SupportRequestError` exactly as before.
> - It now returns `str(invoice_customer_id)`, so `link_stripe_customer_id` gets the same value it got before.
> - `.strip()` still runs before the Stripe lookup and before `sent_invoice_id` is stored.
> - `invoice_customer_id` is still only used under `sent_invoice_id is not None`, as in the original.
> - The one change in order: `CustomerPlan.name_from_tier` (a dict lookup that could raise `KeyError`) now runs after `get_current_plan_by_customer` instead of before. That query only reads, so nothing observable changes and the query count is the same.
> - The callers (the support dispatcher at line 3959 and the tests in `test_billing_lib`/`test_support_views`) are unaffected.
>
> **Commit discipline:** It's one coherent change: an extract-method split in one file. The message has the right `stripe:` prefix and a summary under the length limit. The body explains why (the top-level function now reads as the choice between two flows) and states that behavior is preserved.
>
> **Style:** The method names are clear and easy to grep, the type annotations are complete, and existing comments moved with their code unchanged. No comments describe the change, and the `# nocoverage` markers were kept.

## 003: stripe: Extract building the webhook event from the request.

- **When:** 2026-12-13 09:50 · run `2026-12-13_0937`, attempt 005 · session `951b823b-f952-4f11-bcdf-d87040a74b89`
- **Finding:** `high-complexity` at `corporate/views/webhook.py:16`: `def stripe_webhook(request: HttpRequest) -> HttpResponse:`
- **Prompt:** [003-webhook-stripe_webhook.md](prompts/003-webhook-stripe_webhook.md)
- **Tests re-run by the loop:** `corporate.tests.test_stripe` (74 backend tests passed)
- **Reviewer:** improvement

habit-hooks findings in the changed files (the targeted one in bold):

| File | Before | After |
|---|---|---|
| `corporate/views/webhook.py` | high-complexity (**16**), swallowed-exception (48) | swallowed-exception (44) |

**Agent's explanation:**

> Extracted signature verification and parsing of the Stripe webhook body into construct_stripe_event_from_request, which returns None where the view previously returned 400. stripe_webhook is now a flat sequence of guards plus dispatch on event type, and its high-complexity finding is gone.

**Reviewer's explanation:**

> I'd keep this commit. It passes all four questions.
>
> **Design:** The new helper, `construct_stripe_event_from_request`, does one real job: it verifies the signature and parses the body into a `stripe.Event`. That job is separate from what the view does with the event, and the name says what the helper does. The view now reads straight down: build the event (400 if that fails), check the API version, ignore event types it doesn't handle, skip duplicates, then dispatch on the type. This splits the work along its natural seam rather than just moving complexity into a `_part2`-style helper. Returning `None` to mean "bad request" is fine here, because every failure path returned the same bare 400 with no logging, so the view loses nothing it needs to know.
>
> **Behavior:** It's a pure refactoring. Each old `return HttpResponse(status=400)` in the verification and parsing code became `return None`, and the view turns `None` into that same 400. The order of side effects hasn't changed: `get_secret`, the `assert not settings.PRODUCTION` and the parsing all still run before the API-version check and before any database query. The exception handling is the same, including the catch-all `except Exception` in the dev branch, and the query count is unchanged. The `# nocoverage` comment moved along with the signature-verification branch it covers.
>
> **Commit discipline:** The commit holds one coherent change. The message follows Zulip's `subsystem: Imperative summary.` form and explains why: verifying the input is a separate job from handling the event. It also states that every path that returned 400 still does.
>
> **Style:** It follows existing patterns. The stripe import stays lazy at runtime, and the annotation imports it under `if TYPE_CHECKING:`, as other files in `corporate/views/` already do (`billing_page.py`, `event_status.py`, `session.py` and others). It adds no stray comments, and the type hints are correct.
>
> **Nits:**
> - The `None` return loses which check failed, but the old code didn't record that either.
> - The helper could have been private, but module-level helpers without an underscore are normal in this codebase.

## 004: buddy_data: Express compare_function as a chain of tiebreakers.

- **When:** 2026-12-13 09:55 · run `2026-12-13_0937`, attempt 007 · session `c339b60b-3fbe-4ce0-9f9c-ef4a2f47508f`
- **Finding:** `high-complexity` at `web/src/buddy_data.ts:111`: `export function compare_function(`
- **Prompt:** [004-buddy_data-compare_function.md](prompts/004-buddy_data-compare_function.md)
- **Tests re-run by the loop:** `web/tests/buddy_data.test.cjs`, `web/tests/buddy_list.test.cjs`, `web/tests/presence.test.cjs` (3 node test files passed)
- **Reviewer:** improvement

habit-hooks findings in the changed files (the targeted one in bold):

| File | Before | After |
|---|---|---|
| `web/src/buddy_data.ts` | high-complexity (**111**), oversized-file | oversized-file |

**Agent's explanation:**

> Rewrote buddy_data.compare_function as a ||-chain of named tiebreakers (compare_true_first for participant and would-receive status, presence level, then compare_full_names), replacing four hand-written if-blocks and a duplicated boolean comparison. Behavior is unchanged because each comparison returns 0 on a tie and later keys are still evaluated lazily.

**Reviewer's explanation:**

> **Design:** The new code is clearer. The old function had four hand-written tiebreak blocks. Two of them were the same "true sorts first" comparison written out by hand, with mirrored `-1`/`1` branches. The new code puts that comparison in one well-named helper, `compare_true_first`, and puts the name lookup in `compare_full_names`. The function body now reads as the sort order itself: participants, then users who would receive the message, then presence level, then name. Both helpers have specific, greppable names and are reused or meaningful, so this is not a `_part1`/`_part2` split. The `a || b || c` comparator chain is a standard JavaScript idiom. It isn't used elsewhere in `web/src`, though, which is why the agent added the one-line comment ("Each comparison only breaks ties left by the ones before it."). That comment explains why the chain works rather than what it does, so it fits AGENTS.md. A strict maintainer might call relying on 0 being falsy slightly clever, but the removed duplication more than pays for it.
>
> **Behavior:** This is a pure refactoring.
> - `compare_true_first` returns exactly -1, 0 or 1, matching the old early returns.
> - `level()` always returns an integer, so `level(a) - level(b) || …` falls through only when the difference is 0, as before. No NaN case exists.
> - `user_matches_narrow_using_loaded_data` is still called only after the participant check ties, and still for `a` before `b`. Laziness and call order are preserved.
> - `maybe_get_user_by_id(...)?.full_name ?? ""` matches the old ternary, since `full_name` is always a string.
> - There are no exceptions or side effects to reorder. The existing `compare_function` tests in `web/tests/buddy_data.test.cjs` cover every tiebreak path.
>
> **Commit discipline:** It's one minimal, coherent change to a single function. The message uses the `buddy_data:` prefix and an imperative summary. It explains why (duplicated comparison, sort order hard to read) and argues the behavior is unchanged. The `Co-Authored-By` trailer is present.
>
> **Style:** It follows AGENTS.md:
> - Names are clear and greppable.
> - The comment sits on its own line and explains why.
> - The old comment "Sort equivalent direct message names alphabetically" was dropped, but the `compare_full_names` name now carries that meaning.
> - Types are explicit, and the helpers aren't exported unnecessarily.
>
> **Minor nits that don't block:**
> - `Number(b) - Number(a)` is a little terse.
> - The `||`-on-numbers idiom is new to this file.

## 005: channel: Extract handlers for 401 and 403 error responses.

- **When:** 2026-12-13 09:58 · run `2026-12-13_0937`, attempt 008 · session `4c144b7e-c9f0-45fd-8844-afb401e63d9f`
- **Finding:** `high-complexity` at `web/src/channel.ts:86`: `args.error = function wrapped_error(xhr, error_type, xhn) {`
- **Prompt:** [005-channel-wrapped_error.md](prompts/005-channel-wrapped_error.md)
- **Tests re-run by the loop:** `web/tests/channel.test.cjs` (1 node test files passed)
- **Reviewer:** improvement

habit-hooks findings in the changed files (the targeted one in bold):

| File | Before | After |
|---|---|---|
| `web/src/channel.ts` | high-complexity (**86**), oversized-file | oversized-file |

**Agent's explanation:**

> Moved the 401 (session loss / password-change race) and 403 (CSRF / unexpected 403) handling out of wrapped_error into two named functions, so the callback is now a short dispatcher. The 401 helper returns whether it fully handled the error, so the caller's error handler is still skipped in exactly the same cases as before.

**Reviewer's explanation:**

> Verdict: improvement. The commit passes all four questions. It has one small weakness in naming, described under Design.
>
> **Behavior: it is a pure refactoring.** I checked every 401 path against the old code:
> - **Password change in progress, or the password-change count has moved:** the old code returned early. The new helper returns true, so the callback still returns and the caller's `orig_error` is skipped.
> - **Home page, spectator:** the old code called `spectators.login_to_access()` and then fell through to `orig_error`. The new helper makes the same call and returns false, so it still falls through.
> - **Home page, not a spectator:** the old code called `window.location.replace(login_page)` and returned. The new helper returns true, so the callback still returns.
> - **Not the home page:** the old code fell through to `orig_error`. The new helper returns false.
>
> The 403 branch was moved without changes, and it still falls through to `orig_error` afterwards. The Sentry span handling and the reload check still run first, in the same order. Both helpers only read module-level state (`password_change_in_progress`, `password_changes`), and the per-request `orig_password_changes` is passed in as an argument. Nothing new can throw.
>
> **Design: clearer than before.** `wrapped_error` is now a short dispatcher: span bookkeeping, then the reload check, then a branch on the status code, then the caller's error handler. The names `handle_unauthorized_error` and `handle_forbidden_error` say what they do and are easy to grep for. The 401 logic is easier to follow too: the old code had two `else if` branches that both repeated `page_type === "home"`, and the helper replaces them with one early return.
>
> The weak spot is the boolean return. "Fully handled" is a slightly odd contract because the spectator path does take an action and still returns false. A comment above the function documents this, so it is acceptable, but a maintainer might prefer a name that says the caller's handler should be skipped. The `const error_handled = ...; if (error_handled)` step is a little verbose; calling the helper directly in the `if` would read just as well. Neither point is serious.
>
> **Commit discipline: passes.** The commit is one coherent change. It only extracts code: every original comment is kept word for word and nothing unrelated is touched. The message follows Zulip's `channel: ...` summary format and explains why: the callback mixed four separate jobs, and the 401 helper's return value preserves when the caller's handler is skipped.
>
> **Style: passes.** Names are snake_case and greppable, the code is fully typed, and it uses `const`. Each comment sits on its own line and none of them describes the change being made.

## 006: markdown: Extract resolving a user mention to a user ID.

- **When:** 2026-12-13 10:02 · run `2026-12-13_0937`, attempt 010 · session `336f03e6-ca7c-4c83-b0ca-48b03afe6c52`
- **Finding:** `high-complexity` at `web/src/markdown.ts:179`: `userMentionHandler(mention: string, silently: boolean): string | undefined {`
- **Prompt:** [006-markdown-userMentionHandler.md](prompts/006-markdown-userMentionHandler.md)
- **Tests re-run by the loop:** `web/tests/markdown.test.cjs`, `web/tests/markdown_parse.test.cjs`, `web/tests/echo.test.cjs` (3 node test files passed)
- **Reviewer:** improvement

habit-hooks findings in the changed files (the targeted one in bold):

| File | Before | After |
|---|---|---|
| `web/src/markdown.ts` | high-complexity (**179**), oversized-file, oversized-function (158, 708) | oversized-file, oversized-function (201, 703) |

**Agent's explanation:**

> Moved the code that turns a mention's text (name|id, |id or plain name) into a user ID into its own get_mentioned_user_id function. The four channel-wildcard string checks became a named Set, so userMentionHandler now just renders each kind of mention.

**Reviewer's explanation:**

> Design: This is a real improvement. `get_mentioned_user_id(mention, helper_config)` has a clear name and does one job: it turns the mention text (`name|id`, `|id`, or a plain name) into a user ID or `undefined`. The old code reassigned a mutable `let user_id` several times. The new code uses early returns and a single fallback instead, which is easier to follow. `userMentionHandler` now only decides how to render each kind of mention. The long comment about duplicate names moved along with the logic it describes. The new `stream_wildcard_mentions` Set matches the name of the existing Python constant `stream_wildcards` in `zerver/lib/mention.py`, and it reads better than four `===` checks joined with `||`.
>
> Behavior: The refactoring is pure. Before: if the regex matched and the id (or name+id) was valid, it used that ID. Otherwise it set `user_id` to undefined and fell back to `get_user_id_from_name(mention)`. After: it returns the ID on the same valid cases and otherwise reaches the same `get_user_id_from_name(mention)` fallback. The helper calls happen in the same order with the same short-circuiting. `Set.has` on a string gives the same result as the four strict-equality checks. There are no side effects or exceptions that change.
>
> Commit discipline and style: It is one coherent commit, and the message follows Zulip's `markdown: ...` format. It explains why (the handler mixed parsing with rendering) and notes the subtle fallback behavior. A small nit: the message doesn't mention the switch from the `||` chain to the Set. That change is trivial and related enough that it doesn't need its own commit. The comments were kept and tidied, with no "what changed" narration. Types are explicit (`number | undefined`). I found nothing that a Zulip maintainer would push back on.

## 007: message_helper: Extract processing new channel and direct messages.

- **When:** 2026-12-13 10:07 · run `2026-12-13_0937`, attempt 011 · session `2b87b5de-1b79-44f5-8acd-081067444125`
- **Finding:** `high-complexity` at `web/src/message_helper.ts:63`: `export function process_new_message(opts: NewMessage): ProcessedMessage {`
- **Prompt:** [007-message_helper-process_new_message.md](prompts/007-message_helper-process_new_message.md)
- **Tests re-run by the loop:** `web/tests/message_store.test.cjs`, `web/tests/message_events.test.cjs`, `web/tests/example2.test.cjs`, `web/tests/echo.test.cjs` (4 node test files passed)
- **Reviewer:** improvement

habit-hooks findings in the changed files (the targeted one in bold):

| File | Before | After |
|---|---|---|
| `web/src/message_helper.ts` | high-complexity (**63**), oversized-file, oversized-function (63) | oversized-file |

**Agent's explanation:**

> Extracted the channel-message and direct-message branches of process_new_message into process_new_stream_message and process_new_private_message, so the main function reads as cache check, shared setup, dispatch, and shared post-processing. The code is otherwise moved unchanged; lint/tsc and node tests pass, and the high-complexity finding is gone with no new findings.

**Reviewer's explanation:**

> I'm rating this commit an improvement: it passes all four questions, with a few small nits.
>
> **Design:** `process_new_message` now reads in four steps: check the cache, do the shared setup (sender, reactions, `clean_reactions`), hand off by recipient type, then do the shared post-processing (`alert_words`, cache update, submessages). The two extracted helpers each hold one coherent body of work: all the topic, stream_topic_history and recent_senders handling for channel messages, and all the pm_conversations and recipient-user-ID handling for direct messages. Their names match the existing `recent_senders.process_stream_message` / `process_private_message`. This is a real split by meaning, not a `_part1`/`_part2` cut. The two-way ternary that picks a helper is a natural way to dispatch, not a trick to get under a limit.
>
> Nits:
> - The helpers take the whole union type `MessageWithBooleansData` and then call `assert(message.type === ...)` to narrow it, rather than taking a narrowed type.
> - The `ReturnType<...>` alias with a `Data` suffix is a little awkward.
> - Each helper still contains duplicated server and local branches. That was moved, not added.
>
> **Behavior:** It's a pure refactoring.
> - `message.type` is typed as only `"stream" | "private"` in `message_store.ts`, so the new `assert(type === "private")` in the direct-message branch always passes.
> - The channel helper's change from "assign a variable" to "return early" keeps `message_user_ids.add_user_id` running before the return. Only the order of the variable assignment and that side effect is swapped, and nothing observable depends on it.
> - The direct-message post-processing (`pm_conversations`, `recent_senders`, adding recipient user IDs) stays in the same order, after the message is built.
> - The cache-hit early return and the shared tail are untouched.
> - There are no changes to exception behavior or defaults.
>
> **Commit discipline:** It's one minimal, coherent extraction. The message follows Zulip's `subsystem: Summary.` format, explains why, and calls out the one non-verbatim change (the early return). One small inconsistency: the summary line says "channel and direct messages" while the new functions are named stream/private. That matches older code in the area, so it's acceptable.
>
> **Style:** It uses `const`/`let`, is fully typed, and copies the existing comments verbatim with no new narrating comments. It also has the required co-author trailer.
>
> I only read the code; I didn't rerun lint or the node tests myself.

## 008: message_store: Extract resolving a topic link to its current target.

- **When:** 2026-12-13 10:10 · run `2026-12-13_0937`, attempt 012 · session `09822a61-4091-4386-93be-3eb63d1f4c7f`
- **Finding:** `high-complexity` at `web/src/message_store.ts:738`: `export function topic_links_from_narrow(stream_id: number, topic: string): TopicLink[] {`
- **Prompt:** [008-message_store-topic_links_from_narrow.md](prompts/008-message_store-topic_links_from_narrow.md)
- **Tests re-run by the loop:** `web/tests/message_store.test.cjs`, `web/tests/message_events.test.cjs`, `web/tests/popover_menus_data.test.cjs` (3 node test files passed)
- **Reviewer:** improvement

habit-hooks findings in the changed files (the targeted one in bold):

| File | Before | After |
|---|---|---|
| `web/src/message_store.ts` | high-complexity (**738**, 929, 1008, 1093), oversized-file | high-complexity (932, 1011, 1096), oversized-file |

**Agent's explanation:**

> Extracted current_link_target from topic_links_from_narrow and replaced the nested loop with a sort/flatMap/map pipeline, so the function now reads as resolve-then-filter-and-dedupe. Behavior is unchanged because resolving a link is a pure message-store lookup.

**Reviewer's explanation:**

> Verdict: improvement. All four questions pass.
>
> **Design.** Before this commit, `topic_links_from_narrow` had a nested loop that did two jobs at once: it worked out where each link currently points, and it filtered and deduplicated the links. The commit moves the first job into `current_link_target(link)`. That name is clear and greppable. The helper uses early returns and takes over the long comment explaining why a link follows its message to wherever it lives now. That comment now sits on the function it describes. The main function becomes one flat loop over the resolved targets, with each filter keeping its own `continue` and its own comment. This splits along a real concept, not into `_part1`/`_part2` pieces, and no conditions were merged to get under the limit. The helper has one caller and needs no extra state, so it adds little indirection.
>
> **Behavior.** It is a pure refactoring:
> - `get()` only reads `stored_messages`.
> - `stream_data.get_sub_by_id` and `util.lower_same` are also read-only.
> - Resolving every link up front instead of one at a time inside the loop therefore gives the same results.
> - The order is the same: links are still visited by sorted message ID, with each message's links in their original order. Deduplication keeps the same first occurrence and the output order is unchanged.
> - Messages missing from the store and links without a `message_id` still return the original link object.
> - The only exception path is `assert(message.type === "stream")`. It now fires while the targets list is being built rather than partway through the loop. Nothing observable happens between those two points (no side effects, and a throw discards the partial output), so this changes nothing.
> - The two callers (`topic_popover.ts`, `popover_menus_data.ts`) only consume the returned array.
>
> **Commit discipline.** The commit does one thing and touches one file. The message follows Zulip's `subsystem: Imperative summary.` format and explains both why (the function now reads as sort, resolve, then filter and deduplicate) and why behavior is preserved (resolving is a pure lookup).
>
> **Style.** Comment density matches the surrounding code, and no comment describes the change itself. Types are explicit. Renaming `messages_with_links` to `targets` fits the new pipeline, and the existing sorting comment still makes sense above it.
>
> Two small nits, neither worth reworking the commit for:
> - `.map((link) => current_link_target(link))` could simply be `.map(current_link_target)`.
> - The sorting comment above the pipeline still talks about "messages" while the variable now holds resolved link targets.

## 009: people: Split get_mention_syntax by whether a user ID is known.

- **When:** 2026-12-13 10:22 · run `2026-12-13_0937`, attempt 015 · session `cb3fa43a-89b7-46c0-9499-6be04614e8cc`
- **Finding:** `high-complexity` at `web/src/people.ts:1299`: `export function get_mention_syntax(`
- **Prompt:** [009-people-get_mention_syntax.md](prompts/009-people-get_mention_syntax.md)
- **Tests re-run by the loop:** `web/tests/people.test.cjs`, `web/tests/compose_validate.test.cjs` (2 node test files passed)
- **Reviewer:** improvement

habit-hooks findings in the changed files (the targeted one in bold):

| File | Before | After |
|---|---|---|
| `web/src/people.ts` | high-complexity (**1299**), oversized-file | oversized-file |

**Agent's explanation:**

> Split get_mention_syntax around whether a user_id is known: the id-less (wildcard) case, with its warning and stream-to-channel replacement, moved to a named helper, and the main function now uses early returns instead of building the string piece by piece.

**Reviewer's explanation:**

> Verdict: improvement. The commit passes all four questions.
>
> **Design.** The old function built its string piece by piece and tested `user_id === undefined` in three separate places, mixed in with `wildcard_match`. The new version handles the no-ID case up front by calling a helper with a clear name, `get_mention_target_without_user_id`. After that it has two early returns for the ID case. Each case is now easy to read and to change. The helper does a real job: it issues the warning and maps "stream" to "channel". It isn't an arbitrary `_part2` split. The `||` condition already existed before; it only lost its `&& user_id !== undefined` clause. The only small cost is that the `${prefix}…**` wrapping now appears three times. That is cheap and easy to read.
>
> **Behavior.** It is a pure refactoring. `full_name_matches_wildcard_mention` and `is_duplicate_full_name` are both pure lookups with no side effects, so swapping their order and short-circuiting them makes no difference. The `blueslip.warn` call still fires only when there is no user ID and the name isn't a wildcard, and it is still the only side effect. The "stream" check now runs only after a wildcard match, and since "stream" is in the wildcard list, that is equivalent. With an ID, the ID is still appended when `always_include_id` is set, the name is a duplicate, or the name is a wildcard. Without an ID, it is never appended. The existing tests in `web/tests/people.test.cjs` cover all of these branches, including the warn expectation.
>
> **Commit discipline.** It is one coherent change touching one file. The message has the right `people:` prefix and a summary ending in a period. It explains the reasoning (a mention without an ID can only be a wildcard), says that behavior is unchanged, and explains why it is safe to drop the wildcard check before replacing "stream".
>
> **Style.** Names are clear and greppable. The TODO comment moved along with its code unchanged. Types are explicit. Defining the helper after its use is allowed, because the ESLint config sets `no-use-before-define` with `functions: false`. The warning text still names `get_mention_syntax`, which is right, since that is the public entry point and the existing test expects that text.

## 010: pill_typeahead: Branch the combined matcher on the item type.

- **When:** 2026-12-13 10:25 · run `2026-12-13_0937`, attempt 016 · session `165679d8-effc-4f81-96b1-778a75d84879`
- **Finding:** `high-complexity` at `web/src/pill_typeahead.ts:343`: `return (item: TypeaheadItem): boolean => {`
- **Prompt:** [010-pill_typeahead-return.md](prompts/010-pill_typeahead-return.md)
- **Tests re-run by the loop:** `web/tests/pill_typeahead.test.cjs` (1 node test files passed)
- **Reviewer:** improvement

habit-hooks findings in the changed files (the targeted one in bold):

| File | Before | After |
|---|---|---|
| `web/src/pill_typeahead.ts` | high-complexity (**343**, 368), oversized-file, oversized-function (246) | high-complexity (365), oversized-file, oversized-function (246) |

**Agent's explanation:**

> Restructured the set_up_combined matcher to branch once per item type (stream, user group, user), computing the leading-"@" user-group-only rule once up front, so each type's matching rule lives in one place instead of being spread across interleaved query and type checks. Lint and pill_typeahead node tests pass, and the finding is gone with no new ones.

**Reviewer's explanation:**

> Design: The old matcher mixed checks on the query (`include_streams(query)`, a leading "@") with checks on `item.type`. To find the rule for any one type, you had to trace several branches and a `matches ||=` accumulator. The new version checks each item type once (stream, user_group, then user) and computes the leading-"@" rule up front as a clearly named `is_user_group_query`. Each type's rule now sits in one place, which makes it easier to read and safer to change. The single complexity is gone, not moved into helpers with vague names. The final `include_users && !is_user_group_query && person_matcher(...)` is a natural boolean expression, not a condition merged just to get under the limit. The `group_query` ternary is a real choice between two values, not a trick to pass the check.
>
> Behavior: I checked it case by case and it is equivalent.
> - Stream items: before, a stream fell through when `include_streams(query)` was false. Then it either hit the "@" branch, which returns false, or the accumulator, which stays false because the item is neither a group nor a user. Now it returns false directly, so the result is the same.
> - User-group items: when `include_user_groups` is false, the old code skipped the "@" branch and left `matches` false. The new code returns false. When it is true, both versions use `query.slice(1)` for an "@" query and `query` otherwise, so they match.
> - User items: before, an "@" query with `include_user_groups` returned false. Otherwise the result was `include_users && person_matcher`. The new expression computes exactly that.
> - Type safety: `TypeaheadItem` is a union of exactly three types (`UserGroupPillData | StreamPillData | UserPillData`). After the two type checks, TypeScript narrows `item` to `UserPillData`, so dropping the explicit `item.type === "user"` check is safe and checked by the compiler.
> - The matcher has no side effects and no exceptions, and `include_streams(query)` is a pure function, so evaluating it lazily changes nothing.
>
> Commit discipline: it's one small, coherent change in one function. The message uses the `pill_typeahead:` prefix and ends with a period. It explains why: each type's rule was spread across several branches. It also states that behavior is unchanged and spells out the three preserved rules, which helps a reviewer.
>
> Style: Names are clear and greppable (`is_user_group_query`, `group_query`). The one new comment explains the meaning of the "@" rule and does not describe the change. Typing is intact. One minor nit: `item_html` and `updater` in the same file still use the old `include_streams(query) && item.type === ...` style, so the file is now slightly inconsistent. That doesn't make this function worse.

## 011: rendered_markdown: Extract helpers for rendering user mentions.

- **When:** 2026-12-13 10:35 · run `2026-12-13_0937`, attempt 018 · session `618903b9-3b51-4a95-ada4-ebf50fd1e062`
- **Finding:** `high-complexity` at `web/src/rendered_markdown.ts:191`: `$content.find(".user-mention").each(function (): void {`
- **Prompt:** [011-rendered_markdown-rendered_markdown.md](prompts/011-rendered_markdown-rendered_markdown.md)
- **Tests re-run by the loop:** `web/tests/rendered_markdown.test.cjs` (1 node test files passed)
- **Reviewer:** improvement

habit-hooks findings in the changed files (the targeted one in bold):

| File | Before | After |
|---|---|---|
| `web/src/rendered_markdown.ts` | high-complexity (**191**), oversized-file, oversized-function (166) | oversized-file, oversized-function (211) |

**Agent's explanation:**

> Split the user-mention callback in update_elements into user_mention_refers_to_current_user and update_specific_user_mention_element, using early returns for wildcard, highlighted and unknown-user mentions, so each decision is named and the callback reads flat. Behavior is preserved, including falsy user IDs skipping the name update.

**Reviewer's explanation:**

> Design: The old callback mixed three separate decisions in one place: a `user_is_bot` precompute guarded by `user_id !== undefined && user_id !== "*"`, two separate `user-mention-me` checks, and a long nested `if` with an early return partway through. The commit splits this into `user_mention_refers_to_current_user`, which puts the wildcard and own-ID rules in one function with guard clauses, and `update_specific_user_mention_element`, which handles the highlight, unknown/inaccessible and normal cases with early returns. Both names say what the helper does, and each helper does one thing. These are not `_part1`/`_part2` helpers, no conditions were merged with `and`/`or` just to get under a limit, and the callback now reads flat. It is easier to change safely: for example, the bot flag is now clearly only relevant to specific-user mentions.
>
> Behavior: I checked each case.
> - The `user-mention-me` class gets the same result for "*", for numeric IDs, and when there is no message. The old code called `is_my_user_id` even without a message, but that call has no side effects.
> - Undefined, "*", 0 and NaN IDs: the old code wrapped them with `user_is_bot`. That was false for undefined and "*", and for 0 or NaN it was `is_valid_bot_user`, which is `maybe_get_user_by_id(id, true)?.is_bot ?? false`, so false in practice. The new code wraps them with the default `is_bot=false`.
> - Highlighted mentions: still wrapped with `user_is_bot` and the name is not updated.
> - Unknown or inaccessible users: still call `add_inaccessible_user` only when the user is undefined, and still wrap without the bot flag.
> - Normal mentions: the name is set and then wrapped with the bot flag, in the same order as before.
> - `is_valid_bot_user` is now called later and skipped for 0/NaN IDs, but it has no side effects.
> - `message ??=` is still evaluated lazily inside the loop.
>
> Existing node tests in `web/tests/rendered_markdown.test.cjs` exercise the own-user, wildcard, email, missing, inaccessible and guest paths. I did not run the tests.
>
> Commit discipline and style: It is one file and one idea, with a correct `rendered_markdown:` prefix. The message explains why (one tangle of conditions) and covers the subtle 0/NaN edge case. The comments it keeps are the original ones, trimmed slightly. The highlight comment is now on its own branch, and nothing narrates the diff. The types are precise (`"*" | number | undefined`, `Message | undefined`).
>
> Minor nits that don't block it:
> - `!user_id` still relies on truthiness to exclude 0/NaN, carried over from the old code.
> - `user_is_bot` is computed before the inaccessible-user branch that doesn't use it, as it was before.

## 012: retry_backoff: Extract helpers for the backoff scale and rate limit.

- **When:** 2026-12-13 10:37 · run `2026-12-13_0937`, attempt 019 · session `05dad399-03d4-47d5-a1e0-3255f49a8b47`
- **Finding:** `high-complexity` at `web/src/retry_backoff.ts:8`: `): number => {`
- **Prompt:** [012-retry_backoff-retry_backoff.md](prompts/012-retry_backoff-retry_backoff.md)
- **Tests re-run by the loop:** `web/tests/util.test.cjs`, `web/tests/reactions.test.cjs`, `web/tests/people.test.cjs` (3 node test files passed)
- **Reviewer:** improvement

habit-hooks findings in the changed files (the targeted one in bold):

| File | Before | After |
|---|---|---|
| `web/src/retry_backoff.ts` | high-complexity (**8**) | none |

**Agent's explanation:**

> Split get_retry_backoff_seconds into get_exponential_backoff_scale (picks the backoff curve) and get_rate_limit_delay_secs (parses a 429 retry-after with early returns), and hoisted the constant zod schema to module scope; the main function now just combines the two delays.

**Reviewer's explanation:**

> **Verdict: improvement.** The commit passes all four checks.
>
> **Design.** The function used to do two separate jobs, and each now has its own helper:
> - `get_exponential_backoff_scale` chooses the backoff curve. Its early returns read more cleanly than the old `let`/if-else chain, and each curve's explanatory comment stayed with its branch.
> - `get_rate_limit_delay_secs` reads the server's 429 rate-limit response.
>
> The names are specific and easy to grep, and match the existing variable names `backoff_scale` and `rate_limit_delay_secs`. Moving the constant zod schema to module scope also means it is no longer rebuilt on every call. The main function is now three lines that match its comment ("the maximum of the retry-after header and an exponential backoff"). These are not mechanical `_part1`/`_part2` splits and add no pointless indirection.
>
> **Behavior.** I found no change in behavior:
> - **Random-number order:** `Math.random()` is still called for the backoff jitter first. The rate-limit helper runs after that, as an argument to `Math.max`, so the rate-limit jitter call comes second, as before.
> - **Skipping the parse:** the schema parse now runs only for 429 responses. `safeParse` has no side effects and does not throw, so the result is the same.
> - **The dropped `parsed?.data` check:** it was redundant, because a successful parse always has data. Optional chaining on `parsed` was never needed either.
> - **Return values:** non-429 responses, a missing `xhr`, and failed parses still give a rate-limit delay of 0, and the defaults for `faster_backoff`/`slower_backoff` are unchanged.
> - **Test hook:** `rewire_get_retry_backoff_seconds` still works, because the exported `let` binding is unchanged.
>
> **Commit discipline.** It is one coherent change confined to one file. The message has the right `retry_backoff:` prefix and an imperative summary ending in a period. The body explains why (the function mixed two concerns) and justifies the claim that behavior is unchanged.
>
> **Style.** Types are explicit and comment density matches the old code, with existing comments moved rather than rewritten. No new comment narrates the change. I saw nothing that conflicts with AGENTS.md or the frontend rules.

## 013: scroll_to_bottom_button: Extract helpers for above and at the bottom.

- **When:** 2026-12-13 10:39 · run `2026-12-13_0937`, attempt 020 · session `20a2541e-9475-46e0-ad92-e9a3ea25e3e3`
- **Finding:** `high-complexity` at `web/src/scroll_to_bottom_button.ts:143`: `export function update(): void {`
- **Prompt:** [013-scroll_to_bottom_button-update.md](prompts/013-scroll_to_bottom_button-update.md)
- **Tests re-run by the loop:** `web/tests/scroll_to_bottom_button.test.cjs` (1 node test files passed)
- **Reviewer:** improvement

habit-hooks findings in the changed files (the targeted one in bold):

| File | Before | After |
|---|---|---|
| `web/src/scroll_to_bottom_button.ts` | high-complexity (**143**), oversized-file | oversized-file |

**Agent's explanation:**

> Moved update()'s two position branches unchanged into update_above_bottom_of_view() and update_at_bottom_of_view(), since each follows its own rules. update() now only checks whether it can act yet and which position applies.

**Reviewer's explanation:**

> The commit passes all four questions.
>
> **Design:** Before, `update()` did two jobs in one function: it decided whether it could act yet (no message list, still scrolling, animated scroll pending), and then ran a four-way if/else chain to choose what to show. Now `update()` holds only the guard clauses and a two-way dispatch on `above_bottom_of_view()`. The new helper names, `update_above_bottom_of_view` and `update_at_bottom_of_view`, match the existing predicate `above_bottom_of_view()`. They are not vague `_part1`/`_part2` names. Each helper is a coherent unit. The "above bottom" logic, which demotes an arrow to a chevron and starts the hide timer, really is separate from the "at bottom" logic, which waits for the newest messages, hides an empty feed, or offers the next unread conversation. No conditions were merged with `and`/`or` and no ternaries were added. One quibble: "at bottom of view" also covers a visibly empty feed, because `above_bottom_of_view()` returns false there. The helper handles that case explicitly, so the name is still reasonable.
>
> **Behavior:** The branch bodies moved verbatim, comments included, so the order of side effects is the same.
> - `scrolled_away` is still computed, and `scrolled_away_from_bottom_of_list_id` still reset, before the dispatch. The value is passed to the first helper as a parameter.
> - The only new statement is `assert(message_lists.current !== undefined)` in `update_at_bottom_of_view`. It is needed for type narrowing, cannot fail because `update()` already returned early when the list is undefined, and follows the pattern in `above_bottom_of_view()` and `next_unread_conversation_mode()`.
> - No early returns were lost, no defaults changed, and there are no exceptions or queries involved.
>
> **Commit discipline:** It is one minimal idea: extracting two helpers with no behavior change. The message uses the `scroll_to_bottom_button:` prefix and an imperative summary ending in a period. The body explains why: the two positions follow unrelated rules, and `update()` becomes readable at a glance. It also states that the code moved unchanged, which helps review with `--color-moved`.
>
> **Style:** The comments come along unchanged and no new comments were added. The new code uses `const`, explicit `void` return types and a typed parameter, and its naming is consistent with the file.

## 014: stream_data: Extract helper for stream access in posting permission.

- **When:** 2026-12-13 10:41 · run `2026-12-13_0937`, attempt 021 · session `6e8956e4-a2b9-48bf-8c93-cb2f67b3623f`
- **Finding:** `high-complexity` at `web/src/stream_data.ts:892`: `export let can_post_messages_in_stream = function (`
- **Prompt:** [014-stream_data-can_post_messages_in_stream.md](prompts/014-stream_data-can_post_messages_in_stream.md)
- **Tests re-run by the loop:** `web/tests/stream_data.test.cjs`, `web/tests/compose_validate.test.cjs` (2 node test files passed)
- **Reviewer:** improvement

habit-hooks findings in the changed files (the targeted one in bold):

| File | Before | After |
|---|---|---|
| `web/src/stream_data.ts` | high-complexity (**892**), oversized-file | oversized-file |

**Agent's explanation:**

> Split can_post_messages_in_stream so it handles only the archived/spectator guards, the sender lookup and the can_send_message_group check. The channel-access rules (web-public, subscribed, guest, public, group content access) moved into a new has_stream_access_for_posting helper with their checks in the same order, so behavior is unchanged.

**Reviewer's explanation:**

> I'd keep this commit. It passes all four questions.
>
> **Design:** The function now splits along a real boundary, not just to get under the complexity limit. `can_post_messages_in_stream` keeps the checks that apply everywhere: the archived and spectator guards, the sender lookup and the `can_send_message_group` permission. It then hands off to `has_stream_access_for_posting(stream, sender)`, which holds the channel-access rules in their original order: web-public, subscribed, guest, public, then group content access with protected history. Each part is a sequence of early returns that reads well alone. The helper takes the already-resolved `sender` object, so it doesn't look the sender up a second time. Its name is greppable and says what it decides. The one quibble is that a web-public channel returns true even for guests who aren't subscribed. "Access" is a bit loose there, but the existing comment explains it.
>
> **Behavior:** It's a pure move. The guards, the sender lookup and the group-permission check still run first and still return false early in the same order. The helper's body is a verbatim copy of the old tail, including the final `return false`. Calls to `people.get_by_user_id` and `user_has_permission_for_group_setting` happen the same number of times. The `export let` and `rewire_can_post_messages_in_stream` setup that tests rely on is unchanged, and the helper is private to the module.
>
> **Commit discipline:** It's one minimal, coherent idea. Git shows the diff as the guard block moving down rather than the access rules moving out, but it is still easy to review with `--color-moved`. The message follows Zulip's `subsystem: Imperative summary.` format and explains why: the function mixed two separate questions.
>
> **Style:** The new code adds no comments and keeps the existing ones, it is typed (`CurrentUser | User`), it uses no line-number references, and it follows the surrounding code's conventions.

## 015: stream_events: Extract helper for permission group setting updates.

- **When:** 2026-12-13 11:09 · run `2026-12-13_0937`, attempt 022 · session `09e5cdf5-e702-4d99-92fd-b03371de84d2`
- **Finding:** `high-complexity` at `web/src/stream_events.ts:74`: `export function update_property<P extends keyof UpdatableStreamProperties>(`
- **Prompt:** [015-stream_events-update_property.md](prompts/015-stream_events-update_property.md)
- **Tests re-run by the loop:** `web/tests/stream_events.test.cjs` (1 node test files passed)
- **Reviewer:** improvement

habit-hooks findings in the changed files (the targeted one in bold):

| File | Before | After |
|---|---|---|
| `web/src/stream_events.ts` | high-complexity (**74**, 279), oversized-file, oversized-function (74) | high-complexity (284), oversized-file, oversized-function (108) |

**Agent's explanation:**

> Moved the permission-group-setting branch of update_property, which has its own follow-up switch, into a function named for that job. update_property now reads as guards followed by a dispatch through the updaters table. The property and value are parsed once now instead of twice, which doesn't change behavior because both parses are pure.

**Reviewer's explanation:**

> I'd keep this commit. All four questions pass.
>
> **Design: clearer.** The permission-group branch was the one part of `update_property` that didn't go through the `updaters` table. It made its own call, ran a follow-up switch over five settings, then made a second call. The commit moves that whole block, unchanged, into `update_stream_permission_group_setting(sub, setting_name, value)`. That function does one job: apply a stream permission-group setting change and refresh the UI that depends on it. Its parameters use the narrow types `StreamPermissionGroupSetting` and `GroupSettingValue` instead of the generic `P` / `UpdatableStreamProperties[P]`, so the switch now checks against the actual setting names. `update_property` now reads as two early-return guards followed by the dispatch through `updaters`. This isn't a `_part1`/`_part2` split or a ternary trick to get under the complexity limit.
>
> The helper has the same name as `stream_settings_ui.update_stream_permission_group_setting`, which it calls. The module prefix keeps the two apart, and the local one is the wider wrapper, so I don't count this as a problem. A slightly more distinct name would still be nice.
>
> **Behavior: pure refactoring.** The old code parsed the property and value twice: once for the `stream_settings_ui` call and once for the `user_group_edit` call. The new code parses each once at the call site, before any side effect happens, so a parse failure would still throw before anything runs. Both are pure zod parses, so dropping the second one changes nothing. The order of side effects is the same:
> 1. `stream_settings_ui.update_stream_permission_group_setting`
> 2. the switch
> 3. `user_group_edit.update_stream_setting_in_permissions_panel`
>
> The argument order for each callee is kept: `(name, sub, value)` for the first and `(name, value, sub)` for the second. The early `return` stays in `update_property`. The comment on `can_resolve_topics_group` moved over verbatim.
>
> **Commit discipline: good.** It's one coherent extraction, and the parse cleanup falls naturally out of passing the parsed values into the helper. The message uses the `stream_events:` prefix and an imperative summary. It explains why: the branch didn't fit the table-dispatch structure. It also explains why removing the duplicate parse is safe.
>
> **Style: fine.** Both types it imports are real exported types (`state_data.ts`'s `GroupSettingValue` and `stream_types.ts`'s `StreamPermissionGroupSetting`), and the imports are type-only. The names are greppable and match the existing `update_stream_setting` helper next to it. No comments were added, and nothing in the frontend rules is violated.

