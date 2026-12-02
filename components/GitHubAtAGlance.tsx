/**
 * GitHubAtAGlance.tsx
 *
 * @2026 Digital Aid Seattle
 */
import GitHubIcon from '@mui/icons-material/GitHub'
import { Box, Button, Card, Chip, Stack, Typography } from '@mui/material'
import dayjs from 'dayjs'
import type { GitHubActivity } from 'pages/api/github-activity'
import { useEffect, useState } from 'react'
import { DASProject } from 'types'
import { ProjectSubheader } from './ProjectComponents'
import { Section, cardShadow } from './style-utils'

const GlanceCard = ({ title, caption }: { title: string, caption: string }) => (
  <Card sx={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '8px', padding: '1.5rem', boxShadow: cardShadow }}>
    <Typography variant="labelLarge">{title}</Typography>
    <Typography variant="bodyMedium">{caption}</Typography>
  </Card>
)

const MonthlyChart = ({ monthly }: { monthly: GitHubActivity['monthly'] }) => {
  const bars = monthly.map(m => ({ ...m, label: dayjs(`${m.month}-01`).format('MMM') }))
  const max = Math.max(...bars.map(b => b.count), 1)
  const ariaLabel = `Code changes per month: ${bars.map(b => `${b.label} ${b.count}`).join(', ')}`
  return (
    <Stack
      direction="row"
      alignItems="flex-end"
      gap="8px"
      width="100%"
      height="120px"
      role="img"
      aria-label={ariaLabel}
    >
      {bars.map(b => (
        <Stack key={b.month} flex={1} alignItems="center" justifyContent="flex-end" height="100%" gap="4px">
          <Box
            sx={{
              width: '100%',
              height: `${Math.max((b.count / max) * 90, 4)}px`,
              borderRadius: '2px',
              backgroundColor: 'primary.main',
              opacity: b.count ? 1 : 0.2,
            }}
          />
          <Typography variant="labelSmall">{b.label}</Typography>
        </Stack>
      ))}
    </Stack>
  )
}

const GitHubAtAGlance = ({ project }: { project: DASProject }) => {
  const [github, setGithub] = useState<GitHubActivity>()
  const { title, githubRepo } = project

  useEffect(() => {
    let live = true
    setGithub(undefined)
    const params = `name=${encodeURIComponent(title)}&repo=${encodeURIComponent(githubRepo ?? '')}`
    fetch(`/api/github-activity?${params}`)
      .then(res => (res.ok ? res.json() : undefined))
      .then(data => { if (live) setGithub(data) })
      .catch(() => { })
    return () => { live = false }
  }, [title, githubRepo])

  if (!github?.repo || (!github.codeChanges && !github.lastCodeChange)) return null
  return (
    <Section sx={{ alignItems: 'flex-start' }}>
      <ProjectSubheader variant="headlineMedium" component="h2" sx={{ textAlign: 'left', width: '100%' }}>
        At a glance
      </ProjectSubheader>
      <Stack gap="32px" width="100%">
        <Stack direction={{ xs: 'column', md: 'row' }} gap="24px" width="100%">
          {github.codeChanges > 0 && (
            <GlanceCard title={`${github.codeChanges} code changes`} caption="In the last 6 months" />
          )}
          {github.lastCodeChange && (
            <GlanceCard title={dayjs(github.lastCodeChange).format('MMM D')} caption="Last activity" />
          )}
        </Stack>
        {github.codeChanges > 0 && <MonthlyChart monthly={github.monthly} />}
        {github.languages?.length > 0 && (
          <Stack direction="row" flexWrap="wrap" alignItems="center" gap="8px">
            <Typography variant="labelMedium">Built with</Typography>
            {github.languages.map(l => <Chip key={l} label={l} variant="outlined" />)}
          </Stack>
        )}
        <Button
          variant="outlined"
          startIcon={<GitHubIcon />}
          href={github.url}
          target="_blank"
          rel="noopener noreferrer"
          sx={{ alignSelf: 'flex-start' }}
        >
          View the code
        </Button>
      </Stack>
    </Section>
  )
}

export default GitHubAtAGlance
