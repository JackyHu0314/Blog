import { useEffect, useId, useRef, useState } from 'react'
import { commentsConfig } from '../config/comments'
import { useLanguage } from '../context/LanguageContext'
import { useTheme } from '../context/ThemeContext'
import './CommentSection.css'

let turnstileScriptPromise

const copy = {
  links: {
    title: { zh: '申请友链', en: 'Request a link exchange' },
    guide: {
      zh: '请写下站名、简介、网址和头像链接。申请通过后，只有站点信息会展示在友链页。',
      en: 'Include your site name, description, URL and avatar URL. Only approved site details will appear here.',
    },
    label: { zh: '站点信息', en: 'Site details' },
    placeholder: { zh: '站名\n简介\n网址\n头像链接', en: 'Name\nDescription\nURL\nAvatar URL' },
    submit: { zh: '发送申请', en: 'Send request' },
  },
  journal: {
    title: { zh: '给我留言', en: 'Write to me' },
    guide: {
      zh: '如果希望收到回复，可以在留言里留下联系方式。',
      en: 'If you’d like a reply, include a way to reach you in your message.',
    },
    label: { zh: '留言内容', en: 'Message' },
    placeholder: { zh: '写下你想说的话…', en: 'What’s on your mind?' },
    submit: { zh: '发送留言', en: 'Send message' },
  },
  privacy: {
    zh: '留言会直接发到我的邮箱，不会公开。',
    en: 'Your message goes straight to my inbox and stays private.',
  },
  nicknameLabel: { zh: '昵称', en: 'Nickname' },
  nicknamePlaceholder: { zh: '怎么称呼你？', en: 'What should I call you?' },
  required: { zh: '必填', en: 'Required' },
  verificationLabel: { zh: '人机验证', en: 'Verification' },
  verificationLoading: { zh: '正在载入验证组件…', en: 'Loading verification…' },
  verificationError: { zh: '验证组件暂时不可用', en: 'Verification is temporarily unavailable' },
  retryVerification: { zh: '重新载入验证', en: 'Reload verification' },
  submitting: { zh: '正在发送…', en: 'Sending…' },
  sent: { zh: '已发送至我的邮箱，谢谢你！', en: 'Sent to my inbox. Thank you!' },
  unavailable: { zh: '留言暂时不可用，请稍后再试。', en: 'Messaging is temporarily unavailable. Please try again later.' },
  errors: {
    requiredFields: { zh: '请填写昵称和正文', en: 'Please enter a nickname and a message.' },
    content_too_short: { zh: '正文至少需要 2 个字符', en: 'Please enter at least two characters.' },
    verificationRequired: { zh: '请先完成人机验证', en: 'Please complete the verification first.' },
    rate_limited: { zh: '发送太频繁了，请稍等一分钟再试。', en: 'Too many attempts. Try again in a minute.' },
    turnstile_failed: { zh: '人机验证失败，请重新验证。', en: 'Verification failed. Please verify again.' },
    invalid_payload: { zh: '请检查昵称和正文后重试。', en: 'Please check the nickname and message.' },
    delivery_failed: { zh: '邮件发送失败，内容已保留在表单里，请稍后重试。', en: 'Email delivery failed. Your text is still here. Please try again.' },
    generic: { zh: '未能确认发送结果，内容已保留在表单里。', en: 'We couldn’t confirm delivery. Your text is still here.' },
  },
}

function loadTurnstileScript() {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('window_unavailable'))
  }

  if (window.turnstile) {
    return Promise.resolve(window.turnstile)
  }

  if (!turnstileScriptPromise) {
    const pending = new Promise((resolve, reject) => {
      let script = document.querySelector('script[data-turnstile-script="true"]')

      if (script?.dataset.turnstileState === 'failed') {
        script.remove()
        script = null
      }

      const handleLoad = () => {
        if (window.turnstile) {
          script.dataset.turnstileState = 'loaded'
          resolve(window.turnstile)
          return
        }

        script.dataset.turnstileState = 'failed'
        script.remove()
        reject(new Error('turnstile_api_unavailable'))
      }

      const handleError = () => {
        script.dataset.turnstileState = 'failed'
        script.remove()
        reject(new Error('turnstile_script_failed'))
      }

      if (script) {
        script.addEventListener('load', handleLoad, { once: true })
        script.addEventListener('error', handleError, { once: true })

        if (script.dataset.turnstileState === 'loaded') {
          queueMicrotask(handleLoad)
        }
        return
      }

      script = document.createElement('script')
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      script.async = true
      script.defer = true
      script.dataset.turnstileScript = 'true'
      script.dataset.turnstileState = 'loading'
      script.addEventListener('load', handleLoad, { once: true })
      script.addEventListener('error', handleError, { once: true })
      document.head.appendChild(script)
    })

    turnstileScriptPromise = pending.catch((error) => {
      turnstileScriptPromise = undefined
      throw error
    })
  }

  return turnstileScriptPromise
}

export default function CommentSection({ articleId }) {
  // A new page gets an independent draft and verification token.
  return <MessageForm key={articleId} articleId={articleId} />
}

function MessageForm({ articleId }) {
  const { lang, tr } = useLanguage()
  const { theme } = useTheme()
  const fields = articleId === 'links:applications' ? copy.links : copy.journal
  const id = useId()
  const turnstileRef = useRef(null)
  const widgetIdRef = useRef(null)
  const submitControllerRef = useRef(null)
  const canComment = Boolean(articleId && commentsConfig.apiBaseUrl && commentsConfig.turnstileSiteKey)
  const [nickname, setNickname] = useState('')
  const [content, setContent] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [verificationAttempt, setVerificationAttempt] = useState(0)
  const verificationKey = `${articleId}:${theme}:${lang}:${verificationAttempt}`
  const [verificationResult, setVerificationResult] = useState({
    key: '',
    status: 'idle',
    token: '',
  })

  const activeVerification = verificationResult.key === verificationKey
    ? verificationResult
    : { status: 'loading', token: '' }

  useEffect(() => () => submitControllerRef.current?.abort(), [])

  useEffect(() => {
    if (!canComment || !turnstileRef.current) return undefined

    let cancelled = false
    const currentVerificationKey = verificationKey

    const markVerification = (status, token = '') => {
      if (cancelled) return
      setVerificationResult({ key: currentVerificationKey, status, token })
    }

    loadTurnstileScript()
      .then((turnstile) => {
        if (cancelled || !turnstileRef.current) return

        const options = {
          sitekey: commentsConfig.turnstileSiteKey,
          action: 'comment',
          theme: theme === 'dark' ? 'dark' : 'light',
          language: lang === 'zh' ? 'zh-cn' : 'en',
          callback: (token) => {
            markVerification('verified', token)
          },
          'expired-callback': () => markVerification('ready'),
          'timeout-callback': () => markVerification('ready'),
          'error-callback': () => {
            markVerification('error')
          },
        }

        markVerification('ready')
        try {
          widgetIdRef.current = turnstile.render(turnstileRef.current, {
            ...options,
            size: turnstileRef.current.clientWidth < 300 ? 'compact' : 'flexible',
          })
        } catch {
          turnstileRef.current.replaceChildren()
          widgetIdRef.current = turnstile.render(turnstileRef.current, options)
        }
      })
      .catch(() => {
        markVerification('error')
      })

    return () => {
      cancelled = true
      if (window.turnstile && widgetIdRef.current != null) {
        window.turnstile.remove(widgetIdRef.current)
      }
      widgetIdRef.current = null
    }
  }, [canComment, lang, theme, verificationKey])

  const submit = async (event) => {
    event.preventDefault()
    if (submitControllerRef.current) return
    if (!nickname.trim() || !content.trim()) return setFeedback('requiredFields')
    if (content.trim().length < 2) return setFeedback('content_too_short')
    if (!activeVerification.token) return setFeedback('verificationRequired')

    const controller = new AbortController()
    submitControllerRef.current = controller
    setSubmitting(true)
    setFeedback('')
    try {
      const response = await fetch(`${commentsConfig.apiBaseUrl}/comments`, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          articleId,
          nickname: nickname.trim(),
          content: content.trim(),
          turnstileToken: activeVerification.token,
        }),
      })
      const data = await response.json()
      if (controller.signal.aborted) return
      if (response.ok && data.status === 'sent') {
        setNickname('')
        setContent('')
        setFeedback('sent')
      } else {
        setFeedback(Object.hasOwn(copy.errors, data.error) ? data.error : 'generic')
      }
    } catch {
      if (!controller.signal.aborted) setFeedback('generic')
    } finally {
      if (!controller.signal.aborted) {
        submitControllerRef.current = null
        setSubmitting(false)
        // A failed delivery can also consume the one-use Turnstile token.
        setVerificationAttempt((attempt) => attempt + 1)
      }
    }
  }

  const sent = feedback === 'sent'
  return (
    <section id="comments" className="comment-section" aria-labelledby={id}>
      <header className="comment-intro">
        <p className="page-kicker">Private mail</p>
        <h2 id={id}>{tr(fields.title)}</h2>
        <p id={id + '-privacy'}>{tr(copy.privacy)}</p>
        <p>{tr(fields.guide)}</p>
      </header>
      {!canComment ? <p role="status">{tr(copy.unavailable)}</p> : (
        <form className="comment-form" onSubmit={submit} aria-labelledby={id} aria-describedby={id + '-privacy'} aria-busy={submitting}>
          <label className="comment-field">
            <span>{tr(copy.nicknameLabel)} <small>{tr(copy.required)}</small></span>
            <input
              placeholder={tr(copy.nicknamePlaceholder)}
              value={nickname}
              onChange={(event) => { setNickname(event.target.value); setFeedback('') }}
              maxLength={30}
              autoComplete="nickname"
              readOnly={submitting}
              required
            />
          </label>
          <label className="comment-field">
            <span>{tr(fields.label)} <small>{content.length} / 500</small></span>
            <textarea
              placeholder={tr(fields.placeholder)}
              value={content}
              onChange={(event) => { setContent(event.target.value); setFeedback('') }}
              rows={5}
              minLength={2}
              maxLength={500}
              readOnly={submitting}
              required
            />
          </label>
          <div className="comment-actions">
            <div role="group" aria-label={tr(copy.verificationLabel)}>
              <div ref={turnstileRef} className="comment-verification__widget" />
              {activeVerification.status === 'loading' && <p role="status">{tr(copy.verificationLoading)}</p>}
              {activeVerification.status === 'error' && (
                <p role="alert">
                  {tr(copy.verificationError)}{' '}
                  <button type="button" onClick={() => setVerificationAttempt((attempt) => attempt + 1)}>
                    {tr(copy.retryVerification)}
                  </button>
                </p>
              )}
            </div>
            <button className="comment-submit" type="submit" disabled={submitting || !activeVerification.token}>
              {tr(submitting ? copy.submitting : fields.submit)}
              <span aria-hidden="true">↗</span>
            </button>
          </div>
          <p className="comment-feedback" role={feedback && !sent ? 'alert' : 'status'}>
            {feedback && tr(sent ? copy.sent : copy.errors[feedback])}
          </p>
        </form>
      )}
    </section>
  )
}
