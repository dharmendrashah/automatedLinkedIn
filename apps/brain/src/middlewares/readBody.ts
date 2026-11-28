// Read by hand: the body parser's types do not match Express 5's handler types here. An empty body is {}.
// Undefined when too big or not JSON.
export const readJsonBody = async (stream: AsyncIterable<unknown>, maxBytes: number) => {
   const chunks: Buffer[] = []
   let size = 0

   for await (const chunk of stream) {
      if (!Buffer.isBuffer(chunk) || (size += chunk.length) > maxBytes) {
         return undefined
      }

      chunks.push(chunk)
   }

   if (size === 0) {
      return {}
   }

   try {
      const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'))

      return parsed
   } catch {
      return undefined
   }
}
