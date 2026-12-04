import { GoogleAnalytics } from '@next/third-parties/google'
import { useEffect } from 'react'

import { useCookieConsent } from 'hooks/useCookieConsent'
import { useFeature } from '../services/FeatureService'
import { ConversionTracker } from './ConversionTracker'

export const GoogleTrackingGate = () => {
  const { data: trackingEnabled } = useFeature('google-tracking')
  const { consent, markTrackingTagLoaded } = useCookieConsent()
  const GA_ID = process.env.NEXT_PUBLIC_GA_ID ?? ''

  const canLoadTracking =
    trackingEnabled === true && consent === 'accepted' && Boolean(GA_ID)

  useEffect(() => {
    if (canLoadTracking) markTrackingTagLoaded()
  }, [canLoadTracking, markTrackingTagLoaded])

  if (!canLoadTracking) return null

  return (
    <>
      <GoogleAnalytics gaId={GA_ID} />
      <ConversionTracker />
    </>
  )
}
