import { useCallback, useState } from 'react'

// Hero still that waits for its pixels before developing out of black
// (the `.cine-hero img.is-loaded` animation in index.css).
export default function StillImage({ alt, ...props }) {
  const [loaded, setLoaded] = useState(false)
  const show = useCallback(() => setLoaded(true), [])
  // Cached images are already complete by the time the node is attached.
  const attach = useCallback((node) => { if (node?.complete) setLoaded(true) }, [])

  return (
    <img
      {...props}
      alt={alt}
      ref={attach}
      className={loaded ? 'is-loaded' : undefined}
      onLoad={show}
      onError={show}
    />
  )
}
