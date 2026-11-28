import { IncomingMessage, ServerResponse } from 'http'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { McpEndpoint } from './mcp'

const mocks = vi.hoisted(() => ({ createContext: vi.fn() }))

vi.mock('trpc/api/context', () => ({ createContext: mocks.createContext }))
vi.mock('trpc/api/router', () => ({ appRouter: { createCaller: vi.fn() } }))
vi.mock('env', () => ({ GIT_SHA: 'test' }))
vi.mock('./openApiDocs', () => ({ documentOf: () => ({ paths: {} }) }))

const handlerOf = () => {
   let handler: (request: unknown, response: unknown) => Promise<unknown> = async () => undefined

   McpEndpoint.config({ all: (_: string, fn: typeof handler) => (handler = fn) } as never)

   return handler
}

const responseOf = () => {
   const response = {
      status: vi.fn(() => response),
      set: vi.fn(() => response),
      json: vi.fn(() => response),
   }

   return response
}

describe('McpEndpoint', () => {
   beforeEach(() => vi.resetAllMocks())

   const post = () => Object.assign(Object.create(IncomingMessage.prototype), { method: 'POST' })

   it('asks for a key when the call carries none', async () => {
      mocks.createContext.mockResolvedValue({
         auth: null,
         user: null,
      })
      const response = responseOf()

      await handlerOf()(post(), Object.setPrototypeOf(response, ServerResponse.prototype))

      expect(response.status).toHaveBeenCalledWith(401)
      expect(response.set).toHaveBeenCalledWith('WWW-Authenticate', 'Bearer')
   })

   it('answers only POST', async () => {
      const response = responseOf()

      await handlerOf()({ method: 'GET' }, response)

      expect(response.status).toHaveBeenCalledWith(405)
      expect(response.set).toHaveBeenCalledWith('Allow', 'POST')
   })
})
