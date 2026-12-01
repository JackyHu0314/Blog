import { useEffect, useState } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'

const FADE_OUT_MS = 160

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

// Holds the outgoing page on screen while it fades, then swaps in the new location.
// Returns the location to render and whether the current page is on its way out.
// Back/forward and reduced-motion navigations swap at once, so the browser's
// scroll restoration lands on the right page.
export function usePageTransition() {
  const location = useLocation()
  const navigationType = useNavigationType()
  const [shown, setShown] = useState(location)

  const changed = location.pathname !== shown.pathname
  const leaving = changed && navigationType !== 'POP' && !prefersReducedMotion()

  useEffect(() => {
    if (!changed) return undefined
    const timer = setTimeout(() => setShown(location), leaving ? FADE_OUT_MS : 0)
    return () => clearTimeout(timer)
  }, [changed, leaving, location])

  // Not fading (same page, back/forward, reduced motion): follow the live location.
  return { location: leaving ? shown : location, leaving }
}
