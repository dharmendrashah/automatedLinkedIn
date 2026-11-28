import { describe, expect, it } from 'vitest'

import { KEY_PLACEHOLDER, clientSnippets, mcpAddress, mcpText } from './connect'

const API = 'https://api.example.com'

describe('mcpAddress', () => {
   it('is the brain address plus /api/mcp', () => {
      expect(mcpAddress(API)).toBe('https://api.example.com/api/mcp')
   })
})

describe('clientSnippets', () => {
   const snippets = clientSnippets(mcpAddress(API))

   it('gives every client the address and the key header, never a real key', () => {
      for (const { text } of snippets) {
         expect(text).toContain('https://api.example.com/api/mcp')
         expect(text).toContain(`Bearer ${KEY_PLACEHOLDER}`)
      }
   })

   it('writes valid JSON for the clients that read a JSON file', () => {
      for (const { id, text } of snippets.filter(({ id }) => id !== 'claude-code' && id !== 'curl')) {
         expect(() => JSON.parse(text), id).not.toThrow()
      }
   })
})

describe('mcpText', () => {
   const text = mcpText(API)

   it('names the address, the header and the Accept types a call needs', () => {
      expect(text).toContain('https://api.example.com/api/mcp')
      expect(text).toContain('Authorization: Bearer')
      expect(text).toContain('application/json, text/event-stream')
   })

   it('says that a tool acts as the key owner and points to the API reference', () => {
      expect(text).toContain('acts as the owner')
      expect(text).toContain('https://api.example.com/api/docs')
   })

   it('carries no key', () => {
      expect(text).not.toMatch(/alk_[A-Za-z0-9]{8,}/)
   })
})
