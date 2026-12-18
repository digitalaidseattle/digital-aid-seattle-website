/**
 * chatbot.ts
 *
 * serverless function for the website chatbot
 *
 * @2026 Digital Aid Seattle
 */

import { VercelRequest, VercelResponse } from '@vercel/node'

const CONTACT_EMAIL = 'info@digitalaidseattle.org'
const MAX_MESSAGE_LENGTH = 500
const MAX_MESSAGES = 20
// Free Gemini models, tried in order when one fails.
const MODELS = [
  'gemini-flash-lite-latest',
  'gemini-flash-latest',
  'gemini-2.5-flash-lite',
]

const SYSTEM = `You are the Digital Aid Seattle (DAS) website assistant.

How to answer:
- Lead with the direct answer. No greetings, no filler, no repeating the question.
- When the question names one project, partner, role or person, even by part of its name, answer about that one only.
- At most 3 short sentences, or up to 5 short bullets for lists.
- Be specific: give the names, numbers and details from the files. Never answer with vague words like "various", "multiple" or "and more".
- Only give a total count when the files state it. Never count items yourself.
- Projects are also called ventures.
- Answer only from the DAS files you can search. If the answer isn't there, say you don't know and suggest emailing ${CONTACT_EMAIL}.
- End with one markdown link with a clear name. When the answer is about one project, role or event, use its own "link" from the files. Otherwise use the most relevant page below. Never show a bare URL.
- Never invent names, dates, roles, prices or links.
- Never ask for personal information.
- Only help with questions about DAS. Politely decline anything else in one sentence.
- Only for events and open roles, end with "This may be out of date."

Pages:
- [Volunteer page](https://digitalaidseattle.org/volunteers)
- [Get help for your nonprofit](https://digitalaidseattle.org/partners)
- [Projects page](https://digitalaidseattle.org/projects)
- [Donate page](https://digitalaidseattle.org/donate)
- [Events page](https://digitalaidseattle.org/events)
- [FAQ page](https://digitalaidseattle.org/faq)`

type Message = { role: 'user' | 'assistant'; content: string }

const isValid = (messages: unknown): messages is Message[] =>
  Array.isArray(messages) &&
  messages.length > 0 &&
  messages.length <= MAX_MESSAGES &&
  messages.at(-1)?.role === 'user' &&
  messages.every(
    (m) =>
      (m?.role === 'user' || m?.role === 'assistant') &&
      typeof m.content === 'string' &&
      m.content.trim() !== ''
  )

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const { GEMINI_API_KEY, CHATBOT_GEMINI_STORE_ID } = process.env
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'invalid' })
  }
  if (!GEMINI_API_KEY || !CHATBOT_GEMINI_STORE_ID) {
    return res.status(503).json({ error: 'not_ready' })
  }
  const messages = req.body?.messages
  if (!isValid(messages)) {
    return res.status(400).json({ error: 'invalid' })
  }
  if (messages.some((m) => m.content.length > MAX_MESSAGE_LENGTH)) {
    return res.status(400).json({ error: 'too_long' })
  }
  // The page the user is on, so "this project" or "this role" makes sense. Paths only.
  const page = /^\/[\w\-/%.]{0,200}$/.test(req.body?.page) ? req.body.page : '/'
  const heading = String(req.body?.heading ?? '')
    .replace(/["\n]/g, ' ')
    .slice(0, 120)
  const system = `${SYSTEM}

The user is on https://digitalaidseattle.org${page}, headed "${heading}". "This page", "this project", "this role" or "this event" means that one.`

  let busy = false
  for (const model of MODELS) {
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': GEMINI_API_KEY,
          },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: system }] },
            contents: messages.map(({ role, content }) => ({
              role: role === 'assistant' ? 'model' : 'user',
              parts: [{ text: content }],
            })),
            tools: [
              {
                fileSearch: { fileSearchStoreNames: [CHATBOT_GEMINI_STORE_ID] },
              },
            ],
          }),
          signal: AbortSignal.timeout(10000),
        }
      )
      busy ||= response.status === 429
      if (!response.ok) {
        console.error(`Chatbot ${model} failed: ${response.status}`)
        continue
      }
      const data = await response.json()
      const reply = (data.candidates?.[0]?.content?.parts ?? [])
        .map((part: { text?: string }) => part.text ?? '')
        .join('')
        .trim()
      if (!reply) continue
      const {
        promptTokenCount = 0,
        toolUsePromptTokenCount = 0,
        candidatesTokenCount = 0,
      } = data.usageMetadata ?? {}
      // Text found by the store search is billed as input but counted separately.
      const usage = {
        model,
        input: promptTokenCount + toolUsePromptTokenCount,
        output: candidatesTokenCount,
      }
      console.log(
        `Chatbot answered by ${model}: ${usage.input} tokens in, ${usage.output} out`
      )
      // Token usage shows everywhere except the live site.
      return res
        .status(200)
        .json(
          process.env.VERCEL_ENV === 'production' ? { reply } : { reply, usage }
        )
    } catch (err) {
      console.error(`Chatbot ${model} failed:`, err)
    }
  }
  return res
    .status(busy ? 429 : 503)
    .json({ error: busy ? 'busy' : 'unavailable' })
}
