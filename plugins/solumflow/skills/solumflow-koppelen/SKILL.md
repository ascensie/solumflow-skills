---
name: solumflow-koppelen
description: Connects a project, usually the repository of a client's website, to that client's SolumFlow team through the online SolumFlow MCP server, with OAuth instead of an API key. It writes a `.mcp.json` that holds only the team's address, has the person sign in with their own SolumFlow account and choose the team, checks that the tools answer, and, after the person agrees, removes an older connection with an API key for that project. Use it whenever someone says "koppel SolumFlow aan dit project", "zet de MCP van SolumFlow in deze repo", "verbind dit project met het team van <klant>", "SolumFlow zonder API-sleutel", "vervang de SolumFlow-sleutel door OAuth", or opens a client project that has no SolumFlow tools yet. The person's account must be a member of the team.
---

# Connecting a project to a SolumFlow team

This skill gives the agents in one project the SolumFlow tools of one team. The project gets a `.mcp.json` with only the team's address; the person signs in once with their own SolumFlow account, chooses the team and ticks what the agent may do. No API key is written anywhere.

Why this way: the connection follows the person and their role in the team. Leaving the team or changing role changes what the agent may do, at once. A key keeps working until somebody revokes it. And `.mcp.json` holds no secret, so it may be committed with the project.

The person is usually the developer or the agency that builds the client's site. Talk in their language (usually Dutch), in plain words.

**Never show a key.** Old connections hold `SOLUMFLOW_API_KEY` in `~/.claude.json`. Read that file only through the script in step 2, which prints names and addresses. Never print, quote or log a key value, and never put one in `.mcp.json`.

## Step 0: the right project

Work in the root of the project (`git rev-parse --show-toplevel`). Say which folder that is and which client you think it belongs to, and let the person confirm before you change anything.

## Step 1: the team's address

Ask the person for the address that SolumFlow shows for the team: **Instellingen → Integraties → Claude**, the field with the address to paste. It looks like `https://<host>/api/mcp/<team>`.

- Only the web address of the team (`https://<host>/home/<team>/…`)? Then the address is `https://<host>/api/mcp/<team>`.
- Do not guess the team's name. Before sign-in the server gives the same answer for every name, so a wrong name only shows after sign-in.
- Follow a redirect and use the final host: some addresses move to another domain.

```sh
curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' -X POST -H 'content-type: application/json' 'https://<host>/api/mcp/<team>'
```

`401` means the address is right and asks for sign-in. A `3xx` gives the new address in the second column; use it and check again. `404` means the address has the wrong shape. Anything else: stop and show the answer.

## Step 2: what the project has now

Claude Code takes a server from three places, and the first one wins: **local** (this project, in `~/.claude.json`), **project** (`.mcp.json`), **user** (every project, in `~/.claude.json`). An old local connection named `solumflow` would win over the new one. So look first:

```sh
python3 - "$(git rev-parse --show-toplevel)" <<'EOF'
import json, os, sys
root = os.path.realpath(sys.argv[1])
d = json.load(open(os.path.expanduser('~/.claude.json')))
def show(scope, servers):
    for name, s in (servers or {}).items():
        env = s.get('env') or {}
        args = ' '.join(s.get('args') or [])
        url = s.get('url') or ''
        if 'SOLUMFLOW_API_URL' in env or 'crm-mcp-server' in args or (url.startswith('https://') and '/api/mcp' in url):
            where = env.get('SOLUMFLOW_API_URL') or s.get('url', '')
            print(f"{scope}\t{name}\t{'API-sleutel' if 'SOLUMFLOW_API_KEY' in env else 'zonder sleutel'}\t{where}")
show('user', d.get('mcpServers'))
for path, conf in d.get('projects', {}).items():
    if os.path.realpath(path) == root:
        show('local', conf.get('mcpServers'))
EOF
cat .mcp.json 2>/dev/null || echo 'geen .mcp.json'
```

Tell the person what is there, by name, scope and address.

## Step 3: write `.mcp.json`

```sh
claude mcp add --transport http --scope project solumflow 'https://<host>/api/mcp/<team>'
```

This adds the server to `.mcp.json` and keeps the other servers in it. Is `solumflow` already in `.mcp.json` with another address? Ask before you replace it.

Two teams in one project (rare, for example a reseller and its client)? Give the second one its own name, such as `solumflow-<team>`.

## Step 4: remove the old connection, after a yes

For each **local** connection with an API key from step 2, ask: "Mag ik de oude koppeling `<name>` (met API-sleutel, `<address>`) voor dit project weghalen?" On a yes:

```sh
claude mcp remove '<name>' --scope local
```

Leave a **user** connection alone: it serves every project. Mention it, and that the new project connection wins in this project.

Then ask the person to revoke that key in SolumFlow (**Instellingen → Integraties → API-sleutels**), unless another project still uses it. The script in step 2, run in the other project folders, shows where a key is still in use.

## Step 5: sign in

The new server only loads in a new session. Tell the person:

1. Start Claude Code again in this folder. It asks once whether to use the servers in `.mcp.json`; answer yes for `solumflow`.
2. Type `/mcp`, choose `solumflow` and then **Authenticate**. The browser opens.
3. Sign in to SolumFlow with **your own account**, choose **the team of this client** and tick what the agent may do.
4. Back in Claude Code, `/mcp` shows `solumflow` as connected.

Claude Code keeps the token itself, not in the project, and renews it.

## Step 6: check

In the new session, call a reading tool, for example `list_pipelines` or `list_projects`.

- **An answer:** done. Tell the person which team answered.
- **An error that names another team:** the sign-in chose another team than the one in the address. Disconnect in SolumFlow (**Instellingen → Integraties**), run `/mcp` → `solumflow` → **Clear authentication**, and sign in again with the right team.
- **The team is not in the list at sign-in:** the account is not a member of that team. The person asks to be added to the team, or the client invites them. Only if that cannot be done: a key from the client, as a **local** server (`claude mcp add --scope local … -e SOLUMFLOW_API_KEY=…`), typed by the person, never in `.mcp.json` and never in the chat.
- **`forbidden` on a tool:** that right was not ticked. Sign in again and tick it.

## Other agents

The address works for every app that can sign in to an MCP server with OAuth. This skill sets it up for Claude Code. For another agent, give the person the same address and point them to that app's own way of adding a remote MCP server; do not claim it works there until it answered a call.

## Report

Short: the project folder, the address, what you removed (by name, never the key), whether the check answered, and what the person still does: sign in, and revoke the old key.
