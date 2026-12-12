import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startTestServer, Client, openSocket, PASSWORD } from '../test-helpers.js'

let srv
before(async () => {
  srv = await startTestServer()
})
after(() => srv.close())

test('send, history, unread counts, read marking', async () => {
  const a = await srv.user('c_a')
  const b = await srv.user('c_b')
  const sent = await a.post(`/api/chats/${b.me.id}/messages`, { text: '  Salom  ' })
  assert.equal(sent.status, 201)
  assert.deepEqual(Object.keys(sent.json.message).sort(), ['createdAt', 'deleted', 'fromMe', 'id', 'readAt', 'text'])
  assert.equal(sent.json.message.text, 'Salom')
  assert.equal(sent.json.message.fromMe, true)
  assert.equal(sent.json.message.readAt, null)
  await a.post(`/api/chats/${b.me.id}/messages`, { text: '<b>html</b> stays text' })

  assert.equal((await b.get('/api/me/counters')).json.unreadMessages, 2)
  const chats = await b.get('/api/chats')
  assert.equal(chats.json.chats.length, 1)
  assert.equal(chats.json.chats[0].user.username, 'c_a')
  assert.equal(chats.json.chats[0].unread, 2)
  assert.equal(chats.json.chats[0].lastMessage.text, '<b>html</b> stays text')
  assert.equal(chats.json.chats[0].lastMessage.fromMe, false)
  assert.equal((await a.get('/api/chats')).json.chats[0].unread, 0)

  // the sender reading history does not mark their own messages
  const mine = await a.get(`/api/chats/${b.me.id}/messages`)
  assert.equal(mine.json.messages.length, 2)
  assert.equal(mine.json.messages[0].readAt, null)
  assert.equal((await b.get('/api/me/counters')).json.unreadMessages, 2)

  const hist = await b.get(`/api/chats/${a.me.id}/messages`)
  assert.equal(hist.status, 200)
  assert.deepEqual(hist.json.messages.map((m) => m.text), ['Salom', '<b>html</b> stays text'])
  assert.equal(hist.json.hasMore, false)
  assert.ok(hist.json.messages.every((m) => m.fromMe === false && m.readAt))
  assert.equal((await b.get('/api/me/counters')).json.unreadMessages, 0)
  assert.equal((await b.get('/api/chats')).json.chats[0].unread, 0)
  // sender now sees read receipts
  const after = await a.get(`/api/chats/${b.me.id}/messages`)
  assert.ok(after.json.messages.every((m) => m.readAt));
  assert.equal((await a.get('/api/chats')).json.chats[0].lastMessage.readAt !== null, true)
})

test('explicit read endpoint', async () => {
  const a = await srv.user('r_a')
  const b = await srv.user('r_b')
  await a.post(`/api/chats/${b.me.id}/messages`, { text: 'one' })
  assert.equal((await b.get('/api/me/counters')).json.unreadMessages, 1)
  assert.equal((await b.post(`/api/chats/${a.me.id}/read`)).status, 204)
  assert.equal((await b.get('/api/me/counters')).json.unreadMessages, 0)
  assert.equal((await b.post('/api/chats/99999/read')).status, 404)
})

test('history paging: ascending order, before, hasMore, limits', async () => {
  const a = await srv.user('p_a')
  const b = await srv.user('p_b')
  const ids = []
  for (let i = 1; i <= 7; i++) ids.push((await a.post(`/api/chats/${b.me.id}/messages`, { text: `m${i}` })).json.message.id)
  const first = await b.get(`/api/chats/${a.me.id}/messages?limit=3`)
  assert.deepEqual(first.json.messages.map((m) => m.text), ['m5', 'm6', 'm7'])
  assert.equal(first.json.hasMore, true)
  const second = await b.get(`/api/chats/${a.me.id}/messages?limit=3&before=${first.json.messages[0].id}`)
  assert.deepEqual(second.json.messages.map((m) => m.text), ['m2', 'm3', 'm4'])
  assert.equal(second.json.hasMore, true)
  const third = await b.get(`/api/chats/${a.me.id}/messages?limit=3&before=${second.json.messages[0].id}`)
  assert.deepEqual(third.json.messages.map((m) => m.text), ['m1'])
  assert.equal(third.json.hasMore, false)
  const exact = await b.get(`/api/chats/${a.me.id}/messages?limit=7`)
  assert.equal(exact.json.messages.length, 7)
  assert.equal(exact.json.hasMore, false)
  assert.equal((await b.get(`/api/chats/${a.me.id}/messages?limit=999`)).status, 200)
  assert.equal((await b.get(`/api/chats/${a.me.id}/messages?limit=0`)).json.error.code, 'validation')
  assert.equal((await b.get(`/api/chats/${a.me.id}/messages?before=x`)).json.error.code, 'validation')
  void ids
})

test('chat list is ordered by latest activity', async () => {
  const me = await srv.user('o_me')
  const x = await srv.user('o_x')
  const y = await srv.user('o_y')
  await me.post(`/api/chats/${x.me.id}/messages`, { text: 'first' })
  await me.post(`/api/chats/${y.me.id}/messages`, { text: 'second' })
  assert.deepEqual((await me.get('/api/chats')).json.chats.map((c) => c.user.username), ['o_y', 'o_x'])
  await x.post(`/api/chats/${me.me.id}/messages`, { text: 'reply' })
  assert.deepEqual((await me.get('/api/chats')).json.chats.map((c) => c.user.username), ['o_x', 'o_y'])
})

test('delete for everyone keeps the place', async () => {
  const a = await srv.user('d_a')
  const b = await srv.user('d_b')
  const m = (await a.post(`/api/chats/${b.me.id}/messages`, { text: 'secret' })).json.message
  assert.equal((await b.del(`/api/messages/${m.id}`)).status, 404) // only the author
  assert.equal((await srv.client().del(`/api/messages/${m.id}`)).status, 401)
  assert.equal((await a.del('/api/messages/999999')).status, 404)
  assert.equal((await a.del(`/api/messages/${m.id}`)).status, 204)
  assert.equal((await a.del(`/api/messages/${m.id}`)).status, 204) // idempotent
  for (const c of [a, b]) {
    const msgs = (await c.get(`/api/chats/${c === a ? b.me.id : a.me.id}/messages`)).json.messages
    assert.equal(msgs.length, 1)
    assert.equal(msgs[0].id, m.id)
    assert.equal(msgs[0].deleted, true)
    assert.equal(msgs[0].text, '')
  }
  assert.equal((await b.get('/api/me/counters')).json.unreadMessages, 0)
  assert.equal(srv.db.prepare('SELECT body FROM messages WHERE id = ?').get(m.id).body, '')
  assert.equal((await b.get('/api/chats')).json.chats[0].lastMessage.deleted, true)
})

test('send validation, self, unknown and blocked users', async () => {
  const a = await srv.user('v_a')
  const b = await srv.user('v_b')
  for (const text of ['', '   ', 'x'.repeat(2001), 5, undefined, 'bad\u0000char']) {
    const r = await a.post(`/api/chats/${b.me.id}/messages`, { text })
    assert.equal(r.status, 400, String(text).slice(0, 10))
    assert.ok(r.json.error.fields.text)
  }
  assert.equal((await a.post(`/api/chats/${b.me.id}/messages`, { text: 'x'.repeat(2000) })).status, 201)
  const self = await a.post(`/api/chats/${a.me.id}/messages`, { text: 'me' })
  assert.equal(self.status, 400)
  assert.equal(self.json.error.code, 'self_action')
  assert.equal((await a.get(`/api/chats/${a.me.id}/messages`)).json.error.code, 'self_action')
  assert.equal((await a.post('/api/chats/999999/messages', { text: 'hi' })).status, 404)
  assert.equal((await a.get('/api/chats/999999/messages')).status, 404)
  assert.equal((await srv.client().get('/api/chats')).status, 401)

  const admin = await srv.admin('v_admin')
  await admin.patch(`/api/admin/users/${b.me.id}`, { status: 'blocked' })
  assert.equal((await a.post(`/api/chats/${b.me.id}/messages`, { text: 'hi' })).status, 404)
  assert.equal((await a.get(`/api/chats/${b.me.id}/messages`)).status, 404)
  assert.equal((await a.get('/api/chats')).json.chats.length, 0)
  assert.equal((await a.get('/api/me/counters')).json.unreadMessages, 0)
})

test('30 messages per minute per user', async () => {
  const s = await startTestServer({ limits: { messages: 3 } })
  try {
    const a = await s.user('lim_a')
    const b = await s.user('lim_b')
    for (let i = 0; i < 3; i++) assert.equal((await a.post(`/api/chats/${b.me.id}/messages`, { text: 'x' })).status, 201)
    const r = await a.post(`/api/chats/${b.me.id}/messages`, { text: 'x' })
    assert.equal(r.status, 429)
    assert.equal(r.json.error.code, 'too_many_attempts')
    assert.ok(r.headers.get('retry-after'))
    assert.equal((await b.post(`/api/chats/${a.me.id}/messages`, { text: 'x' })).status, 201)
  } finally {
    await s.close()
  }
  // and the default really is 30
  const a = await srv.user('lim30_a')
  const b = await srv.user('lim30_b')
  let last
  for (let i = 0; i < 31; i++) last = await a.post(`/api/chats/${b.me.id}/messages`, { text: 'x' })
  assert.equal(last.status, 429)
})

test('WebSocket: message, read, delete frames for both devices', async () => {
  const a = await srv.user('w_a')
  const b = await srv.user('w_b')
  const sa = await a.socket()
  const sa2 = await a.socket() // second device of a
  const sb = await b.socket()
  await Promise.all([sa.opened, sa2.opened, sb.opened])

  const m = (await a.post(`/api/chats/${b.me.id}/messages`, { text: 'live' })).json.message
  const toB = await sb.next((f) => f.type === 'message')
  assert.equal(toB.chatUserId, a.me.id)
  assert.equal(toB.message.id, m.id)
  assert.equal(toB.message.fromMe, false)
  assert.equal(toB.message.text, 'live')
  for (const s of [sa, sa2]) {
    const own = await s.next((f) => f.type === 'message')
    assert.equal(own.chatUserId, b.me.id)
    assert.equal(own.message.fromMe, true)
  }

  await b.get(`/api/chats/${a.me.id}/messages`)
  const read = await sa.next((f) => f.type === 'read')
  assert.deepEqual(read, { type: 'read', chatUserId: b.me.id })
  assert.ok(await sb.quiet((f) => f.type === 'read'))
  // reading again with nothing new sends nothing
  await b.post(`/api/chats/${a.me.id}/read`)
  assert.ok(await sa.quiet((f) => f.type === 'read'))

  await a.del(`/api/messages/${m.id}`)
  const delB = await sb.next((f) => f.type === 'message_deleted')
  assert.deepEqual(delB, { type: 'message_deleted', chatUserId: a.me.id, id: m.id })
  const delA = await sa2.next((f) => f.type === 'message_deleted')
  assert.deepEqual(delA, { type: 'message_deleted', chatUserId: b.me.id, id: m.id })
  for (const s of [sa, sa2, sb]) s.close()
})

test('WebSocket: follow, unfollow and presence', async () => {
  const a = await srv.user('wf_a')
  const b = await srv.user('wf_b')
  const sa = await a.socket()
  await sa.opened
  await b.post(`/api/users/${a.me.id}/follow`)
  const f = await sa.next((x) => x.type === 'follow')
  assert.equal(f.user.username, 'wf_b')
  assert.equal(f.user.isFollowing, false)
  assert.equal(f.user.following, 1)
  await b.post(`/api/users/${a.me.id}/follow`) // idempotent: no second event
  assert.ok(await sa.quiet((x) => x.type === 'follow'))
  await b.del(`/api/users/${a.me.id}/follow`)
  assert.deepEqual(await sa.next((x) => x.type === 'unfollow'), { type: 'unfollow', userId: b.me.id })

  // presence: online while a socket is open, even when last_seen_at is old
  srv.db.prepare("UPDATE users SET last_seen_at = '2020-01-01T00:00:00.000Z' WHERE id = ?").run(a.me.id)
  assert.equal((await b.get('/api/users/by-username/wf_a')).json.user.online, true)
  sa.close()
  await sa.closed
  await new Promise((r) => setTimeout(r, 50))
  srv.db.prepare("UPDATE users SET last_seen_at = '2020-01-01T00:00:00.000Z' WHERE id = ?").run(a.me.id)
  assert.equal((await b.get('/api/users/by-username/wf_a')).json.user.online, false)
  // seen within two minutes counts as online
  srv.db.prepare('UPDATE users SET last_seen_at = ? WHERE id = ?').run(new Date(Date.now() - 60_000).toISOString(), a.me.id)
  assert.equal((await b.get('/api/users/by-username/wf_a')).json.user.online, true)
})

test('WebSocket: ping, no cookie and bad cookie get 4401, other origins refused', async () => {
  const a = await srv.user('ws_misc')
  const s = await a.socket()
  await s.opened
  s.ws.send('ping')
  assert.equal(await s.next((f) => f === 'pong'), 'pong')
  s.close()

  const anon = openSocket(srv.url, null)
  assert.equal(await anon.closed, 4401)
  const fake = openSocket(srv.url, 'sh_session=' + 'a'.repeat(43))
  assert.equal(await fake.closed, 4401)
  const evil = openSocket(srv.url, a.cookie, { Origin: 'https://evil.example' })
  await assert.rejects(evil.opened)
  const same = openSocket(srv.url, a.cookie, { Origin: srv.url })
  await same.opened
  same.close()
  const wrongPath = new Client(srv.url)
  assert.equal((await wrongPath.get('/ws')).status, 404)
})

test('WebSocket: logout closes the socket of that session', async () => {
  const a = await srv.user('ws_logout')
  const s = await a.socket()
  await s.opened
  await a.post('/api/auth/logout')
  assert.equal(await s.closed, 4401)
  void PASSWORD
})
