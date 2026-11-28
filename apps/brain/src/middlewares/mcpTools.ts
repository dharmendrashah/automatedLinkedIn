import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { log } from 'core/log'

import { INTERNAL_MESSAGE } from 'trpc/errorShape'

// The tools an agent sees over MCP: one per tRPC procedure, built from the same OpenAPI document as the Swagger page,
// so the two always list the same procedures with the same words.

const objectSchema = z.looseObject({ type: z.literal('object') })

const operationSchema = z.object({
   operationId: z.string(),
   summary: z.string(),
   parameters: z.array(z.object({ schema: objectSchema })).optional(),
   requestBody: z.object({ content: z.object({ 'application/json': z.object({ schema: objectSchema }) }) }).optional(),
})

const pathSchema = z.union([z.object({ get: operationSchema }), z.object({ post: operationSchema })])

type InputSchema = z.infer<typeof objectSchema>

export type McpTool = {
   name: string
   description: string
   inputSchema: InputSchema
   annotations: { readOnlyHint: boolean; destructiveHint?: boolean }
}

type DocumentLike = { paths: Record<string, unknown> }

const EMPTY_INPUT: InputSchema = {
   type: 'object',
   properties: {},
}

export const toolsOf = (document: DocumentLike, basePath: string): McpTool[] =>
   Object.entries(document.paths).flatMap(([path, entry]) => {
      const parsed = pathSchema.safeParse(entry)

      if (!path.startsWith(`${basePath}/`) || !parsed.success) {
         return []
      }

      const query = 'get' in parsed.data
      const operation = 'get' in parsed.data ? parsed.data.get : parsed.data.post

      return [
         {
            name: operation.operationId,
            description: operation.summary,
            inputSchema:
               operation.parameters?.[0]?.schema ??
               operation.requestBody?.content['application/json'].schema ??
               EMPTY_INPUT,
            annotations: query
               ? { readOnlyHint: true }
               : {
                    readOnlyHint: false,
                    destructiveHint: true,
                 },
         },
      ]
   })

// About 25k tokens: an answer past this would fill the agent's context, so it is refused with a way out.
export const MAX_RESULT_CHARS = 100_000

type ToolResult = {
   content: Array<{ type: 'text'; text: string }>
   isError?: true
}

const failure = (text: string): ToolResult => ({
   isError: true,
   content: [
      {
         type: 'text',
         text,
      },
   ],
})

// Same rule as the browser gets (`errorShape`): a failure tRPC wrapped itself is logged and answered with one
// standard sentence, never its cause.
const failureOf = (name: string, error: unknown): ToolResult => {
   if (error instanceof TRPCError && !(error.code === 'INTERNAL_SERVER_ERROR' && error.cause !== undefined)) {
      return failure(`${error.code}: ${error.message}`)
   }

   log.error('Unhandled MCP tool error', {
      name,
      error,
   })

   return failure(INTERNAL_MESSAGE)
}

export const runTool = async (
   tool: McpTool,
   args: Record<string, unknown>,
   call: (input: Record<string, unknown>) => Promise<unknown>
): Promise<ToolResult> => {
   try {
      const text = JSON.stringify((await call(args)) ?? null)

      return text.length > MAX_RESULT_CHARS
         ? failure(
              `The answer is ${text.length} characters, over the ${MAX_RESULT_CHARS} limit. Narrow the call: a filter or a smaller page.`
           )
         : {
              content: [
                 {
                    type: 'text',
                    text,
                 },
              ],
           }
   } catch (error) {
      return failureOf(tool.name, error)
   }
}
