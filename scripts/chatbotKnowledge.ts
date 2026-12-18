/**
 * chatbotKnowledge.ts
 *
 * Collects the chatbot's public knowledge and, on live site builds, uploads it to the Gemini store.
 *
 * @2026 Digital Aid Seattle
 */

import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { loadEnvConfig } from '@next/env'

const BOUNDARY = 'das-chatbot'
const SITE = 'https://digitalaidseattle.org'
const PAGES = path.join(process.cwd(), 'pages')
// Personal emails, phone numbers and LinkedIn profiles.
const PRIVATE_DATA =
  /[\w.%+-]+@(?!digitalaidseattle\.org\b)[\w-]+(\.[\w-]+)+|\(?\b\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b|linkedin\.com\/in\//gi

// Only the fields named here reach the chatbot.
const pick = <T>(items: T[], fields: (keyof T)[]) =>
  items.map((item) =>
    Object.fromEntries(fields.map((field) => [field, item[field]]))
  )

// A source that fails is skipped so a Coda or Sanity outage never blocks a deploy.
const load = async <T>(name: string, fetchAll: () => Promise<T[]>) => {
  try {
    return (await fetchAll()) ?? []
  } catch (err) {
    console.warn(`Chatbot knowledge: skipped ${name}.`, err)
    return []
  }
}

const gemini = async (url: string, init: RequestInit = {}) => {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/${url}`,
    {
      ...init,
      headers: {
        'x-goog-api-key': process.env.GEMINI_API_KEY ?? '',
        ...init.headers,
      },
    }
  )
  if (!response.ok)
    throw new Error(
      `${url} failed: ${response.status} ${await response.text()}`
    )
  return response.json()
}

const upload = async (
  docs: { name: string; text: string; chunkTokens: number }[]
) => {
  const store: string =
    process.env.CHATBOT_GEMINI_STORE_ID ??
    (
      await gemini('v1beta/fileSearchStores', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName: 'das-website-chat-bot' }),
      })
    ).name
  const { documents = [] } = await gemini(
    `v1beta/${store}/documents?pageSize=20`
  )
  for (const doc of docs) await uploadDoc(store, doc)
  // Old copies go only after the new ones are in, so the store is never empty.
  for (const doc of documents)
    await gemini(`v1beta/${doc.name}?force=true`, { method: 'DELETE' })
  console.log(`Chatbot knowledge uploaded to ${store}.`)
}

const uploadDoc = async (
  store: string,
  {
    name,
    text,
    chunkTokens,
  }: { name: string; text: string; chunkTokens: number }
) => {
  let operation = await gemini(
    `upload/v1beta/${store}:uploadToFileSearchStore`,
    {
      method: 'POST',
      headers: {
        'X-Goog-Upload-Protocol': 'multipart',
        'Content-Type': `multipart/related; boundary=${BOUNDARY}`,
      },
      body: [
        `--${BOUNDARY}`,
        'Content-Type: application/json',
        '',
        JSON.stringify({
          displayName: name,
          mimeType: 'text/plain',
          chunkingConfig: {
            whiteSpaceConfig: {
              maxTokensPerChunk: chunkTokens,
              maxOverlapTokens: 0,
            },
          },
        }),
        `--${BOUNDARY}`,
        'Content-Type: text/plain; charset=UTF-8',
        '',
        text,
        `--${BOUNDARY}--`,
      ].join('\r\n'),
    }
  )
  while (!operation.done) {
    await new Promise((resolve) => setTimeout(resolve, 3000))
    operation = await gemini(`v1beta/${operation.name}`)
  }
  if (operation.error) throw new Error(JSON.stringify(operation.error))
}

const main = async () => {
  loadEnvConfig(process.cwd())

  // Services read env vars on load, so they are imported after loadEnvConfig.
  const { faqService } = await import('../services/FaqService')
  const { pageCopyService } = await import('../services/PageCopyService')
  const { eventsService } = await import('../services/EventsService')
  const { fetchNewsletters } = await import('../services/NewsletterService')
  const { CodaRoleService } = await import('../services/codaRoleService')
  const { CodaVentureService } = await import('../services/codaVentureService')
  const { CodaPartnerService } = await import('../services/codaPartnerService')
  const { CodaVolunteerService } = await import(
    '../services/codaVolunteerService'
  )

  const faqs = await load('FAQ', () => faqService.getAll())
  const sanityCopy = await load('page copy', () => pageCopyService.getAll())
  const roles = await load('roles', () =>
    CodaRoleService.getInstance().getAll()
  )
  const ventures = (
    await load('ventures', () => CodaVentureService.getInstance().getAll())
  ).filter((venture) =>
    CodaVentureService.filteredStatuses.includes(venture.status)
  )
  const volunteers = await load('volunteers', () =>
    CodaVolunteerService.getInstance().getAll()
  )
  const sources = {
    faqs: pick(
      faqs.flatMap((faq) => faq.qandas ?? []),
      ['question', 'answer']
    ),
    pages: readdirSync(PAGES)
      .filter((file) => file.endsWith('.tsx'))
      .map((file) => {
        const page = file.replace('.tsx', '')
        // Each page's text is its LABELS, with Sanity copy replacing a label as on the site.
        const labels =
          readFileSync(path.join(PAGES, file), 'utf8').match(
            /const LABELS = \{([\s\S]*?)\n\}/
          )?.[1] ?? ''
        const text = [...labels.matchAll(/(\w+):\s*(['"`])([\s\S]*?)\2,/g)]
          .map(
            ([, key, , copy]) =>
              sanityCopy.find((c) => c.page === page && c.key === key)?.copy ??
              copy
          )
          .join(' ')
        return { page, link: `${SITE}/${page === 'index' ? '' : page}`, text }
      })
      .filter((page) => page.text),
    events: pick(
      (await load('events', () => eventsService.getActiveEvents())).map(
        (event) => ({ ...event, link: `${SITE}/event/${event.id}` })
      ),
      [
        'title',
        'link',
        'date',
        'start',
        'end',
        'location',
        'description',
        'rsvpLink',
      ]
    ),
    newsletters: pick(await load('newsletters', fetchNewsletters), [
      'title',
      'date',
      'description',
    ]),
    roles: pick(
      roles
        .filter((role) => role.status === 'Active')
        .map((role) => ({
          ...role,
          link: `${SITE}/volunteer/${encodeURIComponent(role.key)}`,
        })),
      [
        'role',
        'link',
        'headline',
        'location',
        'duration',
        'category',
        'description',
        'responsibilities',
        'preferredQualifications',
        'keyAttributesToSuccess',
        'whyJoin',
      ]
    ),
    ventures: pick(
      ventures.map((venture) => ({
        ...venture,
        link: `${SITE}/${venture.projectLink}`,
      })),
      [
        'title',
        'link',
        'partner',
        'status',
        'programAreas',
        'painpoint',
        'problem',
        'solution',
        'impact',
        'currentTeam',
      ]
    ),
    partners: pick(
      await load('partners', () =>
        CodaPartnerService.getInstance().findPartners()
      ),
      ['name', 'foci', 'description']
    ),
  }
  // The people and fields the Team page shows, plus the projects they work on.
  const people = volunteers
    .filter(
      (person) =>
        person.status === 'Active' &&
        ['Cadre', 'Contributor'].some((tag) =>
          person.cadreContributor.includes(tag)
        )
    )
    .map(({ name, role }) => ({
      name,
      role,
      projects: ventures
        .filter((v) => v.currentTeam.some((m) => m.name === name))
        .map((v) => v.title),
    }))

  const collected = new Date().toISOString().slice(0, 10)
  const write = (sections: Record<string, object[]>) =>
    [
      `Digital Aid Seattle public info, collected on ${collected}.`,
      ...Object.entries(sections).map(
        ([name, items]) =>
          `## ${name}\n${items.map((item) => JSON.stringify(item)).join('\n')}`
      ),
    ].join('\n\n')
  // Counts and names in one place, for "how many" and "list all" questions.
  const overview = [
    `Digital Aid Seattle overview, collected on ${collected}.`,
    `Active projects (also called ventures): ${
      sources.ventures.length
    }. ${sources.ventures.map((v) => v.title).join(', ')}.`,
    `Open volunteer roles: ${sources.roles.length}. ${sources.roles
      .map((r) => r.role)
      .join(', ')}.`,
    `Upcoming events: ${sources.events.length}. ${sources.events
      .map((e) => `${e.title} (${e.date})`)
      .join(', ')}.`,
    `Partners: ${sources.partners.length}. ${sources.partners
      .map((p) => p.name)
      .join(', ')}.`,
    `Team members: ${people.length}.`,
  ].join('\n')
  // People get tiny chunks so a search for one name returns that person.
  const docs = [
    { name: 'das-overview', text: overview, chunkTokens: 512 },
    { name: 'das-knowledge', text: write(sources), chunkTokens: 250 },
    { name: 'das-people', text: write({ people }), chunkTokens: 60 },
  ]

  const found = docs
    .map((doc) => doc.text)
    .join('\n')
    .match(PRIVATE_DATA)
  if (found) {
    console.error(
      'Chatbot knowledge has private data, stopping the build:',
      found
    )
    process.exit(1)
  }
  console.log(
    `Chatbot knowledge collected: ${Object.entries({ ...sources, people })
      .map(([name, items]) => `${name} ${items.length}`)
      .join(', ')}.`
  )

  // Only the live site's build uploads, so local and preview builds never change what the chatbot uses.
  if (process.env.VERCEL_ENV === 'production') {
    await upload(docs).catch((err) =>
      console.warn(
        'Chatbot knowledge upload failed, the chatbot keeps the last copy.',
        err
      )
    )
  }
}

main()
