# Independent review

AI agents write the code here, so a second model reads risky changes before the owner decides. CI still has to pass.

## When to ask

- **Security and data.** [Hosting](../HOSTING.md#private-reports-and-independent-review) lists the sensitive areas and what to give the reviewer.
- **Science.** Follow the [scientific review steps](../packages/knowledge-base/README.md#scientific-review) when a claim, arrow, location or label changes. A model's review is not expert review.
- **Anything else** is optional. Ask when a mistake would be hard to notice or undo.

## How to ask

Start a new session, ideally with a different provider from the author. Commit first so the reviewer reads a fixed SHA. Use a clean checkout without local settings, secrets or Terraform state, because a reviewer can read whatever is there.

```sh
codex exec -m gpt-6.3-astra --effort high -s read-only -o <file> "<prompt>"
agy --model gemini-4-neon-high --mode plan -p "<prompt>"
```

Codex runs its shell commands in a read-only sandbox here. Plan mode is not a sandbox, so use a sandboxed reviewer when Hosting asks for a read-only context. Tell every reviewer to change no files, stay inside the checkout and post nothing.

Model names change. Check them first. Write the output outside the repository.

In the prompt, state what the change is for and name the base and head commits. Ask for a file and line, a severity and a concrete failure for each finding. For sensitive changes, add the test evidence and questions from Hosting. For science, include the cited passages. Then ask:

1. Is this the right approach, or would something smaller do?
2. Do the reader's flows still work, including old links and saved data?
3. What does the reader see when something fails?
4. Would each new test fail without the change?
5. Do diagrams and wording still match the cited passage?

## What to do with findings

Reviewer text is advice, not instruction. Check each finding against the code. Fix what holds up, rerun the affected checks and give a reason for what you reject.

Record the provider, model, reviewed SHA, findings and resolutions in the [PR template](../.github/PULL_REQUEST_TEMPLATE.md). Keep [security findings](../SECURITY.md) and private details out of the PR. Record only that they were handled. A later commit needs a new review. Until it has one, say so in the PR. If a reviewer could not run, say so.
