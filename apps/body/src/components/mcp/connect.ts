// How an agent connects to the brain's MCP endpoint. Pure text, no imports, so the /mcp page and the build
// (vite.config.ts writes /mcp.txt from the same functions) always say the same thing.

export const KEY_PLACEHOLDER = 'alk_YOUR_KEY'

export const mcpAddress = (apiUrl: string) => `${apiUrl}/api/mcp`

const NAME = 'automatedlinkedin'

const json = (value: unknown) => JSON.stringify(value, null, 2)

export type ClientSnippet = { id: 'claude-code' | 'cursor' | 'opencode' | 'curl'; label: string; text: string }

export const clientSnippets = (address: string): ClientSnippet[] => [
   {
      id: 'claude-code',
      label: 'Claude Code',
      text: `claude mcp add --transport http ${NAME} ${address} \\\n  --header "Authorization: Bearer ${KEY_PLACEHOLDER}"`,
   },
   {
      id: 'cursor',
      label: 'Cursor',
      text: json({ mcpServers: { [NAME]: { url: address, headers: { Authorization: `Bearer ${KEY_PLACEHOLDER}` } } } }),
   },
   {
      id: 'opencode',
      label: 'OpenCode',
      text: json({
         mcp: { [NAME]: { type: 'remote', url: address, headers: { Authorization: `Bearer ${KEY_PLACEHOLDER}` } } },
      }),
   },
   {
      id: 'curl',
      label: 'cURL',
      text: [
         `curl -X POST ${address} \\`,
         `  -H "Authorization: Bearer ${KEY_PLACEHOLDER}" \\`,
         '  -H "Content-Type: application/json" \\',
         '  -H "Accept: application/json, text/event-stream" \\',
         `  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`,
      ].join('\n'),
   },
]

// The plain-text page for an agent, served at /mcp.txt. It holds the address and instructions only, never a key.
export const mcpText = (apiUrl: string) => {
   const address = mcpAddress(apiUrl)
   const [claude, cursor, opencode] = clientSnippets(address)

   return `# automatedLinkedIn MCP server

Use the automatedLinkedIn API as tools, over the Model Context Protocol.

Address:   ${address}
Transport: Streamable HTTP (POST, JSON answers, no session)
Header:    Authorization: Bearer <API key>
           Also send: Accept: application/json, text/event-stream
API keys:  start with "alk_". The owner creates one on the Profile page of the app (API keys card).
           Never paste a key into a chat, a repository or a log.

## Tools

One tool per API call. Ask the server for the list: send the MCP method "tools/list". The name of a tool is the
API procedure it runs (for example "apiKey.list"), and its description and input schema are in the list.
- A tool with readOnlyHint true only reads.
- Any other tool changes something and acts as the owner of the key: it can start workflows and, where "Act for
  real" is switched on, send on LinkedIn. Call it only when the user asked for that change.
- An answer over 100,000 characters is refused: narrow the call (a filter or a smaller page).
- A call with no key, a wrong key, an expired key or a revoked key answers HTTP 401.

The same calls as plain REST, with every field described: ${apiUrl}/api/docs

## Set up a client

Replace ${KEY_PLACEHOLDER} with the key.

### Claude Code
${claude?.text}

### Cursor (.cursor/mcp.json)
${cursor?.text}

### OpenCode (opencode.json)
${opencode?.text}
`
}
