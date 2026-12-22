# Senqo MCP server

Senqo ships with a **Model Context Protocol (MCP)** server so an AI client — Claude Desktop, Cursor, Claude Code, or any MCP-capable client — can work with one workspace's knowledge, agents, contacts, and conversations.

The MCP server runs as a small local process on **stdio** and talks to your Senqo instance over HTTP using a workspace MCP key. It never connects to the database directly. MCP is the only user-facing integration surface — the HTTP endpoints the MCP server uses are internal transport.

> **In the app:** open **Settings → MCP** for copy-paste agent install instructions (works with Claude Code, Codex, Cursor, OpenCode, Grok Build, and other local MCP-capable clients), manual setup steps (including Claude Desktop), a copy-ready client config snippet, the tools table, examples, and troubleshooting. This file is the full reference.

- **Read/write:** knowledge items (facts, reply templates, handoff topics) can be searched, created, updated, and deleted.
- **Read-only:** agents and their attached knowledge, contacts/leads, conversations and messages. File/reference knowledge items are searchable and readable but cannot be uploaded or edited through MCP yet.
- **Not available:** sending messages, changing agent behavior or attachments, operator/AI logs.

---

## Tools

| Tool | What it does |
| --- | --- |
| `whoami` | Checks the connection; returns the workspace name and the key's label, prefix, and expiry. |
| `knowledge_search` | Searches facts, reply templates, handoff topics, and files/references by text. Every item lists `attachedAgents` (which agents use it) and `needsAttention`. |
| `knowledge_get` | Returns one knowledge item by id, including its full body and attached agents. |
| `knowledge_save` | Creates a knowledge item (no `id`: needs `type`, `title`, `body`) or updates an existing item in place (`id` + `title` and/or `body`). Types: `fact`, `template`, `handoff`. |
| `knowledge_delete` | Permanently deletes a knowledge item and detaches it from agents. Requires `confirm: true` — the tool refuses otherwise. |
| `agents_list` | Lists agents in the workspace and whether a WhatsApp line is connected. |
| `agents_get` | Returns an agent's connections and the individual knowledge items attached to it. |
| `contacts_search` | Searches contacts/leads by name or phone (paginated). |
| `contact_get` | Returns a contact's details, lead status/source (when a lead exists), and its conversations. |
| `conversations_list` | Lists or searches recent conversations. |
| `conversation_get` | Returns a conversation's header (contact, line, handling mode) and latest messages in order. |
| `messages_get` | Returns only the latest messages of a conversation (up to 100). |

---

## 1. Create an MCP key

1. Open your Senqo dashboard → **Settings → MCP → MCP keys** (the setup guide is on the **MCP** tab).
2. Create a key with a descriptive label such as `mcp` (expiry is optional).
3. Copy the key shown once (`sk_senqo_…`).

Each key belongs to **one workspace** — the workspace that was active when you created it. It is a full-trust key for that workspace, so treat it like a password: use a dedicated key for MCP, set an expiry if you like, and delete it under **MCP keys** whenever you stop using it.

The in-app config snippet fills in `SENQO_BASE_URL` automatically from the URL you open Senqo at (for example `http://localhost:8080`), so the only values you supply are this key and the path to your `mcp/` checkout.

Using multiple workspaces? Create one key per workspace and add one MCP server entry per key (see [Multiple workspaces](#multiple-workspaces)).

---

## 2. Build the MCP server

The MCP server lives in `mcp/` in the repository. Run these commands on the machine where your AI client runs:

```bash
cd mcp
npm install
npm run build
```

Requires **Node.js 22.12 or newer**.

You can smoke-test the process directly before wiring it into a client:

```bash
SENQO_BASE_URL=http://localhost:8080 \
SENQO_API_KEY=sk_senqo_your_key \
node mcp/dist/index.js
```

It prints a startup line to **stderr** (`[senqo] MCP server v0.1.0 running on stdio …`) and waits for MCP messages on stdin. Press `Ctrl+C` to stop it.

---

## 3. Connect your AI client

### Install with an AI agent (copy-paste)

Instead of editing client configs by hand, copy the instructions from **Settings → MCP** and paste them into your AI agent (Claude Code, OpenCode, Cursor, or any other MCP-capable agent with access to this machine). The prompt embeds your server URL and, when just created, your MCP key. The agent detects which client it is running in, builds the server, adds a `senqo` server using that client's native MCP config or CLI, verifies the connection with `whoami`, and reports what it changed. If you use Claude Desktop or prefer hand-edited configs, use the manual setup below.

The in-app prompt follows this template — replace the URL, key, and checkout path if you copy it from here:

```text
Install the Senqo MCP server in the AI client you are running in.

Values:
- Senqo server URL: http://localhost:8080
- MCP key: sk_senqo_your_key
- Senqo repository checkout: /absolute/path/to/senqo-wa — if you are already running inside the Senqo repository, use that checkout path instead; otherwise locate the checkout on this machine (the directory containing mcp/package.json) or ask me for its path. Do not use this placeholder literally.
- Requires Node.js 22.12 or newer

Steps:
1. Confirm the Senqo checkout path and that Node.js 22.12 or newer is available. If Node is installed via a version manager (nvm, fnm, volta, asdf), resolve the absolute `node` binary path and use it as the command below.
2. Build the MCP server if needed:
   cd /absolute/path/to/senqo-wa/mcp && npm install && npm run build
3. Detect which AI client or platform you are running in (for example Claude Code, Cursor, OpenCode, Codex, Grok Build, Devin Desktop, or another MCP-capable local client).
4. Add a server named "senqo" using that client's native MCP configuration or CLI (for example `claude mcp add`, `codex mcp add`, `opencode mcp add`, `grok mcp add`, or the client's config file). Preserve any existing servers and settings. Use this server definition, replacing the checkout path with the real path and adapting it to the client's schema if needed (for example OpenCode V2 uses `mcp.servers.senqo` with `type: "local"`, `command` as an array, and `environment`; Codex and Grok Build use `[mcp_servers.senqo]` in config.toml):
{
  "command": "node",
  "args": ["/absolute/path/to/senqo-wa/mcp/dist/index.js"],
  "env": {
    "SENQO_BASE_URL": "http://localhost:8080",
    "SENQO_API_KEY": "sk_senqo_your_key"
  }
}
   Prefer a user/global or local scope so the API key is not committed to the repository. For GUI clients that may not inherit your shell PATH, use the absolute path to `node`.
5. Verify the connection after reloading/reconnecting if needed: confirm the client lists "senqo" as connected and call the `whoami` tool. Expected result: the workspace name and key label/prefix.
6. Report the config file or command you changed and how to restart or reload the client.

The Senqo MCP server is a local stdio process and must run on the same machine as your AI client. Web/cloud clients (for example Grok bot on grok.com, claude.ai, ChatGPT web, or Cursor Cloud Agents) cannot install or use a local stdio server: if you are running in one of those, or cannot identify this client or its MCP configuration, or cannot edit config files or run commands from it, do not guess: say so and give me the exact config snippet and manual steps for a local MCP client on my machine instead. Do not print the full API key in your reply.
```

If no key was embedded yet, the in-app prompt leaves `sk_senqo_YOUR_KEY` as a placeholder and tells the agent to ask for the real key before writing config.

### Manual setup

Add an entry to your MCP client's server configuration. Use the absolute path to your checkout's `mcp/dist/index.js`:

```json
{
  "mcpServers": {
    "senqo": {
      "command": "node",
      "args": ["/absolute/path/to/senqo-wa/mcp/dist/index.js"],
      "env": {
        "SENQO_BASE_URL": "http://localhost:8080",
        "SENQO_API_KEY": "sk_senqo_your_key"
      }
    }
  }
}
```

Restart your AI client after saving the config.

Typical config locations:

- **Claude Desktop:** `~/Library/Application Support/Claude/claude_desktop_config.json` (macOS) or `%APPDATA%\Claude\claude_desktop_config.json` (Windows).
- **Cursor:** `.cursor/mcp.json` in the project or `~/.cursor/mcp.json` globally.
- **Claude Code:** project `.mcp.json` or `claude mcp add`.
- **OpenCode:** `opencode mcp add`, or the `mcp.servers` entry in `opencode.json` (project) / `~/.config/opencode/opencode.json` (global) — use `"type": "local"`, `"command": ["node", "/absolute/path/to/senqo-wa/mcp/dist/index.js"]`, and `"environment": { "SENQO_BASE_URL": "…", "SENQO_API_KEY": "…" }`. Older OpenCode versions may use top-level `mcp.<name>` instead of `mcp.servers.<name>`.
- **Other MCP clients:** use the same command, args, and env values in that client's native MCP config, or paste the copy-paste agent instructions above.

### Environment variables

| Variable | Required | Meaning |
| --- | --- | --- |
| `SENQO_BASE_URL` | Yes | URL you open Senqo at, e.g. `http://localhost:8080` for local/docker or `https://wa.example.com` for production. The app proxies `/api` to the backend; the in-app config snippet fills this in automatically. |
| `SENQO_API_KEY` | Yes | MCP key from **Settings → MCP → MCP keys**. |
| `SENQO_DEBUG` | No | Set to `1` or `true` to append raw HTTP status/error detail to tool error messages when troubleshooting. |

> **Production host check:** production backends only accept MCP requests whose hostname is listed in `API_URL` (or falls back to `FRONTEND_URL`). Point `SENQO_BASE_URL` at that hostname. Development (`NODE_ENV !== production`) skips the check.

### Multiple workspaces

MCP clients key servers by name. Add one entry per workspace, each with that workspace's key:

```json
{
  "mcpServers": {
    "senqo-acme": {
      "command": "node",
      "args": ["/absolute/path/to/senqo-wa/mcp/dist/index.js"],
      "env": {
        "SENQO_BASE_URL": "https://wa.acme.com",
        "SENQO_API_KEY": "sk_senqo_acme_key"
      }
    },
    "senqo-globex": {
      "command": "node",
      "args": ["/absolute/path/to/senqo-wa/mcp/dist/index.js"],
      "env": {
        "SENQO_BASE_URL": "https://wa.acme.com",
        "SENQO_API_KEY": "sk_senqo_globex_key"
      }
    }
  }
}
```

---

## 4. Using it

Ask your AI client in plain language. Two common flows:

### Fix wrong information given to a contact

> "A customer was told we're open on Mondays — that's wrong, we're closed Mondays. Find Maria Lopez and fix the info we gave her."

What the client does with the tools:

1. `contacts_search` with `"Maria Lopez"` → finds the contact.
2. `contact_get` → sees the contact's lead status and conversations.
3. `conversation_get` / `messages_get` → reads what was actually said.
4. `knowledge_search` with `"Monday"` → locates the fact or reply template that is wrong.
5. `knowledge_get` → confirms the content and which agents use it (`attachedAgents`).
6. `knowledge_save` with `id` and the corrected `body` → updates the item in place; existing agent attachments stay intact.
7. `knowledge_get` → verifies the new content.

If the correct information does not exist yet, `knowledge_save` without an `id` creates a new item. New items are not attached to an agent automatically — attach them in the dashboard (**Agent setup → Attached knowledge**).

### What do we tell customers about restaurant ordering?

> "What info do we give about restaurant ordering?"

What the client does:

1. `knowledge_search` with `"ordering"` → returns matching facts, reply templates, handoff topics, and files with their full text and `attachedAgents`.
2. `agents_list` / `agents_get` → confirms which agents handle conversations and which items they have attached.
3. Answers with the exact knowledge content and which agents use it.

### Deleting knowledge

`knowledge_delete` only runs when the client passes `confirm: true` — the tool description instructs it to ask you first. Deleting a single-item knowledge entry also deletes its container group, which **detaches it from any agents** using it.

---

## 5. Troubleshooting

| What you see | Likely cause | Fix |
| --- | --- | --- |
| Client shows the MCP server as failed / missing env | `env` block omitted or wrong in the client config | Add `SENQO_BASE_URL` and `SENQO_API_KEY` and restart the client. |
| "Authentication failed: SENQO_API_KEY was rejected." | Key deleted/revoked, typo, or from a different server | Copy a current key from **Settings → MCP → MCP keys** (or create a new one). |
| "Authentication failed: the MCP key has expired." | Key passed its expiry date | Create a new key and update `SENQO_API_KEY`. |
| "The Senqo server rejected this request host." | Production host allowlist (`API_URL` / `FRONTEND_URL`) does not include the `SENQO_BASE_URL` hostname | Use the same public hostname the app is served on, and make sure the backend's `API_URL` (or `FRONTEND_URL`) matches. |
| "Could not reach the Senqo server at …" | Server not running, wrong URL/port, or network/firewall | Check `SENQO_BASE_URL` and that the Senqo server is running; fix the URL if needed. |
| "Not found in this workspace. Check the id…" | Item/conversation/contact belongs to another workspace, or was deleted | Remember each key is bound to one workspace; search again with the right workspace entry. |
| Results are from the wrong workspace | Key belongs to a different workspace than expected | Create a key while the desired workspace is active and use it in the matching MCP entry. |
| Need more detail | — | Set `SENQO_DEBUG=1` in the MCP server env and retry; errors then include the HTTP status and error code. |

---

## 6. Security notes

- MCP keys are stored hashed server-side and can be revoked at any time in **Settings → MCP → MCP keys**.
- MCP client config files store `SENQO_API_KEY` in **plaintext**. Treat the config like a password: restrict file permissions, prefer a dedicated key labelled `mcp`, set an expiry, and revoke it if it leaks.
- The MCP connection can read contacts, conversation messages, and agent configuration for its workspace and can create/update/delete knowledge. Only connect AI clients you trust with that workspace's data.
- Knowledge deletes are irreversible; the MCP server gates them behind `confirm: true`.

---

## 7. Development

```bash
cd mcp && npm install
npm run dev        # run from TypeScript sources via tsx
npm run build      # compile to dist/
npm test           # MCP config, HTTP client, and tool tests
```

Package layout:

| File | Role |
| --- | --- |
| `mcp/src/index.ts` | stdio entrypoint — loads env, connects `McpServer`. |
| `mcp/src/config.ts` | `SENQO_BASE_URL` / `SENQO_API_KEY` / `SENQO_DEBUG` parsing. |
| `mcp/src/client.ts` | Internal HTTP client for the MCP transport endpoints. |
| `mcp/src/server.ts` | Registers all tools on the `McpServer`. |
| `mcp/src/tools/*.ts` | One module per domain (knowledge, agents, contacts, conversations, whoami). |
