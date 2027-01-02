<claude-mem-context>
# Memory Context

# [gumroad-published] recent context, 2026-07-22 9:26am GMT-5

Legend: 🎯session 🔴bugfix 🟣feature 🔄refactor ✅change 🔵discovery ⚖️decision 🚨security_alert 🔐security_note
Format: ID TIME TYPE TITLE
Fetch details: get_observations([IDs]) | Search: mem-search skill

Stats: 50 obs (18,095t read) | 406,692t work | 96% savings

### May 11, 2026
S61 Configure Postly social media integration for Gumroad webhook and prepare deployment (May 11 at 11:12 PM)
S60 Integrate Postly API into gumroad-published project; configure multi-platform social media distribution for GPT Chain brand ecosystem (May 11 at 11:12 PM)
S62 Audit Postly webhook pipeline architecture and identify deployment readiness gaps (May 11 at 11:17 PM)
S63 Refactor Postly multi-platform webhook integration to use per-platform captions from AI POVs DB instead of single caption/media sent to all platforms (May 11 at 11:20 PM)
S64 Refactor Postly webhook integration to read from AI POVs Database with per-platform social media overrides; resolve git/filesystem issues and push to feature branch (May 11 at 11:40 PM)
S65 Status check on gumroad-published project setup — branch exists remotely but local clone missing (May 11 at 11:57 PM)
### May 13, 2026
S92 Verify why publishing is failing and ensure ngrok is running for testing (May 13 at 7:47 AM)
### May 24, 2026
1358 10:46a 🔵 Gumroad Publishing Pipeline Architecture
1359 10:47a 🔵 Meme Generator Notion Page Structure (Published Example)
1360 " 🔵 Gumroad API Response Structure for Published Product
1361 " 🔵 GPTChain Workflow JSON Structure (Template Format)
1362 10:48a 🔵 Gumroad API Sales Metrics and Offer Codes
1363 10:52a 🔵 Gumroad API product endpoint schema inspection
1364 10:55a 🔵 Gumroad API routing structure for product resources
1365 10:57a 🟣 Add tags support to product draft creation
1366 " 🟣 Integrate default tags into product publication workflow
1367 " ✅ TypeScript compilation successful for tag support implementation
1368 " ✅ Gumroad publisher service started with tag support implementation
1369 10:58a 🔵 Notion page contains all required media assets for product creation
1370 10:59a 🟣 Extract additional media assets from Notion page parser
1371 " 🟣 Create local visual asset download service
1372 " 🟣 Integrate visual asset download into product publication workflow
1373 " 🔴 Missing compiled output for local-visuals.service module
1374 " 🔵 Local visuals service successfully compiled to dist/
1375 " 🔵 Visual asset download service tested and working end-to-end
1376 11:00a ✅ Gumroad publisher service restarted with visual download feature
1378 11:03a 🔵 Batch visual asset backup completed successfully for all 4 published products
1379 11:06a 🟣 Create markdown to HTML converter for Gumroad product descriptions
1380 11:07a 🟣 Integrate markdown-to-HTML conversion into Notion page parser
1381 " ✅ Redirect visual asset downloads to user Downloads folder
1382 " 🔴 Missing compiled output for markdown.service module
1383 " ✅ Visual assets migrated to user Downloads folder
1384 11:08a 🔵 Markdown-to-HTML converter tested and working successfully
1385 " ✅ Gumroad publisher service restarted with markdown conversion integrated
1386 11:50a 🔵 Postly queue configuration and rate limiting structure
1387 11:51a 🔵 API rate-limit header inspection across Gumroad, Notion, and Postly
1388 " 🔵 API rate-limit header exposure across all three services; Postly endpoint returns 404
1389 " 🔵 Postly, Gumroad, and Queue service implementations reveal rate-limiting constraints
1391 11:55a 🔵 System architecture: HTTP server, Notion-based queue, Gumroad and Postly publishing flows
1392 " 🔵 Gumroad publishing Notion database schema: 24 properties including status tracking and action buttons
1393 " 🟣 Gumroad autopilot feature implemented with daily quota enforcement
1394 11:57a 🟣 Gumroad autopilot quality gates: Only publish products with complete required metadata
### May 25, 2026
1399 6:18a 🔵 Gumroad autopilot publish flow: conditional publication based on completeness
1400 6:19a 🟣 Add GUMROAD_AUTOPILOT_PUBLISH_LIVE flag to control draft vs. live publishing
1401 " ✅ Server deployed with GUMROAD_AUTOPILOT_PUBLISH_LIVE=false configuration active
### May 28, 2026
1411 9:29a 🔵 Notion-to-Gumroad pipeline processes Landing Page Copy as markdown converted to HTML
1412 " 🔵 Gumroad API integration implements full publish workflow via multipart S3 upload
1413 " 🔵 Autopilot state tracking persists daily publication metrics by Notion page IDs
1414 " 🟣 Add updateProductDescription method to GumroadService for post-publication description updates
1415 " 🔵 Audit confirms all 24 published Gumroad products have Landing Page Copy markdown ready for description updates
1416 9:35a 🟣 Batch updated all 24 published Gumroad products with markdown-converted Landing Page Copy descriptions
### Jun 3, 2026
1490 3:39p 🔵 Gumroad Autopilot System Actively Publishing Products
### Jun 14, 2026
1569 11:52a 🟣 Daily Publisher Operations Reporter with Auto-Commit
1570 11:53a 🟣 LaunchAgent Scheduler for Daily Publisher Commits
1571 " 🔵 Daily Publisher Report Generator Validated with Live Data
1572 " 🟣 Daily Publisher Commit Successfully Deployed to GitHub
1573 " 🟣 Daily Publisher LaunchAgent Activated in macOS

Access 407k tokens of past work via get_observations([IDs]) or mem-search skill.
</claude-mem-context>

# Agent rule

Precedence, highest first:
1. Ignacio's rules in this file and in the task prompt.
2. The stricter human gate. If two rules disagree about asking a person, the one that asks wins.
3. poteto-mode (pstack) for models, delegation and code workflow.

Code
- Use poteto-mode for features, root-cause bug fixes, autonomous runs and session pickup. Report failing-then-passing evidence. Use show-me-your-work for long or overnight runs.
- Push directly to `main` in small commits. This is Ignacio's standing grant of 2026-10-19 and it covers exactly that. Skip every pull request, worktree and PR-opening step in any playbook.
- Nothing goes live, is published, sent, posted or bought without Ignacio's own words. Draft it and stop. Never turn on a `*_PUBLISH_LIVE` flag.
- Commits, code and comments in English. Chat replies in Spanish, answer first, short and plain.
- Every claim carries its evidence or is labelled measured, inferred or guess. Never invent data.

Web, directories, design and external review
- Look with your own eyes: load the real URL, check phone and desktop widths, give the link.
- Source over memory. Reuse before build. No fat. Study the best examples before designing.
- Agent first for anything with an MCP or API surface.
- For PRs to external awesome lists, draft the PR and review notes. Ignacio sends.

## API usage and anti-abuse

These are conservative internal limits, set on 2027-01-01. They are not limits published by GitHub. Count them per authenticated account across every agent, repository and machine, including organization repositories accessed with that account. GitHub does not publish separate daily repository, pull request or push quotas.

1. **Serialize and pace writes.** Allow at most 1 concurrent GitHub write per account, including pushes, repository creation, pull requests, issues and releases. Wait at least 1 second between mutating requests; agents wait 3 to 5 seconds. Use the shared helper in this app and, on the fleet box, `/workspace/lab/bin/gh-safe`.
2. **Cap new repositories and pull requests.** Create at most 3 new repositories per account per rolling 24 hours, at most 3 pull requests per account per hour, and at most 10 pushes per account per hour. Open one issue and one pull request per work round.
3. **Batch commits.** Make small, logical local commits, then push them together once at the end of the round. Push again only to fix CI or review feedback. Never make empty commits or artificial activity.
4. **No create-and-delete loops.** Do not repeatedly create and delete repositories, branches, issues, pull requests or posts. Check whether an existing resource can be reused before creating one. Delete only with the required approval.
5. **Back off.** For retryable failures, use exponential backoff with jitter: base 1 second, double each time, cap 60 seconds, at most 5 retries. Honor `Retry-After` even when it is longer than 60 seconds. For a GitHub secondary limit without `Retry-After`, wait at least 60 seconds. When `X-RateLimit-Remaining` is below 10% of `X-RateLimit-Limit`, stop requests to that resource until `X-RateLimit-Reset`. Do not retry ordinary permission errors. After the retry limit, stop and report.
6. **Use a separate automation identity.** Run unattended automation through a least-privilege GitHub App or a dedicated machine account created by a human, not the personal account. Do not rotate tokens or accounts to evade limits.
7. **Stop when an account is flagged.** If an account is suspended, flagged or unexpectedly unavailable, stop all requests and automation against it, notify Ignacio and do not try another credential to get around the restriction.
8. **Third-party publishing APIs.** The same approach applies to Typefully, Postly, Zernio, Postiz, Composio, Notion, Luma, Gumroad, LinkedIn, X and every other external publishing API. Follow each provider's documented limits, honor HTTP 429 and `Retry-After`, keep one write at a time per account, and batch work. Never automatically retry a POST or other write after a timeout, network error, 429 or 5xx without first checking the remote state or using the provider's idempotency key. If the state is unknown, stop and ask for review.
9. **Use the wrapper on the box.** Run box writes as `/workspace/lab/bin/gh-safe gh ...`, `/workspace/lab/bin/gh-safe git push ...` or `/workspace/lab/bin/gh-safe -- gh api ...`. See `/workspace/lab/bin/gh-safe.md`. The wrapper is opt-in and does not change other bots' skills.

Sources: [GitHub REST API rate limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api), [best practices](https://docs.github.com/en/rest/using-the-rest-api/best-practices-for-using-the-rest-api), [Acceptable Use Policies](https://docs.github.com/en/site-policy/acceptable-use-policies/github-acceptable-use-policies) and [machine accounts in the Terms of Service](https://docs.github.com/en/site-policy/github-terms/github-terms-of-service).
