import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import worker from './index.js'

const origin = 'https://www.jackyhu.top'

function setup(t) {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  for (const name of ['0001_create_comments', '0002_mail_rate_limit']) {
    db.exec(readFileSync(new URL('../migrations/' + name + '.sql', import.meta.url), 'utf8'))
  }
  const mail = []
  const env = {
    MAIL_FROM: 'blog@example.com',
    MAIL_TO: 'owner@example.com',
    EMAIL: { async send(message) { mail.push(message) } },
    DISABLE_TURNSTILE: 'true',
    IP_HASH_SALT: 'test-only',
    DB: {
      prepare(sql) {
        const statement = db.prepare(sql)
        return { bind: (...args) => () => ({ meta: statement.run(...args) }) }
      },
      batch: statements => statements.map(run => run()),
    },
  }
  const post = (overrides = {}, site = origin) => worker.fetch(new Request(origin + '/comments', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'CF-Connecting-IP': '192.0.2.12',
      Origin: site,
    },
    body: JSON.stringify({
      articleId: 'links:applications',
      nickname: '访客',
      content: '一行\n第二行 <b>Hi</b>',
      ...overrides,
    }),
  }), env)
  return { db, env, mail, post }
}

test('both forms send only to the configured inbox and leave no public or stored message', async t => {
  const { db, env, mail, post } = setup(t)
  for (const [articleId, path] of [['links:applications', 'links'], ['journal:post-1', 'journal/post-1']]) {
    const response = await post({ articleId, to: 'other@example.org' })
    assert.deepEqual(await response.json(), { status: 'sent' })
    const message = mail.at(-1)
    assert.equal(message.to, env.MAIL_TO)
    assert.ok(message.text.includes(origin + '/' + path + '\n'))
    assert.ok(message.text.includes('一行\n第二行 <b>Hi</b>'))
    assert.ok(message.html.includes('&lt;b&gt;Hi&lt;/b&gt;'))
    const listing = await worker.fetch(new Request(origin + '/comments?articleId=' + articleId), env)
    assert.deepEqual(await listing.json(), { comments: [] })
  }
  assert.equal(mail.length, 2)
  assert.equal(db.prepare('SELECT count(*) AS n FROM comments').get().n, 0)
  const row = db.prepare('SELECT * FROM mail_attempts').get()
  assert.deepEqual(Object.keys(row), ['ip_hash', 'attempted_at'])
  assert.notEqual(row.ip_hash, '192.0.2.12')
})

test('rate limit is shared across pages and expired attempts are removed', async t => {
  const { db, mail, post } = setup(t)
  for (let i = 0; i < 3; i++) assert.equal((await post()).status, 200)
  assert.equal((await post({ articleId: 'journal:test' })).status, 429)
  assert.equal(mail.length, 3)
  db.exec('UPDATE mail_attempts SET attempted_at = 0')
  assert.equal((await post()).status, 200)
  assert.equal(db.prepare('SELECT count(*) AS n FROM mail_attempts').get().n, 1)
})

test('untrusted origins, invalid fields and missing verification never send', async t => {
  const { env, mail, post } = setup(t)
  assert.equal((await post({}, 'https://example.org')).status, 403)
  for (const invalid of [{ articleId: 'other' }, { nickname: 'X\r\nCc: a@b.co' }, { content: 'a'.repeat(501) }]) {
    assert.equal((await post(invalid)).status, 400)
  }
  env.DISABLE_TURNSTILE = 'false'
  assert.deepEqual(await (await post()).json(), { error: 'turnstile_failed' })
  assert.equal(mail.length, 0)
})

test('binding errors cannot return success or disclose provider details', async t => {
  const { env, post } = setup(t)
  env.EMAIL.send = async () => { throw new Error('private provider error') }
  const response = await post()
  assert.equal(response.status, 502)
  assert.deepEqual(await response.json(), { error: 'delivery_failed' })
  delete env.EMAIL
  assert.equal((await post()).status, 503)
})
