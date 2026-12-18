import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Chatbot } from './Chatbot'

const consent = vi.hoisted(() => ({ value: 'accepted' }))

vi.mock('hooks/useCookieConsent', () => ({
  useCookieConsent: () => ({ consent: consent.value, isInitialized: true }),
}))
vi.mock('services/FeatureService', () => ({
  useFeature: () => ({ data: undefined }),
}))

const respond = (status: number, body: object) =>
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }))
  )
const sentBody = () =>
  JSON.parse(vi.mocked(fetch).mock.calls[0][1].body as string)

describe('Chatbot', () => {
  beforeEach(() => {
    consent.value = 'accepted'
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('stays hidden while the cookie banner shows', () => {
    consent.value = 'unknown'
    render(<Chatbot />)
    expect(
      screen.queryByRole('button', { name: 'Have a question?' })
    ).not.toBeInTheDocument()
  })

  it('sends a starter, shows the reply, a clear link and token usage', async () => {
    respond(200, {
      reply:
        'See the [Volunteer page](https://digitalaidseattle.org/volunteers).',
      usage: { model: 'gemini-flash-lite-latest', input: 1200, output: 40 },
    })
    render(<Chatbot />)

    fireEvent.click(screen.getByRole('button', { name: 'Have a question?' }))
    fireEvent.click(screen.getByRole('button', { name: 'How do I volunteer?' }))

    const link = await screen.findByRole('link', { name: 'Volunteer page' })
    expect(link).toHaveAttribute('target', '_blank')
    expect(screen.getByText(/1,200 in \/ 40 out tokens/)).toBeInTheDocument()
    expect(screen.getByText('1,240 tokens used')).toBeInTheDocument()
    expect(sentBody()).toEqual({
      page: '/',
      heading: '',
      messages: [{ role: 'user', content: 'How do I volunteer?' }],
    })
  })

  it('explains a busy error and offers the email', async () => {
    respond(429, { error: 'busy' })
    render(<Chatbot />)

    fireEvent.click(screen.getByRole('button', { name: 'Have a question?' }))
    fireEvent.change(screen.getByLabelText('Your question'), {
      target: { value: 'Hi' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))

    expect(await screen.findByText(/hit my limit/)).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'info@digitalaidseattle.org' })
    ).toHaveAttribute('href', 'mailto:info@digitalaidseattle.org')
  })
})
