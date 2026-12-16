/*
* buildChatKnowledge.ts
* Writes the chat bot's public knowledge file before each build.
* @2026 Digital Aid Seattle
*/

import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { loadEnvConfig } from '@next/env'

import { buildKnowledge, findPrivateData } from '../lib/chat'

const OUTPUT = path.join(process.cwd(), 'data', 'chat-knowledge.md')

// A source that fails is skipped so a Coda or Sanity outage never blocks a deploy.
const load = async <T>(name: string, fetchAll: () => Promise<T[]>) => {
  try {
    return (await fetchAll()) ?? []
  } catch (err) {
    console.warn(`Chat knowledge: skipped ${name}.`, err)
    return []
  }
}

const main = async () => {
  loadEnvConfig(process.cwd())

  // Services read env vars on load, so they are imported after loadEnvConfig.
  const sources = {
    faqs: await load('FAQ', async () => (await import('../services/FaqService')).faqService.getAll()),
    pageCopy: await load('page copy', async () => (await import('../services/PageCopyService')).pageCopyService.getAll()),
    events: await load('events', async () => (await import('../services/EventsService')).eventsService.getActiveEvents()),
    newsletters: await load('newsletters', async () => (await import('../services/NewsletterService')).fetchNewsletters()),
    roles: await load('roles', async () => {
      const { CodaRoleService } = await import('../services/codaRoleService')
      const roles = await CodaRoleService.getInstance().getAll()
      return roles.filter((role) => role.status === 'Active')
    }),
    ventures: await load('ventures', async () => {
      const { CodaVentureService } = await import('../services/codaVentureService')
      const ventures = await CodaVentureService.getInstance().getAll()
      return ventures.filter((venture) => CodaVentureService.filteredStatuses.includes(venture.status))
    }),
    partners: await load('partners', async () => (await import('../services/codaPartnerService')).CodaPartnerService.getInstance().findPartners()),
  }

  const knowledge = buildKnowledge(sources, new Date())
  const found = findPrivateData(knowledge)
  if (found.length) {
    console.error('Chat knowledge has private data, stopping the build:', found)
    process.exit(1)
  }

  mkdirSync(path.dirname(OUTPUT), { recursive: true })
  writeFileSync(OUTPUT, knowledge)
  const counts = Object.entries(sources).map(([name, items]) => `${name} ${items.length}`)
  console.log(`Chat knowledge written (${counts.join(', ')}).`)
}

main()
