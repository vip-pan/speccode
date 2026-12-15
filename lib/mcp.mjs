// MCP (Model Context Protocol) front for the engine: pure JSON-RPC 2.0 message
// handling over the shared verb table. No transport lives here —
// bin/speccode-mcp.mjs feeds lines in and writes responses out. Hand-rolled on
// purpose: the engine stays zero-dependency, and the protocol surface we need
// is five methods.
import { STDIN_MODE } from './verbs.mjs';
import { CONTRACT_VERSION, MCP_PROTOCOL_VERSIONS } from './contract.mjs';

// plugin-root resolves to the engine package root (anchored on this package's own files). Run from the plugin checkout
// that is the host plugin root too; installed through npm — how the engine ships — it is the package's directory
// instead: misleading over MCP, so the verb is not offered as a tool.
export const EXCLUDED_VERBS = ['plugin-root'];

const CWD = {
  type: 'string',
  description: 'Directory inside the target repository (any worktree). Defaults to the server process cwd.',
};
const BRANCH = { type: 'string', description: 'Branch key: <type>/<8-char id>-<title> (type: feature|bugfix|refactor|chore), worktree/<parentId>-<title>, or a legacy <type>/<slug>.' };

function tool(description, properties = {}, required = []) {
  return { description, inputSchema: { type: 'object', properties: { cwd: CWD, ...properties }, required } };
}
const payloadOf = (description) => ({ type: 'object', description });

export const TOOL_META = {
  'read-config': tool('Read .speccode/config.json (config is null when missing).'),
  'write-config': tool('Atomically write .speccode/config.json.', {
    payload: payloadOf('The full config object (what the CLI reads from stdin).'),
  }, ['payload']),
  'backup-config': tool('Copy config.json to a timestamped .bak file.'),
  'default-branch': tool("Resolve the repository's default (trunk) branch at runtime: origin/HEAD, then local main, then local master, then a \"main\" last resort; returns {branch, source}."),
  'parse-branch': tool('Parse a branch name into kind feature / sub / legacy. Numbered forms: <type>/<8-char id>-<title> and worktree/<parentId>-<title>; a legacy <type>/<slug> is still accepted. Pure function, no git.', {
    branch: BRANCH,
  }, ['branch']),
  'new-branch-id': tool('Generate a fresh 8-char lowercase hex branch id that no existing local or remote-tracking numbered branch uses, or validate an explicit id for multi-repository reuse.', {
    id: { type: 'string', description: 'Optional 8-char lowercase hex branch id ([0-9a-f]{8}) to reuse across repositories; rejected if invalid or already used in this repository.' },
  }),
  'query-pr': tool('Query the state of a pull/merge request through the configured PR tool.', {
    number: { type: 'string', description: 'PR / MR number as a numeric string.' },
  }, ['number']),
  'run-hook': tool('Run the lifecycle hook configured for an event (warn-only; the result is always ok:true).', {
    event: { type: 'string', description: 'Lifecycle event name, e.g. onProposed.' },
    fragment: { type: 'object', description: 'Caller payload fragment merged under the engine envelope (what the CLI reads from stdin).' },
  }, ['event']),
  'repo-merge-config': tool('Read the repository merge settings through the PR tool and report whether it is squash-only.'),
  'contract-version': tool('Report the prose↔engine contract version, the engine version and the supported MCP protocol revisions.'),
};

export function listTools() {
  return Object.entries(TOOL_META).map(([name, { description, inputSchema }]) => ({ name, description, inputSchema }));
}

const rpcError = (code, message) => ({ error: { code, message } });

export function createServer({ runVerb, engineVersion, defaultCwd }) {
  function initialize(params) {
    const asked = params?.protocolVersion;
    const protocolVersion = MCP_PROTOCOL_VERSIONS.includes(asked) ? asked : MCP_PROTOCOL_VERSIONS[0];
    return {
      protocolVersion,
      capabilities: { tools: {} },
      serverInfo: { name: 'speccode', version: engineVersion ?? '0.0.0' },
      instructions: `speccode engine, contract version ${CONTRACT_VERSION}. Tools mirror the CLI verbs 1:1 (same names, same result JSON); write tools take the JSON the CLI reads from stdin as a \`payload\` argument. Omit \`cwd\` to target the server's working directory.`,
    };
  }

  function callTool(params) {
    const name = params?.name;
    // own keys only: a bare lookup resolves 'toString' and its siblings from Object.prototype
    if (typeof name !== 'string' || !Object.hasOwn(TOOL_META, name)) {
      // String() throws on an object whose toString is not callable, so objects and arrays take their JSON form
      // instead; every other non-string type keeps the text String() gives it when it has one, and a value that cannot
      // be shown — one JSON cannot represent, or a callable whose toString throws — gets a fixed wording rather than an
      // internal error
      let shown;
      if (typeof name === 'string') shown = name;
      else if (name !== null && typeof name === 'object') {
        try { shown = JSON.stringify(name) ?? String(name); } catch { shown = '[unserializable name]'; }
      } else { try { shown = String(name); } catch { shown = '[unserializable name]'; } }
      return rpcError(-32602, `unknown tool: ${shown}`);
    }
    const args = params.arguments === undefined ? {} : params.arguments;
    if (args === null || typeof args !== 'object' || Array.isArray(args)) {
      return rpcError(-32602, 'arguments must be an object');
    }
    const flags = { ...args };
    // null/'' are "no preference" like undefined — spawnSync would otherwise
    // receive cwd: null and silently fall back to the process cwd anyway.
    if (flags.cwd === undefined || flags.cwd === null || flags.cwd === '') flags.cwd = defaultCwd;
    if (STDIN_MODE[name] === 'payload') flags['json-stdin'] = true;
    const result = runVerb(name, flags);
    return {
      result: {
        content: [{ type: 'text', text: JSON.stringify(result) }],
        structuredContent: result,
        isError: result?.ok === false,
      },
    };
  }

  function handleMessage(msg) {
    const isObject = msg !== null && typeof msg === 'object' && !Array.isArray(msg);
    const hasId = isObject && Object.prototype.hasOwnProperty.call(msg, 'id');
    const id = hasId ? msg.id : null;
    if (!isObject || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
      return { jsonrpc: '2.0', id, error: { code: -32600, message: 'invalid request' } };
    }
    let out;
    try {
      switch (msg.method) {
        case 'initialize': out = { result: initialize(msg.params) }; break;
        case 'ping': out = { result: {} }; break;
        case 'tools/list': out = { result: { tools: listTools() } }; break;
        case 'tools/call': out = callTool(msg.params); break;
        default:
          if (msg.method.startsWith('notifications/')) return null;
          out = rpcError(-32601, `method not found: ${msg.method}`);
      }
    } catch (err) {
      out = rpcError(-32603, `internal error: ${String(err?.message || err)}`);
    }
    if (!hasId) return null;
    return { jsonrpc: '2.0', id, ...out };
  }

  function handleLine(line) {
    const trimmed = String(line).trim();
    if (!trimmed) return null;
    let msg;
    try {
      msg = JSON.parse(trimmed);
    } catch {
      return { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'parse error' } };
    }
    return handleMessage(msg);
  }

  return { handleMessage, handleLine, listTools };
}
