import { projects } from '../data/projects'
import { useLanguage } from '../context/LanguageContext'
import { usePageTitle } from '../hooks/usePageTitle'

const covers = [
  '/470494883_18474095842063026_901716736404074832_n.jpg',
  '/485368670_1200446478751605_7891334092090508916_n.jpg',
  '/557670496_18528678928063026_781080253549595360_n.jpg',
  '/605389799_18545600452063026_1347790464670012594_n.jpg',
]

export default function Projects() {
  const { t, tr, lang } = useLanguage()
  usePageTitle('Projects')

  return (
    <article className="listing-page">
      <header className="page-intro animate-block">
        <p className="page-kicker">Selected Work</p>
        <h1 className="page-title">{t('projects.title')}</h1>
        <p className="page-description">{t('projects.subtitle')}</p>
      </header>

      <ol className="entry-list animate-block animate-block--delay">
        {projects.map((project, index) => (
          <li key={project.id}>
            <a href={project.link} className="entry-row" target="_blank" rel="noopener noreferrer">
              <p className="entry-row__rail">
                <span className="entry-row__index">{String(index + 1).padStart(2, '0')}</span>
                <span>{tr(project.date)}</span>
              </p>
              <div className="entry-row__copy">
                <h2>{tr(project.title)}</h2>
                <p>{tr(project.description)}</p>
                <div className="tag-list">
                  {project.tags.map((tag) => <span key={tag}>{tag}</span>)}
                </div>
              </div>
              <div className="entry-row__thumb" aria-hidden="true">
                <img src={covers[index]} alt="" loading="lazy" />
              </div>
            </a>
          </li>
        ))}
      </ol>

      <p className="listing-note">
        <span>{lang === 'zh' ? '完整代码均发布于 GitHub。' : 'Full source code is available on GitHub.'}</span>
        <a href="https://github.com/JackyHu0314" target="_blank" rel="noopener noreferrer">All repositories ↗</a>
      </p>
    </article>
  )
}
