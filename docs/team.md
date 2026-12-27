# When a second developer joins

The project assumes one maintainer who directs AI agents, approves releases and operates the providers. Work through this list before sharing that role. Remove a row in the PR that closes it and update the underlying guide. Keep names, contact details, account identifiers and private evidence in the operator log.

For paid launch, also complete the [launch checklist](./launch.md). Its rows on separate operations, independent review, automatic merges, provider ownership, recovery and monitoring overlap with this work. This page adds only what changes with a second person.

## Onboarding

| Work | Why now or later | Completion evidence |
| --- | --- | --- |
| Agree ownership and terms | The repository is public and [grants no general reuse license](../README.md#third-party-notices). A contributor's rights would be unclear. | A signed assignment or license covers code, artwork and text. The repository states its terms. |
| Decide where the repository lives | It belongs to a personal account. [Cloud federation](../infrastructure/terraform/bootstrap/identity.tf) checks that owner's ID, and scripts name the login. | Collaborator access is tested, or an organization transfer is rehearsed in staging with deployment and policy checks passing. |
| Grant least access | Local development needs no hosted credentials. Start with a fork or a feature branch. | A private access list covers each provider with MFA confirmed. The removal checklist has been exercised once. |
| Prove onboarding | A fresh machine tests the [local setup](../README.md#run-locally) without the maintainer’s tools or credentials. | The new developer goes from clone to a merged fix within a day using only the docs. Each gap becomes a docs PR. |
| Set agent rules and budget | [AGENTS.md](../AGENTS.md) describes a solo developer. Reviews and automation use personal accounts. | The wording is updated. Seats, spending limits, push authority and responsibility for reviewing agent PRs are agreed. |

## Review and release

| Work | Why now or later | Completion evidence |
| --- | --- | --- |
| Rework dependency merges first | The [Mac reviewer](../README.md#mac-dependency-reviewer) merges as the owner without posting an approval. A required approval would block it. | One low-risk update merges with independent approval. If a dedicated identity rebases updates, test the [actor and signature checks](../scripts/dependabot.mjs) with that identity and an unauthorized account. |
| Require a non-author approval | The [ruleset](../infrastructure/terraform/github/repository.tf) requires none because the owner cannot approve their own PR. | Require one approval and review of the last push. Update the [governance tests](../infrastructure/terraform/github/tests/governance.tftest.hcl). A test PR rejects stale approval and passes after fresh review. |
| Add code owners for sensitive paths | A file covering everything would slow routine work. | Owners cover infrastructure, workflows, scripts, migrations and the knowledge base. A test PR requests the right person. |
| Update the merge flow | Branches may lag main, so two passing PRs can break each other. A new main commit also invalidates a release awaiting approval. | Up-to-date branches or a merge queue are enforced. A written rule says who can freeze main and when. |
| Share production approval | One person approves production. [Self-review is allowed](../infrastructure/terraform/github/environments.tf), and both the [release workflow](../.github/workflows/release.yml) and the [security check](../scripts/check-security.mjs) expect exactly that reviewer. | Coordinate Terraform, governance tests and both checks. Configure two eligible reviewers. [Block the run initiator](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments) and separately exclude the change author. Test both restrictions and a successful independent approval. |
| Agree staging use | New main commits start a [release](../.github/workflows/main.yml), but newer commits can supersede them. Local databases are already isolated by worktree. | A written rule covers testing and holds. Add preview environments only after repeated conflicts. |

## Operations

| Work | Why now or later | Completion evidence |
| --- | --- | --- |
| Move operator state off one Mac | Only the service root uses a [remote backend](../infrastructure/terraform/service/versions.tf). The [infrastructure review](../HOSTING.md#infrastructure-review) reads the others locally. | Move operator roots to encrypted, locked and versioned storage. Keep [deployer access](../infrastructure/terraform/bootstrap/storage.tf) limited to service state. Update the [local state check](../scripts/infra-review.mjs) and its tests. Both operators get empty plans before retiring old copies. |
| Share secrets safely | Reader keys, recovery identities and provider tokens belong to one person. | Each operator uses an individual account and scoped vault access. One rotation is rehearsed as if someone had left. Nothing is sent by chat. |
| Replace single-operator Mac jobs | Local [backups](../scripts/recovery/README.md), dependency review and the DNS plan depend on one macOS login. | Test [cloud export](../scripts/recovery/cloud/README.md) alerts for missed uploads and retain independent Mac and iCloud copies with offline restore drills. Document a tested handover for each job. |
| Agree incident cover | Alerts and the private log assume one operator. | Agree coverage hours and verify that both operators receive a [test alert](../infrastructure/terraform/bootstrap/monitoring.tf). The new developer leads one drill from the [operator runbook](./operations.md). |
| Remove single points of failure | Recovery keys, the registrar and mail depend on one person. | The second operator verifies recovery access for the registrar, mail, database and cloud accounts, then restores a backup and rolls back staging using only the docs. |
| Write an environment guide | The facts are spread across [hosting](../HOSTING.md), [operations](./operations.md) and [releases](./release.md). | One page says what runs where, who can change it and where to look first. |

## Working together

| Work | Why now or later | Completion evidence |
| --- | --- | --- |
| Share a backlog | Plans live with one person and in agent sessions. | Each active task has an issue, an owner and an outcome. |
| Agree Git habits | [Parallel worktrees](../AGENTS.md#parallel-worktrees) covers one person's agents. | A short guide covers splitting work, fixup commits and never rewriting another person's branch. |
| Assign scientific sign-off | Two people could change related claims at once. The [review policy](../packages/knowledge-base/README.md) does not name an editor. | One editor owns the knowledge base. Someone other than the author checks each changed claim against its source. |
| Record decisions | Reasons for past choices are spread across guides and commit messages. | Choices that are hard to reverse have a dated record with the rejected options. |
