import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useLanguage } from '../context/LanguageContext'
import { journals } from '../data/journals'
import { musicTracks } from '../data/music'
import StillImage from '../components/StillImage'
import Reveal from '../components/Reveal'
import { usePageTitle } from '../hooks/usePageTitle'

// Chooses the journal whose photo opens the home page as a full-bleed still.
// `entries` is the journals array; each may carry `image: { src, alt, width, height }`.
// Return one journal object, or null to fall back to the plain home still below.
const HERO_MIN_WIDTH = 1200

// Shown on its own, with no caption or link, while no journal has a photo to offer.
// The Listening room below already shows the featured record, so the hero must not repeat it.
const HOME_STILL = {
  src: '/images/journal/someday.jpg',
  alt: {
    zh: '海边的共享长桌旁，人们正使用笔记本电脑工作',
    en: 'People working on laptops at a shared table overlooking the sea',
  },
  width: 1279,
  height: 1702,
}

const byNewest = (a, b) => b.date.localeCompare(a.date)

// Newest journal whose photo is wide enough to stay sharp at full bleed.
function pickHeroJournal(entries) {
  return [...entries].sort(byNewest).find((entry) => entry.image?.width >= HERO_MIN_WIDTH) ?? null
}

export default function Landing() {
  const { lang, tr, t } = useLanguage()
  usePageTitle(null)

  const hero = useMemo(() => pickHeroJournal(journals), [])
  const featuredTrack = musicTracks.find((track) => track.featured) ?? musicTracks[0]

  const recent = useMemo(
    () => [...journals].sort(byNewest).filter((journal) => journal.id !== hero?.id).slice(0, 3),
    [hero],
  )

  const still = hero
    ? {
        src: hero.image.src,
        alt: tr(hero.image.alt),
        kicker: `Journal · ${hero.date.replaceAll('-', '.')}`,
        title: tr(hero.title),
        to: `/journal/${hero.id}`,
      }
    : null

  return (
    <article className="home-page home-page--cinema">
      {still ? (
        <Link className="cine-hero" to={still.to}>
          <StillImage src={still.src} alt={still.alt} fetchPriority="high" />
          <div className="cine-hero-caption">
            <p className="cine-kicker">{still.kicker}</p>
            <h1>{still.title}</h1>
          </div>
        </Link>
      ) : (
        <figure className="cine-hero">
          <StillImage
            src={HOME_STILL.src}
            alt={tr(HOME_STILL.alt)}
            width={HOME_STILL.width}
            height={HOME_STILL.height}
            fetchPriority="high"
          />
          <h1 className="sr-only">Jacky&apos;s Blog</h1>
        </figure>
      )}

      <header className="cine-intro animate-block animate-block--late">
        <div className="cine-intro-lead">
          <p className="cine-kicker">Jacky Hu · Mathematics, XJTU</p>
          <div className="cine-links" aria-label={lang === 'zh' ? '个人链接' : 'Profile links'}>
            <a href="https://github.com/JackyHu0314" target="_blank" rel="noopener noreferrer">GitHub</a>
            <a href="https://www.xiaohongshu.com/search_result?keyword=JackyUnique" target="_blank" rel="noopener noreferrer">JackyUnique</a>
            <a href="mailto:jackyhu2008.03.14@gmail.com">Email</a>
            <Link to="/about">About</Link>
          </div>
        </div>
        <p className="cine-now">
          <span className="cine-kicker">Now</span>
          {lang === 'zh' ? '机器人学习（世界模型）、视频生成、图像生成' : 'Robot learning (world models), video generation, image generation'}
        </p>
      </header>

      {recent.length > 0 ? (
      <Reveal as="section" className="cine-section" aria-labelledby="home-journal-title">
        <div className="cine-section-head">
          <h2 id="home-journal-title" className="cine-kicker">Journal</h2>
          <Link className="cine-more" to="/journal">{lang === 'zh' ? '全部随记' : 'All notes'} →</Link>
        </div>
        <div className="cine-stills">
          {recent.map((journal) => (
            <Link className="cine-still" to={`/journal/${journal.id}`} key={journal.id}>
              {journal.image ? (
                <div className="cine-still-frame" aria-hidden="true">
                  <img src={journal.image.src} alt="" loading="lazy" decoding="async" />
                </div>
              ) : null}
              <p className="cine-still-meta">
                <time dateTime={journal.date}>{journal.date.replaceAll('-', '.')}</time>
                <span aria-hidden="true">·</span>
                <span>{t(`journal.categories.${journal.category}`)}</span>
              </p>
              <h3>{tr(journal.title)}</h3>
              <p className="cine-still-excerpt">{tr(journal.excerpt)}</p>
            </Link>
          ))}
        </div>
      </Reveal>
      ) : null}

      <Reveal as="section" className="cine-section" aria-labelledby="home-listening-title">
        <div className="cine-section-head">
          <h2 id="home-listening-title" className="cine-kicker">Listening room</h2>
          <Link className="cine-more" to="/music">{lang === 'zh' ? '喜欢 Hayd' : 'I like Hayd'} →</Link>
        </div>
        <div className="cine-room">
          <Link className="cine-room-cover" to="/music" tabIndex={-1} aria-hidden="true">
            <img src={featuredTrack.cover} alt="" loading="lazy" decoding="async" />
          </Link>
          <div className="cine-room-copy">
            <h3><Link to="/music">{tr(featuredTrack.title)}</Link></h3>
            <p className="cine-room-artist">{tr(featuredTrack.artist)}</p>
            {tr(featuredTrack.note) ? <p className="cine-room-note">{tr(featuredTrack.note)}</p> : null}
          </div>
          <div className="cine-room-rotation">
            <p className="cine-kicker">{lang === 'zh' ? '最近在听' : 'In rotation'}</p>
            <ol className="cine-tracks">
              {musicTracks.map((track, index) => (
                <li key={track.id}>
                  <span>{String(index + 1).padStart(2, '0')}</span>
                  <strong>{tr(track.title)}</strong>
                  <small>{tr(track.artist)}</small>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </Reveal>
    </article>
  )
}
