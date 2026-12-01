import { useEffect } from 'react'

const SITE_TITLE = "Jacky's Blog"

// Names the browser tab after the page; the home page keeps the bare site title.
export function usePageTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · ${SITE_TITLE}` : SITE_TITLE
  }, [title])
}
