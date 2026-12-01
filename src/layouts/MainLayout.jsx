import { Fragment, useLayoutEffect } from 'react'
import { Link, useNavigationType } from 'react-router-dom'
import Navbar from '../components/Navbar'
import GradientBackground from '../components/GradientBackground'
import SocialLinks from '../components/SocialLinks'

// `pageKey` is the path of the page on screen; `leaving` is true while it fades out
// ahead of a route change (see usePageTransition).
export default function MainLayout({ children, pageKey, leaving }) {
  const navigationType = useNavigationType()

  useLayoutEffect(() => {
    if (navigationType !== 'POP') window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
    // Scroll when the page on screen changes, not when the navigation starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageKey])

  return (
    <div className="site-shell">
      <GradientBackground />
      <Navbar />
      <main className={`site-main${leaving ? ' is-leaving' : ''}`}>
        {/* Keyed so each page mounts fresh and its entrance plays again. */}
        <Fragment key={pageKey}>{children}</Fragment>
      </main>
      <footer className="site-footer">
        <div className="site-footer-inner">
          <div className="site-footer-meta">
            <p className="site-footer-copy">© 2026 Jacky Hu</p>
            <span aria-hidden="true">·</span>
            <a href="https://github.com/JackyHu0314/Blog/blob/main/LICENSE" target="_blank" rel="noopener noreferrer">
              Code · MIT
            </a>
            <span aria-hidden="true">·</span>
            <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noopener noreferrer">
              CC BY-NC-SA 4.0
            </a>
            <span aria-hidden="true">·</span>
            <Link to="/policy">Privacy</Link>
          </div>
          <SocialLinks />
        </div>
      </footer>
    </div>
  )
}
