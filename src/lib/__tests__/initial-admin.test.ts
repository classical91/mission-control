// @vitest-environment node
import { randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'

const dataDir = mkdtempSync(join(tmpdir(), 'mc-admin-test-'))
const setupToken = randomBytes(32).toString('hex')
const gatewaySecret = randomBytes(32).toString('hex')

let setup: typeof import('@/app/api/setup/route')
let database: typeof import('@/lib/db')
let auth: typeof import('@/lib/auth')

beforeAll(async () => {
  vi.stubEnv('MISSION_CONTROL_DATA_DIR', dataDir)
  vi.stubEnv('MISSION_CONTROL_DB_PATH', join(dataDir, 'test.db'))
  vi.stubEnv('MISSION_CONTROL_TEST_MODE', '1')
  vi.stubEnv('AUTH_PASS', undefined)
  vi.stubEnv('AUTH_PASS_B64', undefined)
  vi.stubEnv('MC_SETUP_TOKEN', undefined)
  vi.stubEnv('API_KEY', randomBytes(32).toString('hex'))
  vi.stubEnv('AUTH_SECRET', randomBytes(32).toString('hex'))
  setup = await import('@/app/api/setup/route')
  database = await import('@/lib/db')
  auth = await import('@/lib/auth')
})

afterAll(() => {
  database?.closeDatabase()
  vi.unstubAllEnvs()
  rmSync(dataDir, { recursive: true, force: true })
})

function setupRequest(username: string, token?: string) {
  return new Request('https://mission.test/api/setup', {
    method: 'POST',
    headers: token ? { 'x-mc-setup-token': token } : {},
    body: JSON.stringify({ username, password: 'local-test-passphrase' }),
  })
}

it('requires a setup token and permits only one initial administrator', async () => {
  expect((await setup.POST(setupRequest('first'))).status).toBe(503)
  vi.stubEnv('MC_SETUP_TOKEN', setupToken)
  expect((await setup.POST(setupRequest('first'))).status).toBe(403)
  expect((await setup.POST(setupRequest('first', 'incorrect'))).status).toBe(403)
  expect(database.needsFirstTimeSetup()).toBe(true)

  const responses = await Promise.all([
    setup.POST(setupRequest('first', setupToken)),
    setup.POST(setupRequest('second', setupToken)),
  ])
  expect(responses.map(response => response.status).sort()).toEqual([200, 409])
  expect(responses.find(response => response.ok)?.headers.get('set-cookie')).toBeTruthy()
  expect(database.getDatabase().prepare('SELECT role FROM users').all()).toEqual([{ role: 'admin' }])
  expect(database.needsFirstTimeSetup()).toBe(false)
  expect((await setup.POST(setupRequest('third', setupToken))).status).toBe(403)
})

it('requires both a valid trusted IP configuration and gateway proof for proxy identities', () => {
  const { username } = auth.createUser('proxied-admin', 'local-test-passphrase', 'Proxy admin', 'admin')
  vi.stubEnv('MC_PROXY_AUTH_HEADER', 'X-Gateway-User')
  vi.stubEnv('MC_PROXY_AUTH_SECRET', gatewaySecret)
  const request = (headers: Record<string, string>) => new Request('https://mission.test/api/test', {
    headers: { 'x-gateway-user': username, ...headers },
  })
  const trustedHeaders = { 'x-real-ip': '192.0.2.10', 'x-mc-proxy-auth-secret': gatewaySecret }

  vi.stubEnv('MC_PROXY_AUTH_TRUSTED_IPS', '')
  expect(auth.getUserFromRequest(request(trustedHeaders))).toBeNull()
  vi.stubEnv('MC_PROXY_AUTH_TRUSTED_IPS', '192.0.2.10, invalid')
  expect(auth.getUserFromRequest(request(trustedHeaders))).toBeNull()
  vi.stubEnv('MC_PROXY_AUTH_TRUSTED_IPS', '192.0.2.10')
  expect(auth.getUserFromRequest(request({ 'x-real-ip': '192.0.2.10' }))).toBeNull()
  expect(auth.getUserFromRequest(request({ ...trustedHeaders, 'x-real-ip': '192.0.2.20' }))).toBeNull()
  expect(auth.getUserFromRequest(request({
    'x-forwarded-for': '192.0.2.10',
    'x-mc-proxy-auth-secret': gatewaySecret,
  }))).toBeNull()
  expect(auth.getUserFromRequest(request(trustedHeaders))?.username).toBe(username)
})
