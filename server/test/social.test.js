import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startTestServer, sleep } from '../test-helpers.js'

let srv
before(async () => {
  srv = await startTestServer()
})
after(() => srv.close())

test('user search: excludes self and blocked, matches name or display name, paging', async () => {
  const me = await srv.user('searcher')
  const aziz = await srv.user('aziz', { displayName: 'Aziz Karimov' })
  await srv.user('zebo', { displayName: 'Özgür Zebo' })
  const blocked = await srv.user('azizblocked')
  await srv.user('azim_b')
  const admin = await srv.admin('searchadmin')
  await admin.patch(`/api/admin/users/${blocked.me.id}`, { status: 'blocked' })

  const r = await me.get('/api/users?q=aziz')
  assert.equal(r.status, 200)
  assert.deepEqual(r.json.users.map((u) => u.username), ['aziz'])
  assert.equal(r.json.total, 1)
  assert.equal(r.json.users[0].displayName, 'Aziz Karimov')

  const byDisplay = await me.get('/api/users?q=' + encodeURIComponent('KARIMOV'))
  assert.equal(byDisplay.json.users[0].username, 'aziz')
  // unicode case-insensitive display names
  const uni = await me.get('/api/users?q=' + encodeURIComponent('özgür'))
  assert.equal(uni.json.users[0].username, 'zebo')
  const uni2 = await me.get('/api/users?q=' + encodeURIComponent('ÖZG'))
  assert.equal(uni2.json.users[0].username, 'zebo')

  const self = await me.get('/api/users?q=searcher')
  assert.equal(self.json.total, 0)
  const all = await me.get('/api/users')
  assert.ok(!all.json.users.some((u) => u.username === 'searcher' || u.username === 'azizblocked'))
  const paged = await me.get('/api/users?limit=2&offset=1')
  assert.equal(paged.json.users.length, 2)
  assert.equal(paged.json.total, all.json.total)
  assert.equal((await me.get('/api/users?limit=abc')).json.error.code, 'validation')
  assert.equal((await me.get('/api/users?limit=500')).status, 200)
  assert.equal((await srv.client().get('/api/users')).status, 401)
  // LIKE wildcards are plain characters
  assert.equal((await me.get('/api/users?q=%25')).json.total, 0)
  void aziz
})

test('public profile by username', async () => {
  const a = await srv.user('prof_a', { displayName: 'Prof A' })
  const b = await srv.user('prof_b')
  await b.post(`/api/users/${a.me.id}/follow`)
  const r = await a.get('/api/users/by-username/PROF_B')
  assert.equal(r.status, 200)
  assert.equal(r.json.user.username, 'prof_b')
  assert.equal(r.json.user.followsYou, true)
  assert.equal(r.json.user.isFollowing, false)
  assert.ok('online' in r.json.user && 'followers' in r.json.user && 'following' in r.json.user)
  assert.ok(!('role' in r.json.user) && !/password|status/.test(r.text))
  assert.equal(r.json.user.following, 1)
  const back = await a.get('/api/users/by-username/prof_b')
  assert.equal(back.json.user.following, 1)
  const fromB = await b.get('/api/users/by-username/prof_a')
  assert.equal(fromB.json.user.isFollowing, true)
  assert.equal(fromB.json.user.followers, 1)
  assert.equal((await a.get('/api/users/by-username/nobody_such')).status, 404)
  assert.equal((await srv.client().get('/api/users/by-username/prof_a')).status, 401)
})

test('follow: self, idempotency, counts, lists, order', async () => {
  const me = await srv.user('f_me')
  const x = await srv.user('f_x')
  const y = await srv.user('f_y')

  const self = await me.post(`/api/users/${me.me.id}/follow`)
  assert.equal(self.status, 400)
  assert.equal(self.json.error.code, 'self_action')
  assert.equal((await me.post('/api/users/999999/follow')).status, 404)
  assert.equal((await srv.client().post(`/api/users/${x.me.id}/follow`)).status, 401)

  assert.equal((await me.post(`/api/users/${x.me.id}/follow`)).status, 204)
  assert.equal((await me.post(`/api/users/${x.me.id}/follow`)).status, 204) // idempotent
  await sleep(5)
  assert.equal((await me.post(`/api/users/${y.me.id}/follow`)).status, 204)
  await x.post(`/api/users/${me.me.id}/follow`)

  const counters = await me.get('/api/me/counters')
  assert.deepEqual(counters.json, { unreadMessages: 0, followers: 1, following: 2 })
  const following = await me.get('/api/me/following')
  assert.equal(following.json.total, 2)
  assert.deepEqual(following.json.users.map((u) => u.username), ['f_y', 'f_x']) // newest first
  assert.equal(following.json.users[0].isFollowing, true)
  const followers = await me.get('/api/me/followers')
  assert.deepEqual(followers.json.users.map((u) => u.username), ['f_x'])
  assert.equal(followers.json.users[0].followsYou, true)
  assert.equal(followers.json.users[0].isFollowing, true)

  const theirs = await y.get(`/api/users/${me.me.id}/following`)
  assert.equal(theirs.json.total, 2)
  const theirFollowers = await y.get(`/api/users/${x.me.id}/followers`)
  assert.deepEqual(theirFollowers.json.users.map((u) => u.username), ['f_me'])
  assert.equal(theirFollowers.json.users[0].isFollowing, false)
  assert.equal((await y.get('/api/users/999999/followers')).status, 404)
  const paged = await me.get('/api/me/following?limit=1&offset=1')
  assert.deepEqual(paged.json.users.map((u) => u.username), ['f_x'])
  assert.equal(paged.json.total, 2)

  assert.equal((await me.del(`/api/users/${x.me.id}/follow`)).status, 204)
  assert.equal((await me.del(`/api/users/${x.me.id}/follow`)).status, 204) // idempotent
  assert.equal((await me.get('/api/me/following')).json.total, 1)
  assert.equal((await me.del(`/api/users/${me.me.id}/follow`)).json.error.code, 'self_action')
})

test('removing a follower', async () => {
  const me = await srv.user('rm_me')
  const fan = await srv.user('rm_fan')
  await fan.post(`/api/users/${me.me.id}/follow`)
  assert.equal((await me.get('/api/me/followers')).json.total, 1)
  assert.equal((await me.del(`/api/me/followers/${fan.me.id}`)).status, 204)
  assert.equal((await me.get('/api/me/followers')).json.total, 0)
  assert.equal((await fan.get('/api/me/following')).json.total, 0)
  assert.equal((await me.del(`/api/me/followers/${fan.me.id}`)).status, 204) // idempotent
})

test('blocked users disappear from profiles, lists and counts', async () => {
  const me = await srv.user('bl_me')
  const other = await srv.user('bl_other')
  await me.post(`/api/users/${other.me.id}/follow`)
  await other.post(`/api/users/${me.me.id}/follow`)
  const admin = await srv.admin('bl_admin')
  await admin.patch(`/api/admin/users/${other.me.id}`, { status: 'blocked' })
  assert.equal((await me.get('/api/users/by-username/bl_other')).status, 404)
  assert.equal((await me.get('/api/me/following')).json.total, 0)
  assert.equal((await me.get('/api/me/followers')).json.total, 0)
  assert.equal((await me.post(`/api/users/${other.me.id}/follow`)).status, 404)
  assert.equal((await me.get(`/api/users/${other.me.id}/followers`)).status, 404)
  assert.equal((await me.get('/api/me/counters')).json.followers, 0)
})
