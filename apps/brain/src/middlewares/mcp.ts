import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js'
import { type Application } from 'express'
import { IncomingMessage, ServerResponse } from 'http'

import { GIT_SHA } from 'env'

import { type Context, createContext } from 'trpc/api/context'
import { appRouter } from 'trpc/api/router'
import { TRPC_BASE_PATH } from 'trpc/openApiOptions'

import { runTool, toolsOf } from './mcpTools'
import { documentOf } from './openApiDocs'
import { readJsonBody } from './readBody'

// The brain API for AI agents over the Model Context Protocol: POST /api/mcp (Streamable HTTP, JSON answers, no
// session, so any replica can answer any call). The caller signs in as for tRPC, with an "alk_" API key or an
// access token as a Bearer value, and every tool runs through the router's own caller, so the same sign-in check,
// roles and input validation apply as for a tRPC call.
const PATH = '/api/mcp'
const MAX_BODY = 1024 * 1024

const INSTRUCTIONS =
   'Each tool is one call of the automatedLinkedIn API. A tool marked read only changes nothing; any other tool acts ' +
   "as the owner of the API key you are signed in with (it can start workflows and, where 'Act for real' is on, " +
   'send on LinkedIn), so call it only when the user asked for that change.'

// The router's caller is a recursive proxy that answers any name, so only a name from the tool list gets here.
const procedureCaller = (context: Context) => {
   const caller = appRouter.createCaller(context)

   return async (path: string, input: Record<string, unknown>) => {
      let node: unknown = caller

      for (const key of path.split('.')) {
         node = typeof node === 'function' ? Reflect.get(node, key) : undefined
      }

      if (typeof node !== 'function') {
         throw new Error(`No procedure ${path}`)
      }

      const result: unknown = await Reflect.apply(node, undefined, [input])

      return result
   }
}

const rpcError = (code: number, message: string) => ({
   jsonrpc: '2.0',
   error: {
      code,
      message,
   },
   id: null,
})

export class McpEndpoint {
   public static config(app: Application) {
      app.all(PATH, async (request, response) => {
         if (request.method !== 'POST') {
            return response.status(405).set('Allow', 'POST').json(rpcError(-32000, 'Use POST.'))
         }

         if (!(request instanceof IncomingMessage) || !(response instanceof ServerResponse)) {
            return response.status(500).json(rpcError(-32603, 'Internal error.'))
         }

         const context = await createContext({
            req: request,
            res: response,
         })

         if (!context.auth && !context.user) {
            return response
               .status(401)
               .set('WWW-Authenticate', 'Bearer')
               .json(rpcError(-32001, 'A valid API key or access token is required.'))
         }

         const body = await readJsonBody(request, MAX_BODY)

         if (body === undefined) {
            return response.status(400).json(rpcError(-32700, 'The body is not JSON, or is over 1 MB.'))
         }

         const call = procedureCaller(context)
         const tools = toolsOf(documentOf(), TRPC_BASE_PATH)
         const server = new Server(
            {
               name: 'automatedLinkedIn',
               version: GIT_SHA,
            },
            {
               capabilities: { tools: {} },
               instructions: INSTRUCTIONS,
            }
         )

         server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools }))

         server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
            const tool = tools.find(({ name }) => name === params.name)

            if (!tool) {
               return {
                  isError: true,
                  content: [
                     {
                        type: 'text' as const,
                        text: `There is no tool named ${params.name}.`,
                     },
                  ],
               }
            }

            return runTool(tool, params.arguments ?? {}, input => call(tool.name, input))
         })

         const transport = new StreamableHTTPServerTransport({
            sessionIdGenerator: undefined,
            enableJsonResponse: true,
         })

         response.on('close', () => {
            void transport.close()
            void server.close()
         })

         await server.connect(transport)
         await transport.handleRequest(request, response, body)
      })
   }
}
