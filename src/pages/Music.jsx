import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useLanguage } from '../context/LanguageContext'
import { musicPlaylists, musicTracks } from '../data/music'
import { journals } from '../data/journals'
import './Music.css'
import { usePageTitle } from '../hooks/usePageTitle'

const copy = {
  archiveLabel: { zh: 'Music', en: 'Music' },
  title: { zh: '在听的歌', en: 'What I listen to' },
  introduction: { zh: '最近常听的几首，还有 Apple Music 上的四个歌单。', en: 'A few songs on repeat lately, and four playlists from Apple Music.' },
  recent: { zh: '最近在听', en: 'In rotation' },
  selectTrack: { zh: '查看歌曲', en: 'Select track' },
  openTrack: { zh: '在 B 站听', en: 'Listen on Bilibili' },
  searchTrack: { zh: '在 B 站搜索', en: 'Find on Bilibili' },
  playlists: { zh: '歌单', en: 'Playlists' },
  playlistsNote: { zh: '都在 Apple Music 上', en: 'All on Apple Music' },
  openPlaylist: { zh: '在 Apple Music 打开', en: 'Open on Apple Music' },
  preview: { zh: '歌单节选', en: 'A few tracks' },
  tracks: { zh: '首', en: 'tracks' },
  fromJournal: { zh: '相关随记', en: 'From the journal' },
}

const artwork = {
  'favorite-songs': { lines: { zh: ['华语', '流行'], en: ['C-pop', 'favorites'] } },
  'hayd-style': { lines: { zh: ['轻柔', '唱作'], en: ['soft', 'vocals'] } },
  'quiet-with-u': { lines: { zh: ['Lo-fi', 'ambient'], en: ['Lo-fi', 'ambient'] } },
  'alternative-rnb': { lines: { zh: ['另类', 'R&B'], en: ['alt', 'R&B'] } },
}

function ExternalArrow() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path d="M5 3h8v8M13 3 3 13" />
    </svg>
  )
}

function Playlist({ playlist, index }) {
  const { tr } = useLanguage()
  const art = artwork[playlist.id]

  return (
    <li className="music-playlist">
      <a className="music-playlist-link" href={playlist.appleMusicUrl} target="_blank" rel="noopener noreferrer" aria-label={`${tr(copy.openPlaylist)} · ${tr(playlist.title)}`}>
        <div className={`music-art music-art--${playlist.id}`} aria-hidden="true">
          <small>{String(index + 1).padStart(2, '0')}</small>
          <span>{tr(art.lines).map((line) => <span key={line}>{line}</span>)}</span>
          <small>Apple Music</small>
        </div>
        <h3>{tr(playlist.title)} <ExternalArrow /></h3>
        <p>{playlist.trackCount} {tr(copy.tracks)} · {tr(playlist.duration)}</p>
      </a>
      <details className="music-playlist-details">
        <summary aria-label={`${tr(playlist.title)} · ${tr(copy.preview)}`}>{tr(copy.preview)} <span aria-hidden="true">+</span></summary>
        <div className="music-playlist-description">
          <p>{tr(playlist.description)}</p>
        </div>
        <ol>
          {playlist.previewTracks.slice(0, 3).map((track) => (
            <li key={track.url}>
              <a href={track.url} target="_blank" rel="noopener noreferrer">
                <strong>{track.title}</strong>
                <small>{track.artist}</small>
              </a>
            </li>
          ))}
        </ol>
      </details>
    </li>
  )
}

export default function Music() {
  const { tr } = useLanguage()
  usePageTitle('Music')
  const [selectedId, setSelectedId] = useState(() => (musicTracks.find((track) => track.featured) ?? musicTracks[0]).id)
  const selectedTrack = musicTracks.find((track) => track.id === selectedId)

  return (
    <article className="music-page">
      <header className="music-intro animate-block">
        <div>
          <p className="page-kicker">{tr(copy.archiveLabel)}</p>
          <h1>{tr(copy.title)}</h1>
        </div>
        <p className="music-introduction">{tr(copy.introduction)}</p>
      </header>

      <div className="music-spread animate-block animate-block--delay">
        <section className="music-feature" aria-labelledby="selected-track-title" id="selected-track">
          <img
            className="music-feature-cover"
            src={selectedTrack.cover}
            alt={`${tr(selectedTrack.title)} — ${tr(selectedTrack.artist)}`}
            width="592"
            height="592"
            fetchPriority="high"
          />
          <div className="music-feature-caption">
            <h2 id="selected-track-title">{tr(selectedTrack.title)}</h2>
            <p>{tr(selectedTrack.artist)}</p>
          </div>
          <a className="music-outbound" href={selectedTrack.bilibiliUrl} target="_blank" rel="noopener noreferrer" aria-label={tr(selectedTrack.linkLabel)}>
            {tr(selectedTrack.bilibiliUrl.includes('search.bilibili.com') ? copy.searchTrack : copy.openTrack)}
            <ExternalArrow />
          </a>
        </section>

        <section className="music-rotation" aria-labelledby="rotation-title">
          <div className="music-section-heading">
            <h2 id="rotation-title">{tr(copy.recent)}</h2>
            <span>{String(musicTracks.length).padStart(2, '0')}</span>
          </div>
          <ol className="music-track-list">
            {musicTracks.map((track, index) => {
              const selected = track.id === selectedId
              return (
                <li key={track.id}>
                  <button
                    className="music-track"
                    type="button"
                    aria-pressed={selected}
                    aria-controls="selected-track"
                    aria-label={`${tr(copy.selectTrack)} · ${tr(track.title)} — ${tr(track.artist)}`}
                    onClick={() => setSelectedId(track.id)}
                  >
                    {selected ? (
                      <span className="music-track-index" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                    ) : (
                      <img src={track.cover} alt="" width="44" height="44" />
                    )}
                    <span className="music-track-copy"><strong>{tr(track.title)}</strong><small>{tr(track.artist)}</small></span>
                    <span className="music-track-marker" aria-hidden="true" />
                  </button>
                </li>
              )
            })}
          </ol>
          <p className="music-listening-note" aria-live="polite" aria-atomic="true">{tr(selectedTrack.note)}</p>
        </section>
      </div>

      <section className="music-collection" aria-labelledby="playlist-title">
        <div className="music-section-heading">
          <h2 id="playlist-title">{tr(copy.playlists)}</h2>
          <p>{tr(copy.playlistsNote)}</p>
        </div>
        <ol className="music-playlists">
          {musicPlaylists.map((playlist, index) => <Playlist key={playlist.id} playlist={playlist} index={index} />)}
        </ol>
      </section>

      {journals.length > 0 ? (
        <aside className="music-journal" aria-labelledby="music-journal-title">
          <h2 id="music-journal-title">{tr(copy.fromJournal)}</h2>
          {journals.slice(0, 2).map((journal) => (
            <Link key={journal.id} to={`/journal/${journal.id}`}>
              <span>{tr(journal.title)}</span>
              <time dateTime={journal.date}>{journal.date.replaceAll('-', '.')}</time>
            </Link>
          ))}
        </aside>
      ) : null}
    </article>
  )
}
