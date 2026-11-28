import { Code, CopyButton } from '@/components/copy-code'
import { clientSnippets, mcpAddress } from '@/components/mcp/connect'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ExternalLink } from 'lucide-react'
import { Link } from 'react-router'

import { createApiUrl } from '../trpc/config'

export const Mcp = () => {
   const apiUrl = createApiUrl(import.meta.env)
   const address = mcpAddress(apiUrl)
   const snippets = clientSnippets(address)

   return (
      <div className="grid w-full gap-4 px-4 lg:px-6">
         <Card>
            <CardHeader>
               <CardTitle>Connect an AI agent</CardTitle>
               <CardDescription>
                  Every call of the API is a tool for Claude, Cursor, OpenCode and any other client that speaks the
                  Model Context Protocol. A tool acts as the owner of the API key it signs in with, so it can start
                  workflows and, where Act for real is on, send on LinkedIn.
               </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
               <div className="flex items-center gap-2 rounded-md border p-1 pl-2">
                  <Badge>POST</Badge>
                  <code className="flex-1 truncate font-mono text-xs" title={address}>
                     {address}
                  </code>
                  <CopyButton text={address} label="Copy address" />
               </div>
               <p className="text-muted-foreground text-sm">
                  Sign in with an API key as a Bearer value. Create one in the API keys card of your profile, copy it
                  when it is shown, and put it where the client config says YOUR_KEY.
               </p>
               <div className="flex flex-wrap gap-2">
                  <Button asChild variant="outline" size="sm">
                     <Link to="/profile">Create an API key</Link>
                  </Button>
                  <Button asChild variant="outline" size="sm">
                     <a href="/mcp.txt" target="_blank" rel="noreferrer">
                        mcp.txt for agents
                        <ExternalLink />
                     </a>
                  </Button>
                  <Button asChild variant="outline" size="sm">
                     <a href={`${apiUrl}/api/docs`} target="_blank" rel="noreferrer">
                        API reference
                        <ExternalLink />
                     </a>
                  </Button>
               </div>
            </CardContent>
         </Card>
         <Card>
            <CardHeader>
               <CardTitle>Set up a client</CardTitle>
            </CardHeader>
            <CardContent>
               <Tabs defaultValue={snippets[0]?.id}>
                  <TabsList>
                     {snippets.map(({ id, label }) => (
                        <TabsTrigger key={id} value={id}>
                           {label}
                        </TabsTrigger>
                     ))}
                  </TabsList>
                  {snippets.map(({ id, label, text }) => (
                     <TabsContent key={id} value={id}>
                        <Code text={text} label={`Copy ${label} setup`} />
                     </TabsContent>
                  ))}
               </Tabs>
            </CardContent>
         </Card>
      </div>
   )
}
