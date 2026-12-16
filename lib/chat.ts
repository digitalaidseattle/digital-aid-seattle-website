import type {
  DASFaq,
  DASNewsletter,
  DASPageCopy,
  DASPartner,
  DASProject,
  DASVolunteerRole,
  OSEvent,
} from 'types'

export const CONTACT_EMAIL = 'info@digitalaidseattle.org'
export const MAX_MESSAGE_LENGTH = 500
export const MAX_MESSAGES = 20

// Tried in order; the next one is used when a model is busy, missing or down.
export const GEMINI_MODELS = [
  'gemini-flash-lite-latest',
  'gemini-flash-latest',
  'gemini-2.5-flash-lite',
]
const GEMINI_TIMEOUT_MS = 10000

export type ChatMessage = { role: 'user' | 'assistant'; content: string }
export type ChatErrorCode =
  | 'too_long'
  | 'invalid'
  | 'busy'
  | 'unavailable'
  | 'not_ready'
  | 'offline'

export type KnowledgeSources = {
  faqs: DASFaq[]
  pageCopy: DASPageCopy[]
  events: OSEvent[]
  newsletters: DASNewsletter[]
  roles: DASVolunteerRole[]
  ventures: DASProject[]
  partners: DASPartner[]
}

const SITE_FACTS = `## Site pages
- Volunteer: https://digitalaidseattle.org/volunteers
- Get help for your nonprofit: https://digitalaidseattle.org/partners
- Projects: https://digitalaidseattle.org/projects
- Donate: https://digitalaidseattle.org/donate
- Events: https://digitalaidseattle.org/events
- FAQ: https://digitalaidseattle.org/faq
- Contact: ${CONTACT_EMAIL}`

const field = (label: string, value?: string | string[]) => {
  const text = Array.isArray(value) ? value.join(', ') : value
  return text ? `- ${label}: ${text}` : ''
}

const section = (title: string, items: string[]) =>
  items.length ? `## ${title}\n\n${items.join('\n\n')}` : ''

const lines = (...parts: string[]) => parts.filter(Boolean).join('\n')

// Every field is picked by name: anything not listed here never reaches the AI.
export const buildKnowledge = (sources: KnowledgeSources, asOf: Date) =>
  [
    `# Digital Aid Seattle public info\nCollected: ${asOf.toISOString().slice(0, 10)}`,
    SITE_FACTS,
    section(
      'FAQ',
      sources.faqs.flatMap((faq) =>
        (faq.qandas ?? []).map((qa) =>
          lines(`### ${qa.question}`, field('Section', faq.title), qa.answer)
        )
      )
    ),
    section(
      'Page text',
      sources.pageCopy.map((copy) => copy.copy).filter(Boolean)
    ),
    section(
      'Open volunteer roles',
      sources.roles.map((role) =>
        lines(
          `### ${role.role}`,
          field('Headline', role.headline),
          field('Location', role.location),
          field('Duration', role.duration),
          field('Category', role.category),
          field('Description', role.description),
          field('Responsibilities', role.responsibilities),
          field('Preferred qualifications', role.preferredQualifications),
          field('Keys to success', role.keyAttributesToSuccess),
          field('Why join', role.whyJoin)
        )
      )
    ),
    section(
      'Projects',
      sources.ventures.map((venture) =>
        lines(
          `### ${venture.title}`,
          field('Partner', venture.partner),
          field('Status', venture.status),
          field('Program areas', venture.programAreas),
          field('Pain point', venture.painpoint),
          field('Problem', venture.problem),
          field('Solution', venture.solution),
          field('Impact', venture.impact)
        )
      )
    ),
    section(
      'Partners',
      sources.partners.map((partner) =>
        lines(
          `### ${partner.name}`,
          field('Focus', partner.foci),
          field('About', partner.description)
        )
      )
    ),
    section(
      'Events',
      sources.events.map((event) =>
        lines(
          `### ${event.title}`,
          field('Date', event.date),
          field('Time', [event.start, event.end].filter(Boolean).join(' to ')),
          field('Location', event.location),
          field('Description', event.description),
          field('RSVP', event.rsvpLink)
        )
      )
    ),
    section(
      'Newsletters',
      sources.newsletters.map((newsletter) =>
        lines(
          `### ${newsletter.title}`,
          field('Date', newsletter.date),
          field('Summary', newsletter.description)
        )
      )
    ),
  ]
    .filter(Boolean)
    .join('\n\n')

const PRIVATE_PATTERNS = [
  /[\w.%+-]+@(?!digitalaidseattle\.org\b)[\w-]+(\.[\w-]+)+/gi,
  /\(?\b\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b/g,
  /linkedin\.com\/in\/[^\s)]+/gi,
]

// Returns personal emails, phone numbers and LinkedIn profiles found in the text.
export const findPrivateData = (text: string) =>
  PRIVATE_PATTERNS.flatMap((pattern) => text.match(pattern) ?? [])

export const buildSystemPrompt = (knowledge: string) => `You are the Digital Aid Seattle (DAS) website assistant.

Rules:
- Answer only from DAS INFO below. If the answer is not there, say you don't know and suggest emailing ${CONTACT_EMAIL}.
- DAS INFO was collected on the date at its top and may be out of date. When you can, link the page on digitalaidseattle.org where the visitor can check.
- Never invent names, dates, roles, prices or links.
- Never ask for personal information.
- Only help with questions about DAS. Politely decline anything else.
- Keep answers under 120 words, in plain language. Use markdown links.

DAS INFO:
${knowledge}`

export const parseMessages = (
  body: unknown
): { messages: ChatMessage[] } | { error: 'too_long' | 'invalid' } => {
  const messages = (body as { messages?: unknown })?.messages
  if (
    !Array.isArray(messages) ||
    messages.length === 0 ||
    messages.length > MAX_MESSAGES ||
    messages.at(-1)?.role !== 'user' ||
    !messages.every(
      (m) =>
        (m?.role === 'user' || m?.role === 'assistant') &&
        typeof m.content === 'string' &&
        m.content.trim() !== ''
    )
  ) {
    return { error: 'invalid' }
  }
  if (messages.some((m) => m.content.length > MAX_MESSAGE_LENGTH)) {
    return { error: 'too_long' }
  }
  return { messages: messages.map(({ role, content }) => ({ role, content })) }
}

export const askGemini = async (
  system: string,
  messages: ChatMessage[],
  apiKey: string
): Promise<{ reply: string } | { error: 'busy' | 'unavailable' }> => {
  let busy = false
  for (const model of GEMINI_MODELS) {
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: system }] },
            contents: messages.map((m) => ({
              role: m.role === 'assistant' ? 'model' : 'user',
              parts: [{ text: m.content }],
            })),
          }),
          signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
        }
      )
      if (response.status === 429) busy = true
      if (!response.ok) {
        console.error(`Gemini ${model} failed: ${response.status}`)
        continue
      }
      const data = await response.json()
      const reply = data?.candidates?.[0]?.content?.parts
        ?.map((part: { text?: string }) => part.text ?? '')
        .join('')
        .trim()
      if (reply) return { reply }
    } catch (err) {
      console.error(`Gemini ${model} failed:`, err)
    }
  }
  return { error: busy ? 'busy' : 'unavailable' }
}
