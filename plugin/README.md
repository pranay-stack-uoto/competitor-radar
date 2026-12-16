# Competitor Radar for Claude

Ask Claude about your Competitor Radar data in plain language: your scores and rank, who is beating you and why, which keywords you win or lose, and what to fix first, with the exact pages. You can also start a fresh crawl.

## Install (Claude Code)

1. In Competitor Radar, open **Claude** in the top bar and make a key. Tick "can start crawls" only if you want Claude to be able to refresh your data, because each refresh uses one run from your plan.
2. Make the key available to Claude Code: add `export COMPETITOR_RADAR_API_KEY=crk_...` to your shell profile and open a new terminal.
3. In Claude Code, run:
   ```
   /plugin marketplace add pranay-stack-uoto/competitor-radar
   /plugin install competitor-radar@competitor-radar
   ```

## What you get

- **Tools:** `list_projects`, `get_scorecard`, `list_issues`, `explain_issue`, `get_competitors`, `get_keywords`, `get_robots`, `get_contacts`, `start_crawl`, `crawl_progress`.
- **Skills:**
  - `radar-brief` is a weekly brief.
  - `radar-fix-plan` gives a prioritised fix plan.
  - `radar-compare` compares you with one competitor.
  - `radar-refresh` starts a crawl and follows its progress.

## Privacy and safety

- A key sees exactly the projects you can see in Competitor Radar. If you leave an organisation, its projects drop out of your key.
- Keys are stored only as a hash. You can revoke one at any time on the same page.
- Text collected from other websites is marked as untrusted data in every result.
