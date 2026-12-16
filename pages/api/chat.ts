/*
* chat.ts
*
* serverless function for the website chat bot
*
* @2026 Digital Aid Seattle
*/

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { VercelRequest, VercelResponse } from '@vercel/node'

import { askGemini, buildSystemPrompt, parseMessages } from 'lib/chat'

const readKnowledge = () => {
  try {
    return readFileSync(path.join(process.cwd(), 'data', 'chat-knowledge.md'), 'utf8')
  } catch {
    return null
  }
}

const knowledge = readKnowledge()

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'invalid' })
  }
  if (!knowledge || !process.env.GEMINI_API_KEY) {
    return res.status(503).json({ error: 'not_ready' })
  }

  const parsed = parseMessages(req.body)
  if ('error' in parsed) {
    return res.status(400).json(parsed)
  }

  const result = await askGemini(
    buildSystemPrompt(knowledge),
    parsed.messages,
    process.env.GEMINI_API_KEY
  )
  if ('error' in result) {
    return res.status(result.error === 'busy' ? 429 : 503).json(result)
  }
  return res.status(200).json(result)
}
