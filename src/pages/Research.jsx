import { useLanguage } from '../context/LanguageContext'
import { research } from '../data/research'
import { usePageTitle } from '../hooks/usePageTitle'

const covers = [
  '/476777263_1172193671576886_484753037395174061_n.jpg',
  '/590403149_18545600473063026_1403862960695336920_n.jpg',
  '/604069869_18545600443063026_695876252491310582_n.jpg',
  '/604444198_18545600464063026_3288618535915015183_n.jpg',
  '/476439329_1169534361842817_5942725893209506020_n.jpg',
  '/635673220_18556673077063026_4923267114466483920_n.jpg',
]

const statusOrder = { '进行中': 0, '兴趣方向': 1, '规划中': 2, '已完成': 3 }

export default function Research() {
  const { t, tr } = useLanguage()
  usePageTitle('Research')
  const ordered = [...research].sort(
    (a, b) => (statusOrder[a.status] ?? 1) - (statusOrder[b.status] ?? 1),
  )

  return (
    <article className="listing-page research-page">
      <header className="page-intro animate-block">
        <p className="page-kicker">Current Focus</p>
        <h1 className="page-title">{t('research.title')}</h1>
        <p className="page-description">{t('research.subtitle')}</p>
        <p className="page-summary">Path · Deep Learning → Robot Learning → World Models</p>
      </header>

      <ol className="entry-list animate-block animate-block--delay">
        {ordered.map((item, index) => {
          // Rows with a link (a standalone survey page under public/) open it in the same tab.
          const Row = item.link ? 'a' : 'article'
          return (
            <li key={item.id}>
              <Row className="entry-row" {...(item.link ? { href: item.link } : {})}>
                <p className="entry-row__rail">
                  <span className="entry-row__index">{String(index + 1).padStart(2, '0')}</span>
                  <span className={`research-status status-${item.status}`}>{t(`research.status.${item.status}`)}</span>
                </p>
                <div className="entry-row__copy">
                  <h2>{tr(item.title)}</h2>
                  {item.abstract ? <p>{tr(item.abstract)}</p> : null}
                  <div className="tag-list">
                    {item.tags.map((tag) => <span key={tag}>{tag}</span>)}
                  </div>
                  {item.link && <p className="entry-row__more">{tr(item.more ?? { zh: '阅读综述 →', en: 'Read the survey →' })}</p>}
                </div>
                <div className="entry-row__thumb" aria-hidden="true">
                  <img src={covers[index]} alt="" loading="lazy" />
                </div>
              </Row>
            </li>
          )
        })}
      </ol>
    </article>
  )
}
