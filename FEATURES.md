# Features

## Inbox & conversations

- Unified inbox — sidebar with search, filters (label, WhatsApp line, human-handling-only), and per-line routing; chats load in pages of 25 and older chats stream in as you scroll
- Threads are per WhatsApp line — the same contact on two connected numbers is two conversations (pre-fix merged threads are left as-is)
- Thread view — message history with infinite scroll, AI reasoning insights with knowledge references, timeline-style handoff markers
- Manual replies — compose text and media; outbound sends show delivery confirmation; replying manually from the app on an AI-handled chat automatically switches it to Human handling and logs a "You replied from the app" marker in the thread
- Dry-run replies — while a line is in Dry run mode, the AI drafts replies for real traffic and shows them in the thread as gray "Dry run · Not sent" bubbles (with the same operator reasoning); nothing is delivered to the customer, drafts remain visible after the line goes Live, and drafts never count as AI replies in Reports
- AI / Human toggle — per-conversation control over automated vs manual replies
- Handoff WhatsApp notify — when a chat switches to human handling, chosen verified teammates get a WhatsApp alert with reason, customer phone, WhatsApp line, workspace, and a dashboard link to open the conversation
- Conversation labels — apply workspace labels; filter inbox by label
- Report as wrong — flag a conversation from the thread header "Report" button with a required reason; report history shows inside the dialog; reports land in Reports → Reported conversations
- Delete conversation — permanently remove thread, messages, and AI history (CRM contact preserved)

## Reports

- Agent performance — workspace summary cards (total conversations, conversations handled by agent, total messages, AI replies, handoffs, handoff rate, technical errors, reported errors) and a per-agent table (conversations, AI replies, handoffs, handoff rate, chats still in human mode); handoff topics ranked by volume; filter by From/To date (defaults to last 7 days) and by agent; metric and column definitions behind info hints
- Reported conversations tab — full history of conversations reported as wrong (date reported, conversation link, contact, reason, reported by, agent), filtered by the same date window and agent; metrics count reports on the date submitted
- Technical errors — outbound WhatsApp sends that fail after retries (agent or manual) are persisted as failed messages, counted under Technical errors (agent- or workspace-scoped), and are hidden from threads and AI context

## AI agents

- Agent profiles — create, rename, and archive configurable agents with custom behavior instructions
- Multi-model — powered by OpenRouter; plug in any supported LLM
- Inline saves — per-section save buttons when settings change; transient success feedback
- Operator insights — dashboard-only explanation of what grounded each AI reply, plus knowledge references (context, templates, skills, handoff) that link to Knowledge when the item still exists; knowledge-backed turns must cite refs (`knowledge_used`), greetings omit them. Each ref names its group and the specific fact, template, or topic used, so a chip reads `Fact · Operating Hours` for flat facts (or `Context · Group › Fact` for legacy multi-fact groups) and clicking it opens that item on the Knowledge page
- Per-connection attach — bind an agent to one or more WhatsApp lines from Agent setup; Inactive / Testing / Dry run / Live modes stay per connection
- Tasks — when an agent has multiple attached lines, pick which WhatsApp connection the task sends on
- Inbound processing — debounced AI runs per conversation; only text and images reach the model
- Failed AI runs — when an internal AI error occurs (a thrown run, or `execute_code` / a nested catalog tool that still returns `ok: false` — a later successful retry does not count), the customer gets no reply: the runtime drops the draft reply, the chat switches to human handling, the thread shows an operator-only AI error event with a short non-technical summary (customers never see it) while the full error detail is recorded in Agent Logs, and team members ticked for AI error alerts on Settings → Team are notified (default: nobody); a provider rejecting replayed history (stale signed thinking blocks) is recorded in Agent Logs and retried once without volatile history parts, and only a failed retry counts as an error
- Dry runs — per-connection mode that runs the real inbound pipeline (debounce, history, tools, reasoning) on live traffic but persists replies as drafts in the thread instead of sending them; handoffs, unsupported media, and internal errors show operator-only "Dry run · would hand off" / "Dry run · AI error" notes while the full error detail lands in Agent Logs, without switching conversation handling or notifying teammates, drafts become part of the agent's conversation history so going Live continues naturally, and drafts are excluded from Reports, inbox previews, and AI context
- Business time — every agent run receives the workspace timezone and current business-local time; relative dates ("tonight", "tomorrow") and time-specific requests are reasoned in that timezone, and the agent must check opening hours or availability from workspace knowledge before confirming any time; it offers alternatives or hands off instead of guessing
- Custom tools — TypeScript modules in Tool Catalog; compiled on save, run in isolated-vm with SSRF-guarded `fetch`. At agent runtime they are not discrete ToolLoop tools: the model calls builtin `execute_code` and invokes attached catalog tools via `callTool(toolKey, input)` inside one script (code mode for multi-step API work); the same sandbox exposes `readLinkedDoc` and allowlisted `composioExecute` for references (Knowledge → Assets) / Google Drive
- AI tool draft — on Create tool, Generate with AI (Execute code row) drafts name, description, required env, and execute code from pasted API examples or instructions; review before save
- Workspace secrets — Settings → Secrets stores encrypted env values as `ctx.env` at tool runtime
- Built-in tools — platform tools (schedule tasks, handoff, labels, load skills, execute_code) always on; WhatsApp replies come from structured `messages` (up to 3 bubbles) sent by the runtime after the agent run
- Demo tool — new workspaces get a seeded `get_weather` custom tool (Open-Meteo, no API key); agents call it through `execute_code`
- Evals — per-agent test cases (manual create, Inbox → Eval capture, or Knowledge → Context / Response templates / Human handoff → Eval). Spec agent drafts cases with the agent’s business context (profile, behavior, attached workspace facts); from conversation reports cases are ready immediately (Not run until you Run); from knowledge, Spec invents the conversation while expected reply comes from the template answer or context body; from handoff topics, Spec invents the conversation and Run scores whether `handoff_to_human` was called with that topic; edit title/expected reply or chat turns; delete cases; Run replays the same production agent loop without WhatsApp send; Judge scores pass/fail into run history and answer analysis. Per-eval Schedule tab sets a daily/weekly/monthly cadence in the operator’s timezone; Turn off stops future runs without deleting the cadence or history, Turn on resumes; a calendar icon marks evals with an active schedule; scheduled runs appear on that tab (page of 5); email one workspace member only when a scheduled run fails or errors; the sidebar has a per-agent master switch — turning an agent’s evals off dims the agent in the picker and its cases, blocks Run, and pauses every schedule (each schedule keeps its own switch on) until turned back on

## Knowledge base

- Knowledge page — Drive-style flat library at `/knowledge`: every fact and every file/reference is one tile in a searchable grid (7 rows × 5 columns per page) with Can be sent and Needs attention filters beside the search (Needs attention = may be outdated (90 days) or not attached to any agent; Can be sent = upload files the agent may send). Sendable files stand out with a solid primary icon tile (facts and references use the lighter mint tile); references (re-read at chat time) never get it. Header actions share one row: Add fact (name + body), Add doc or asset (upload or Google Drive reference, AI drafts the description), and Import docs. Clicking a tile opens an edit dialog (fact name/body; file description) with dirty-gated Save and a two-step Delete; reply citation chips deep-link to `?item=<id>` and open that item
- Knowledge storage — facts are context entries and files are assets; new items live in singleton groups (one group per item) so agent attach (Profile → Attached knowledge / Capability), citations, evals, and Import docs keep working unchanged. Legacy multi-item groups are flattened into per-item singleton groups automatically during deploy (the `migrate` step), with agent attach lists remapped — groups are invisible plumbing
- Response templates / Human handoff — keep their group editors at `/knowledge?tab=templates` and `/knowledge?tab=handoff` (deep-linked from agent setup, Reports, and citation chips)
- Import docs — Knowledge page action: pick an agent, upload PDF/CSV/Markdown (up to 20 MB per file, 5 files), AI drafts context/skills/templates in one background job at a time, review when ready (accept/discard per group or item, add one-by-one or all accepted), then attach to that agent; reopen Import docs to continue (one-shot draft path; separate from references); accepted facts appear as tiles on the Knowledge page
- Asset groups — Add doc or asset creates a singleton asset group and reuses the asset add flow: Upload (Sendable file or Reference) or Google Drive link; AI drafts a detailed internal description of the file's contents after the pick (editable; describes the file, never how to use it). Regenerate rewrites one item for review. Files and references appear as tiles; attach groups per agent on Profile → Capability
- References — a reference (uploaded file or Google Drive link) is re-read at chat time via `execute_code` (`readLinkedDoc` / allowlisted Composio Drive tools), so spreadsheets stay fresh — Google Sheets are exported as full workbooks (every tab), not first-sheet CSV only; Drive picks must sit inside the Connect access boundary (folders rejected); the agent never sends a reference on WhatsApp
- Workspace context — flattened into fact tiles; entries keep their per-group caps under the hood
- Response templates — canned Q&A pairs used as authoritative replies (Knowledge → Response templates); list rows show entry count vs group limit; editor shows last-updated / used-by hints
- Handoff topics — escalation definitions for when to transfer to a human (create/edit groups on Knowledge → Human handoff; attach groups to an agent on Profile → Attached knowledge → Topics that need a human so they are included in the agent prompt with entry ids for `handoff_to_human`; from a group, Handoff settings can also attach agents and choose notify people); list rows show topic count vs group limit; editor shows last-updated / used-by hints
- Handoff notify people — via the Handoff settings dialog on a topic group, pick one or more teammates with verified handoff phones for the selected agents; each gets an alert from the conversation’s WhatsApp line when they registered on that same line; saved notify people whose phone is no longer verified are flagged in the dialog and must be unchecked before saving
- Skills — markdown playbooks for specialized workflows (Agent → Skill Catalog)
- Auto-assign labels — agent can classify conversations with workspace labels
- Agent attach — Agent setup tabs: **Profile** (name/behavior/connections), **Attached knowledge** (individual facts, reply templates, handoff topics), **Capability** (individual files and references, tools, skills). All attach rows are per-item from the flat Knowledge library and link to the Knowledge page

## Contacts (CRM)

- Contact directory — paginated table with name, phone, notes/metadata
- Search & filters — by name, phone, additional info, test contacts only
- Add / delete — create contacts; cascading delete removes conversations and agent history
- Test contact toggle — mark contacts as Test for Testing AI mode

## WhatsApp connections

- Connection manager — cards per session with live status, display name, phone
- First-party Baileys — lightweight Node service on Baileys v7 (no headless browser)
- QR pairing — scan QR to link a number; sessions persist across restarts
- AI reply mode — per-connection: Inactive, Testing (test contacts only), Dry run (drafts replies in the inbox; nothing is sent), or Live
- Activity sheet — recent connection/disconnection events
- LID resolution — WhatsApp privacy identifiers resolved to phone-number JIDs
- Connection check — Test connection asks the live WhatsApp session whether the number is still signed in; a stale Authorized card flips to Not Authorized (with an activity event) when the check confirms it is offline
- Guarded deletion — the delete dialog shows a fresh live status and the attached agent (Delete stays disabled while that check runs); deleting a live line attached to an agent is blocked with a link to the agent's setup so the line is detached first. Dead or unattached lines delete normally
- Disconnect handling — when WhatsApp reports the device unlinked, the card is marked Not Authorized and the connection row is removed; scheduled tasks using that line are cancelled first

## Connect Apps

- Apps tab — Connect → Apps (alongside WhatsApp); Google Drive via Composio OAuth (`COMPOSIO_API_KEY`); one Drive account per workspace (`workspace_<id>`)
- Drive access boundary — after connect, setup chooses Entire Drive, a folder, or one file; Knowledge → Assets live-doc listing/linking (and agent reads) stay inside that jurisdiction (app-enforced; OAuth itself is still account-level)
- Drive references — Knowledge → Assets can pick Drive files only within Connect access (folders rejected as references); agent reads via Composio inside code mode (read-only tool allowlist)

## Scheduled tasks

- Task list — paginated table with status, search, and filters
- One-time schedules — local datetime + timezone, converted to UTC
- Targeting — one CRM contact, contactless batch, or via agent tools
- Manual stop — cancel active tasks; pending pg-boss jobs cancelled
- Public API — server-to-server `POST /api/tasks` with key auth and host guard (kept for existing integrations; no longer documented in the UI — MCP is the only user-facing connection surface, with `/api/public/*` serving as its internal transport)

## MCP server (AI clients)

- Ships in-repo as `mcp/` — a stdio MCP server that talks to your instance's internal `/api/public/*` transport with a workspace MCP key (setup and usage in the app under **Settings → MCP**, and in `docs/mcp.md`)
- In-app MCP guide — **Settings → MCP** page: the **MCP** tab (default) shows copy-paste agent install instructions (works with Claude Code, Codex, Cursor, OpenCode, Grok Build, and other local MCP-capable clients; generated with the current server URL and embeds a just-created key), step-by-step manual setup (including Claude Desktop), a copy-ready client config with the current server URL (embeds a just-created key), environment variables, tools table, example prompts, troubleshooting, and security notes; the **MCP keys** tab creates and revokes keys. Raw HTTP API docs are not shown
- Login & workspace scope — workspace MCP keys (**Settings → MCP → MCP keys**). One key belongs to one workspace; use one MCP entry per workspace for multi-workspace hosts. The old `/settings/api` path redirects to `/settings/mcp`
- Knowledge management — `knowledge_search`, `knowledge_get`, `knowledge_save` (create or update in place; facts, reply templates, handoff topics), `knowledge_delete` (requires explicit `confirm: true`; single-item groups are detached from agents on delete). Files/references are searchable/read-only; agent attach/detach stays a dashboard action
- Read-only context — `agents_list`, `agents_get` (connections + attached knowledge items), `contacts_search` / `contact_get` (contact, lead status, conversations), `conversations_list`, `conversation_get`, `messages_get` (latest messages)
- Connection check — `whoami` returns workspace name and key label/prefix/expiry; errors map to short guidance (invalid/expired key, forbidden host, unreachable server), with raw detail in stderr and in tool output when `SENQO_DEBUG=1`
- Host guard + rate limits — same production host allowlist as `/api/tasks`; public endpoints limited to 120 requests/minute per IP and path

## Team & settings

- Workspace profile — display name, timezone (IANA, defaults to UTC; drives the agent's current time and hours checks), storage usage breakdown, 10 GB default quota
- MCP keys — create, list, delete workspace keys with optional expiry under Settings → MCP → MCP keys (these authenticate the MCP server)
- Workspace secrets — encrypted key/value pairs for custom tool `requiredEnv`
- Team — workspace owners and admins add existing Senqo users to a workspace; unregistered emails are rejected with a clear error. Owners and admins change member roles between Member and Admin via the role picker; blocked targets (members acting, other admins, the owner) keep a greyed-out picker
- Handoff phone registration — owners and admins (or the member themselves) register a personal WhatsApp number on Team per connected WhatsApp line, confirm with a dashboard OTP sent from that line only; the same personal number needs a separate registration for each line that should alert them
- AI error alerts — on Team, tick Receive AI error alerts for a member with a verified handoff phone (confirm dialog on opt-in; owners can tick anyone, members themselves); when an internal AI error prevents a reply, ticked members get a WhatsApp alert from the conversation's line, while the chat switches to human handling with no customer reply (default: nobody)
- Current workspace indicator — the sidebar footer workspace row shows the active workspace name (collapsed: its initial avatar) and links out to the workspace chooser; the mobile navigation sheet carries the same row, and Settings → Workspace name changes update the shell immediately
- User profile — name fields; password change
