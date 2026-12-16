---
name: radar-refresh
description: Start a fresh Competitor Radar crawl and follow its progress. Use when the user says "refresh my report", "crawl now", "re-check my site", "I just fixed it, check again" or when the data is more than 2 days old and the user wants current numbers.
---

# Refresh

Start a new crawl and report its progress.

## Steps

1. Call `list_projects` (ask which website if there are several).
2. Confirm with the user before starting. A refresh uses one run from their plan and can only be started once every 30 minutes.
3. Call `start_crawl`:
   - Use mode `recrawl` (the default) to re-read every site.
   - Use mode `full` only if the user wants to look for new competitors as well.
4. Read the result:
   - If the key is read-only, tell the user to make a key with "can start crawls" ticked on the Connect to Claude page of Competitor Radar.
   - If the result says `tooSoon` or `busy`, pass on its message.
5. Call `crawl_progress` once and report the percent and the time left. Do not poll in a loop. Tell the user to ask again in a few minutes.
6. When the progress shows `complete`, run the `radar-brief` steps to show the new numbers.
