# Claude plugin and connector

Competitor Radar can be used from Claude through a plugin. The plugin is a thin package: it holds a connector setting and four skills. All of the crawling, scoring and history stays in the app.

## Pieces

| Piece | Where | What it does |
|---|---|---|
| API keys | `supabase/migrations/0028_api_keys.sql`, `lib/apikeys.js`, `app/api/keys/route.js`, `app/connect/page.js` | Personal keys. Only a hash is stored. A key is read-only, or can also start crawls. There is a maximum of 10 active keys per person. |
| Connector (MCP) | `app/api/mcp/route.js`, `lib/mcp/protocol.js`, `lib/mcp/tools.js`, `lib/mcp/views.js` | Stateless MCP over HTTP. It offers ten tools: list_projects, get_scorecard, list_issues, explain_issue, get_competitors, get_keywords, get_robots, get_contacts, start_crawl and crawl_progress. |
| Shared logic | `lib/projectData.js`, `lib/runRequest.js`, `lib/explain.js` | The same data loading, "Crawl now" rules and fix texts as the website, so Claude and the report always agree. |
| Plugin package | `plugin/` and `.claude-plugin/marketplace.json` | The connector setting (`plugin/.mcp.json`) reads the key from `COMPETITOR_RADAR_API_KEY`. The skills are radar-brief, radar-fix-plan, radar-compare and radar-refresh. |

## Security model

- **Key checks.** Every request looks up the key by its SHA-256 hash, and a revoked or unknown key gets a 401.
- **Project access.** Every project tool re-checks the key owner's current role with `project_role_for()`. Unknown and forbidden projects both return 404. `start_crawl` additionally needs a key with crawl scope, the member role and a verified project.
- **Rate limits.**
  - 300 calls an hour per key.
  - 6 crawl starts a day per key.
  - The per-address limit applies before the key is looked up.
  - A crawl start also passes the website's 30-minute rule and the plan's run check (`requestRun`).
- **Untrusted text.** Text from crawled sites is cleaned of control and direction-override characters, capped in length, and labelled as untrusted data in results and in the server instructions.
- **Errors.** Tool errors return only safe messages. Unexpected errors are generic.

## To go live (needs the owner's approval)

1. Apply `0028_api_keys.sql` to production. It is additive: it creates one table and touches nothing else.
2. Deploy.
3. Run `bash scripts/publish-public.sh`, so that `/plugin marketplace add pranay-stack-uoto/competitor-radar` finds the plugin. The public repo is the marketplace.

## Not supported yet

The claude.ai website and the Claude apps add custom connectors through OAuth sign-in, not API keys. Supporting them needs an OAuth authorization server (Supabase Auth's OAuth server or our own). Until then the plugin is for Claude Code.
