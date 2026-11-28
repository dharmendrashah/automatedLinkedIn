import { TRPCError } from '@trpc/server'
import { describe, expect, it, vi } from 'vitest'

import { MAX_RESULT_CHARS, runTool, toolsOf } from './mcpTools'

// errorShape imports `database`, which reads the environment; this test needs only the sentence.
vi.mock('trpc/errorShape', () => ({ INTERNAL_MESSAGE: 'Something went wrong. Try again in a moment.' }))

const object = {
   type: 'object',
   properties: { id: { type: 'string' } },
   required: ['id'],
}

const document = {
   paths: {
      '/trpc/people.list': {
         get: {
            operationId: 'people.list',
            summary: 'Lists the people.',
            parameters: [
               {
                  name: 'input',
                  in: 'query',
                  schema: object,
               },
            ],
         },
      },
      '/trpc/apiKey.revoke': {
         post: {
            operationId: 'apiKey.revoke',
            summary: 'Revokes a key.',
            requestBody: { content: { 'application/json': { schema: object } } },
         },
      },
      '/trpc/me.get': {
         get: {
            operationId: 'me.get',
            summary: 'Who am I.',
            parameters: [],
         },
      },
      '/api/workflows/{id}/run': {
         post: {
            operationId: 'workflows.run',
            summary: 'Starts a run.',
         },
      },
   },
}

describe('toolsOf', () => {
   const tools = toolsOf(document, '/trpc')

   it('makes one tool per tRPC procedure and leaves the REST routes out', () => {
      expect(tools.map(tool => tool.name)).toEqual(['people.list', 'apiKey.revoke', 'me.get'])
   })

   it('marks a query read only and a mutation destructive', () => {
      expect(tools[0]?.annotations).toEqual({ readOnlyHint: true })
      expect(tools[1]?.annotations).toEqual({
         readOnlyHint: false,
         destructiveHint: true,
      })
   })

   it('takes the description and the input schema from the document, an empty object when there is none', () => {
      expect(tools[0]).toMatchObject({
         description: 'Lists the people.',
         inputSchema: object,
      })
      expect(tools[1]?.inputSchema).toEqual(object)
      expect(tools[2]?.inputSchema).toEqual({
         type: 'object',
         properties: {},
      })
   })
})

describe('runTool', () => {
   const tool = toolsOf(document, '/trpc')[0]!

   it('answers the procedure result as JSON text', async () => {
      const call = vi.fn().mockResolvedValue({ rows: [1] })

      expect(await runTool(tool, { id: 'a' }, call)).toEqual({
         content: [
            {
               type: 'text',
               text: '{"rows":[1]}',
            },
         ],
      })
      expect(call).toHaveBeenCalledWith({ id: 'a' })
   })

   it('answers null for a procedure that returns nothing', async () => {
      expect((await runTool(tool, {}, async () => undefined)).content[0]?.text).toBe('null')
   })

   it('refuses a result that is too big and says how to narrow it', async () => {
      const result = await runTool(tool, {}, async () => 'x'.repeat(MAX_RESULT_CHARS))

      expect(result.isError).toBe(true)
      expect(result.content[0]?.text).toContain('Narrow the call')
   })

   it('passes on the message of an error the caller can act on', async () => {
      const result = await runTool(tool, {}, async () => {
         throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'id is required',
         })
      })

      expect(result).toEqual({
         isError: true,
         content: [
            {
               type: 'text',
               text: 'BAD_REQUEST: id is required',
            },
         ],
      })
   })

   it('hides an unexpected failure behind the standard sentence', async () => {
      const result = await runTool(tool, {}, async () => {
         throw new TRPCError({
            code: 'INTERNAL_SERVER_ERROR',
            message: 'connect ECONNREFUSED 10.0.0.1',
            cause: new Error('db'),
         })
      })

      expect(result.isError).toBe(true)
      expect(result.content[0]?.text).toBe('Something went wrong. Try again in a moment.')
   })
})
