/**
 * VentureDetailsCard.tsx
 *
 * @2026 Digital Aid Seattle
 */
import OpenInNewIcon from '@mui/icons-material/OpenInNew'
import { Box, Button, Card, Stack, Typography } from '@mui/material'
import { designColor } from 'theme/theme'
import { DASProject } from 'types'
import { cardShadow } from './style-utils'

const STAGES = ['Discovery', 'Design', 'Build', 'Pilot', 'Handoff']

const StageProgress = ({ stage, note }: { stage: string, note?: string }) => {
  const step = STAGES.findIndex(s => s.toLowerCase() === stage.trim().toLowerCase()) + 1
  if (!step) return null
  return (
    <>
      <Stack direction="row" gap="4px" aria-hidden>
        {STAGES.map((s, i) => (
          <Box
            key={s}
            sx={{
              flex: 1,
              height: '8px',
              borderRadius: '4px',
              boxSizing: 'border-box',
              border: i === step - 1 ? '2px solid' : 'none',
              borderColor: 'primary.main',
              backgroundColor: i < step - 1 ? 'primary.main' : i === step - 1 ? designColor.white : 'grey.300',
            }}
          />
        ))}
      </Stack>
      <Typography variant="labelMedium">Step {step} of {STAGES.length}{note && ` · ${note}`}</Typography>
    </>
  )
}

const VentureDetailsCard = ({ project }: { project: DASProject }) => {
  if (!project.stage && !project.appLink) return null
  return (
    <Card sx={{ display: 'flex', flexDirection: 'column', gap: '24px', padding: '2rem', boxShadow: cardShadow }}>
      {project.stage && (
        <Stack gap="8px">
          <Typography variant="labelMedium">Stage</Typography>
          <Typography variant="headlineMedium" component="p">{project.stage}</Typography>
          <StageProgress stage={project.stage} note={project.stageNote} />
        </Stack>
      )}
      {project.appLink && (
        <Stack direction="row" flexWrap="wrap" gap="16px">
          <Button
            variant="contained"
            color="secondary"
            startIcon={<OpenInNewIcon />}
            href={project.appLink}
            target="_blank"
            rel="noopener noreferrer"
          >
            Try the app
          </Button>
        </Stack>
      )}
    </Card>
  )
}

export default VentureDetailsCard
