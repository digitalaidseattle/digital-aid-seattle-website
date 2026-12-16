import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward'
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown'
import MailOutlineIcon from '@mui/icons-material/MailOutline'
import {
  Box,
  Button,
  IconButton,
  InputBase,
  Stack,
  Typography,
} from '@mui/material'
import { FormEvent, useEffect, useRef, useState } from 'react'
import Markdown from 'react-markdown'

import { useCookieConsent } from 'hooks/useCookieConsent'
import {
  ChatErrorCode,
  ChatMessage,
  CONTACT_EMAIL,
  MAX_MESSAGE_LENGTH,
  MAX_MESSAGES,
} from 'lib/chat'
import { useFeature } from 'services/FeatureService'
import OSLogo from '../assets/darkThemeLogo.svg'

const STARTERS = [
  'How do I volunteer?',
  'What roles are open?',
  'How can my nonprofit get help?',
  'How do I donate?',
  'What projects are you working on?',
]

const EMAIL = `[${CONTACT_EMAIL}](mailto:${CONTACT_EMAIL})`

export const ERROR_MESSAGES: Record<ChatErrorCode, string> = {
  busy: `Whoa, lots of people are asking questions right now and I've hit my limit for the moment. Give me a minute and try again, or email ${EMAIL} and a real person will get back to you.`,
  unavailable: `Sorry, I can't reach my answer service right now. That's on our side, not yours. Please try again in a few minutes, or email ${EMAIL}.`,
  not_ready: `I'm not fully set up yet, so I can't answer questions today. Please email ${EMAIL} and the team will help you out.`,
  too_long: `That message is a bit long for me. Please keep it under ${MAX_MESSAGE_LENGTH} characters and try again.`,
  invalid: `Something went wrong with that message on my end. Please refresh the page and try again, or email ${EMAIL}.`,
  offline: `I couldn't connect. Please check your internet connection and try again.`,
}

type Entry = ChatMessage & { error?: boolean }

export const ChatWidget = () => {
  const { consent, isInitialized } = useCookieConsent()
  const { data: enabled } = useFeature('chat')
  const [open, setOpen] = useState(false)
  const [entries, setEntries] = useState<Entry[]>([])
  const [input, setInput] = useState('')
  const [waiting, setWaiting] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end' })
  }, [entries, waiting])

  // Hidden behind the cookie banner, and when the Sanity "chat" flag is off.
  if (!isInitialized || consent === 'unknown' || enabled === false) return null

  const ask = async (question: string) => {
    const text = question.trim()
    if (!text || waiting) return
    const next: Entry[] = [...entries, { role: 'user', content: text }]
    setEntries(next)
    setInput('')
    setWaiting(true)
    let answer: Entry
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: next
            .filter((entry) => !entry.error)
            .slice(-MAX_MESSAGES)
            .map(({ role, content }) => ({ role, content })),
        }),
      })
      const data = await response.json()
      answer = data.reply
        ? { role: 'assistant', content: data.reply }
        : { role: 'assistant', content: ERROR_MESSAGES[data.error as ChatErrorCode] ?? ERROR_MESSAGES.unavailable, error: true }
    } catch {
      answer = { role: 'assistant', content: ERROR_MESSAGES.offline, error: true }
    }
    setEntries([...next, answer])
    setWaiting(false)
  }

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    ask(input)
  }

  if (!open) {
    return (
      <Button
        variant="contained"
        onClick={() => setOpen(true)}
        sx={{
          position: 'fixed',
          right: { xs: '1rem', md: '2rem' },
          bottom: { xs: '1rem', md: '2rem' },
          zIndex: (theme) => theme.zIndex.speedDial,
          borderRadius: '8px',
          padding: '0.75rem 1.5rem',
          textTransform: 'none',
          fontSize: '1rem',
          boxShadow: '0 4px 16px rgba(0, 33, 31, 0.24)',
        }}
      >
        Have a question?
      </Button>
    )
  }

  return (
    <Box
      role="dialog"
      aria-label="Digital Aid Seattle assistant"
      onKeyDown={(event) => event.key === 'Escape' && setOpen(false)}
      sx={{
        position: 'fixed',
        right: { xs: 0, sm: '1rem' },
        bottom: { xs: 0, sm: '1rem' },
        zIndex: (theme) => theme.zIndex.speedDial,
        width: { xs: '100%', sm: '400px' },
        height: { xs: '100dvh', sm: 'min(680px, calc(100dvh - 2rem))' },
        display: 'flex',
        flexDirection: 'column',
        bgcolor: '#FFFFFF',
        borderRadius: { xs: 0, sm: '16px' },
        boxShadow: '0 8px 32px rgba(0, 33, 31, 0.24)',
        overflow: 'hidden',
      }}
    >
      <Box sx={{ position: 'relative', padding: '1rem', textAlign: 'center' }}>
        <img src={OSLogo.src} width="140px" alt="Digital Aid Seattle Logo" />
        <IconButton
          aria-label="Close chat"
          onClick={() => setOpen(false)}
          sx={{ position: 'absolute', top: '0.5rem', right: '0.5rem', border: '1px solid #B6C9C4', borderRadius: '4px' }}
        >
          <KeyboardArrowDownIcon />
        </IconButton>
      </Box>

      <Stack gap="1rem" sx={{ flex: 1, overflowY: 'auto', padding: '0 1.25rem 1rem' }}>
        <Typography>
          I&apos;m the Digital Aid Seattle virtual assistant, your guide for questions about volunteering, our projects and getting help for your nonprofit.
        </Typography>
        <Typography fontWeight={700}>Please tap an option or type a question below.</Typography>

        {entries.length === 0 &&
          STARTERS.map((starter) => (
            <Button
              key={starter}
              variant="outlined"
              onClick={() => ask(starter)}
              sx={{ borderRadius: '8px', borderColor: '#000000', color: '#000000', textTransform: 'none', fontSize: '1rem', padding: '0.75rem' }}
            >
              {starter}
            </Button>
          ))}

        {entries.map((entry, index) => (
          <Box
            key={index}
            sx={{
              alignSelf: entry.role === 'user' ? 'flex-end' : 'flex-start',
              maxWidth: '85%',
              padding: '0.5rem 1rem',
              borderRadius: '12px',
              bgcolor: entry.error ? '#FFEDEA' : entry.role === 'user' ? 'primary.main' : '#F1F4F3',
              color: entry.role === 'user' ? 'primary.contrastText' : 'text.primary',
              border: entry.error ? '1px solid #FF897D' : 'none',
              '& p': { margin: 0 },
              '& a': { color: 'inherit' },
            }}
          >
            {entry.role === 'user' ? entry.content : <Markdown>{entry.content}</Markdown>}
          </Box>
        ))}
        {waiting && <Typography color="text.secondary">Thinking...</Typography>}
        <div ref={endRef} />
      </Stack>

      <Box component="form" onSubmit={onSubmit} sx={{ borderTop: '1px solid #B6C9C4', padding: '0.75rem 1.25rem 0.5rem' }}>
        <Stack direction="row" gap="0.75rem" alignItems="center">
          <InputBase
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="How can I help you?"
            inputProps={{ maxLength: MAX_MESSAGE_LENGTH, 'aria-label': 'Your question' }}
            sx={{ flex: 1, border: '1px solid #000000', borderRadius: '999px', padding: '0.5rem 1rem' }}
          />
          <IconButton
            type="submit"
            aria-label="Send"
            disabled={waiting || !input.trim()}
            sx={{ bgcolor: '#000000', color: '#FFFFFF', '&:hover': { bgcolor: '#333333' }, '&.Mui-disabled': { bgcolor: '#B6C9C4', color: '#FFFFFF' } }}
          >
            <ArrowUpwardIcon />
          </IconButton>
        </Stack>
        <Stack direction="row" justifyContent="space-between" alignItems="center" marginTop="0.5rem">
          <IconButton aria-label="Email us" href={`mailto:${CONTACT_EMAIL}`} size="small">
            <MailOutlineIcon />
          </IconButton>
          <Typography variant="caption" color="text.secondary" textAlign="right">
            Answers come from public info on this site and may be out of date.{' '}
            Please don&apos;t share personal information.
          </Typography>
        </Stack>
      </Box>
    </Box>
  )
}
