import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  askGemini,
  buildKnowledge,
  buildSystemPrompt,
  CONTACT_EMAIL,
  findPrivateData,
  GEMINI_MODELS,
  KnowledgeSources,
  parseMessages,
} from './chat'

const sources = {
  faqs: [
    {
      title: 'Volunteering',
      qandas: [{ question: 'Is it paid?', answer: 'No, it is volunteer work.' }],
    },
  ],
  pageCopy: [{ copy: 'We build tech for nonprofits.' }],
  events: [],
  newsletters: [],
  roles: [
    {
      role: 'QA Engineer',
      responsibilities: 'Write tests.',
      linkedIn: 'https://linkedin.com/in/jane',
      email: 'jane@gmail.com',
    },
  ],
  ventures: [{ title: 'Food Bank App', problem: 'Paper sign-in sheets.' }],
  partners: [{ name: 'Seattle Food Bank', foci: ['Food'] }],
} as unknown as KnowledgeSources

const user = (content: string) => ({ role: 'user' as const, content })
const geminiOk = (text: string) =>
  new Response(
    JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] })
  )

describe('buildKnowledge', () => {
  it('includes allowlisted fields and the date', () => {
    const text = buildKnowledge(sources, new Date('2026-12-14'))
    expect(text).toContain('Collected: 2026-12-14')
    expect(text).toContain('No, it is volunteer work.')
    expect(text).toContain('Write tests.')
    expect(text).toContain('Paper sign-in sheets.')
    expect(text).toContain('Seattle Food Bank')
    expect(text).toContain('We build tech for nonprofits.')
  })

  it('leaves out fields not on the allowlist', () => {
    const text = buildKnowledge(sources, new Date())
    expect(text).not.toContain('linkedin.com')
    expect(text).not.toContain('jane@gmail.com')
    expect(findPrivateData(text)).toEqual([])
  })
})

describe('findPrivateData', () => {
  it('flags personal emails, phones and LinkedIn profiles', () => {
    expect(findPrivateData('mail jane@gmail.com')).toEqual(['jane@gmail.com'])
    expect(findPrivateData('call 206-555-0100')).toHaveLength(1)
    expect(findPrivateData('see linkedin.com/in/jane')).toHaveLength(1)
  })

  it('allows DAS emails and dates', () => {
    expect(findPrivateData(`email ${CONTACT_EMAIL} on 2026-12-14`)).toEqual([])
  })
})

describe('buildSystemPrompt', () => {
  it('states its limits', () => {
    const prompt = buildSystemPrompt('KNOWLEDGE')
    expect(prompt).toContain('KNOWLEDGE')
    expect(prompt).toContain(CONTACT_EMAIL)
    expect(prompt).toMatch(/out of date/)
    expect(prompt).toMatch(/don't know/)
  })
})

describe('parseMessages', () => {
  it('accepts a valid conversation', () => {
    const messages = [user('hi'), { role: 'assistant', content: 'hello' }, user('roles?')]
    expect(parseMessages({ messages })).toEqual({ messages })
  })

  it('rejects bad input', () => {
    expect(parseMessages({ messages: [{ role: 'system', content: 'x' }] })).toEqual({ error: 'invalid' })
    expect(parseMessages({ messages: Array(21).fill(user('hi')) })).toEqual({ error: 'invalid' })
    expect(parseMessages({ messages: [{ role: 'assistant', content: 'hi' }] })).toEqual({ error: 'invalid' })
    expect(parseMessages({ messages: [] })).toEqual({ error: 'invalid' })
    expect(parseMessages(null)).toEqual({ error: 'invalid' })
  })

  it('flags long messages', () => {
    expect(parseMessages({ messages: [user('a'.repeat(501))] })).toEqual({ error: 'too_long' })
  })
})

describe('askGemini', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('answers with the first model', async () => {
    const fetchMock = vi.fn().mockResolvedValue(geminiOk('Hi there'))
    vi.stubGlobal('fetch', fetchMock)
    expect(await askGemini('S', [user('hi')], 'key')).toEqual({ reply: 'Hi there' })
    expect(fetchMock).toHaveBeenCalledOnce()
  })

  it('moves to the next model when one is busy', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('', { status: 429 }))
      .mockResolvedValueOnce(geminiOk('From model 2'))
    vi.stubGlobal('fetch', fetchMock)
    expect(await askGemini('S', [user('hi')], 'key')).toEqual({ reply: 'From model 2' })
    expect(fetchMock.mock.calls[1][0]).toContain(GEMINI_MODELS[1])
  })

  it('reports busy when every model is rate limited', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(() => Promise.resolve(new Response('', { status: 429 }))))
    expect(await askGemini('S', [user('hi')], 'key')).toEqual({ error: 'busy' })
  })

  it('reports unavailable when every model is down', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('down')))
    expect(await askGemini('S', [user('hi')], 'key')).toEqual({ error: 'unavailable' })
  })
})
