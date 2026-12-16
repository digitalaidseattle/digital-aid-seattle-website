import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ChatWidget } from './ChatWidget'

const consent = vi.hoisted(() => ({ value: 'accepted' }))

vi.mock('hooks/useCookieConsent', () => ({
  useCookieConsent: () => ({ consent: consent.value, isInitialized: true }),
}))
vi.mock('services/FeatureService', () => ({
  useFeature: () => ({ data: undefined }),
}))

const respond = (status: number, body: object) =>
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status })))

describe('ChatWidget', () => {
  beforeEach(() => {
    consent.value = 'accepted'
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('stays hidden while the cookie banner shows', () => {
    consent.value = 'unknown'
    render(<ChatWidget />)
    expect(screen.queryByRole('button', { name: 'Have a question?' })).not.toBeInTheDocument()
  })

  it('sends a starter question and shows the reply', async () => {
    respond(200, { reply: 'Visit the volunteer page.' })
    render(<ChatWidget />)

    fireEvent.click(screen.getByRole('button', { name: 'Have a question?' }))
    fireEvent.click(screen.getByRole('button', { name: 'How do I volunteer?' }))

    expect(await screen.findByText('Visit the volunteer page.')).toBeInTheDocument()
    const body = JSON.parse(vi.mocked(fetch).mock.calls[0][1].body as string)
    expect(body.messages).toEqual([{ role: 'user', content: 'How do I volunteer?' }])
  })

  it('explains a busy error and offers the email', async () => {
    respond(429, { error: 'busy' })
    render(<ChatWidget />)

    fireEvent.click(screen.getByRole('button', { name: 'Have a question?' }))
    fireEvent.change(screen.getByLabelText('Your question'), { target: { value: 'Hi' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))

    expect(await screen.findByText(/hit my limit/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'info@digitalaidseattle.org' })).toHaveAttribute(
      'href',
      'mailto:info@digitalaidseattle.org'
    )
  })
})
