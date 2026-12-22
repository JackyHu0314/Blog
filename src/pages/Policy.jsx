import { useLanguage } from '../context/LanguageContext'
import './Policy.css'
import { usePageTitle } from '../hooks/usePageTitle'

export default function Policy() {
  const { lang } = useLanguage()
  usePageTitle('Policy')

  return (
    <article className="policy-page">
      <header className="page-intro animate-block">
        <p className="page-kicker">Site · Policy</p>
        <h1 className="page-title">Policy</h1>
        <p className="page-description">{lang === 'zh' ? '版权与隐私说明' : 'Copyright and privacy'}</p>
      </header>

      <div className="policy-content animate-block animate-block--delay">
        <section>
          <p className="section-index">01</p>
          <h2>Copyright</h2>
          <p>
            {lang === 'zh'
              ? '本站原创程序代码与开发文档采用 MIT 协议。允许使用、修改、分发和商用，需保留版权声明及许可文本。文章与其他内容不属于 MIT 的授权范围。'
              : 'Original source code and development documentation are licensed under MIT. Use, modification, distribution, and commercial use are permitted with the copyright and license notices retained. Articles and other content are outside its scope.'}
          </p>
          <a href="https://github.com/JackyHu0314/Blog/blob/main/LICENSE" target="_blank" rel="noopener noreferrer">
            Code · MIT ↗
          </a>
          <p>
            {lang === 'zh'
              ? '除特别说明外，本站原创文字采用 CC BY-NC-SA 4.0 许可。你可以在署名、附上原文链接、注明改动且仅限非商业用途的前提下转载或改编；改编内容须继续采用相同协议。'
              : 'Unless noted otherwise, original writing on this site is licensed under CC BY-NC-SA 4.0. You may share or adapt it with attribution, a source link, and an indication of changes for noncommercial purposes; adaptations must use the same license.'}
          </p>
          <p>
            {lang === 'zh'
              ? '第三方代码、图片、音乐、视频、字体、商标与引用内容遵循各自的许可或权利声明，不在上述许可范围内。'
              : 'Third-party code, images, music, video, fonts, trademarks, and quoted material retain their own licenses or rights notices and are excluded from these licenses.'}
          </p>
          <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noopener noreferrer">
            CC BY-NC-SA 4.0 ↗
          </a>
        </section>

        <section id="privacy">
          <p className="section-index">02</p>
          <h2>Private messages</h2>
          <p>
            {lang === 'zh'
              ? '友链申请和随记留言会通过 Cloudflare 发到我的 Gmail。邮件包含你的昵称、正文和来源页面。留言不会公开，本站数据库也不保存这些内容。申请通过后，友链页会展示你提供的站点信息。'
              : 'Cloudflare sends your nickname, message and the page URL to my Gmail inbox. Messages stay private and are not saved in the site database. If I accept a link request, the site details you provided will appear on the Links page.'}
          </p>
          <p>
            {lang === 'zh'
              ? '表单无需填写邮箱。本站使用 Cloudflare Turnstile 验证请求，并在数据库记录加盐哈希后的 IP 标识和提交时间，用于限制提交频率。每次处理新提交时会清理超过一分钟的限流记录。'
              : 'No email address is required. Cloudflare Turnstile verifies submissions. For rate limiting, the database records a salted hash of the IP address and the attempt time. Each new verified submission clears records older than one minute.'}
          </p>
        </section>

        <section>
          <p className="section-index">03</p>
          <h2>Preferences</h2>
          <p>
            {lang === 'zh'
              ? '主题与语言偏好保存在你的浏览器中。'
              : 'Theme and language preferences are stored in your browser.'}
          </p>
        </section>

        <section>
          <p className="section-index">04</p>
          <h2>External links</h2>
          <p>
            {lang === 'zh'
              ? '友链头像由对应网站提供，加载时会向该网站发起请求。本站还包含 Apple Music、Bilibili、GitHub 与其他个人网站的外部链接。'
              : 'Friend avatars are loaded from their respective sites. This site also links to Apple Music, Bilibili, GitHub, and other personal sites.'}
          </p>
        </section>
      </div>
    </article>
  )
}
