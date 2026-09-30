import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  applyRefreshedToken,
  isOauthTokenExpiring,
  parseClaudeOauthBlob,
  readRefreshToken,
  refreshClaudeOauthCredentials
} from './oauth-refresh'

const { netFetchMock } = vi.hoisted(() => ({
  netFetchMock: vi.fn()
}))

vi.mock('electron', () => ({
  net: { fetch: netFetchMock },
  session: { defaultSession: {} }
}))

vi.mock('../network/proxy-settings', () => ({
  ensureElectronProxyFromEnvironment: vi.fn().mockResolvedValue({ source: 'none' })
}))

const NOW = 1_700_000_000_000

function credentials(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    claudeAiOauth: {
      accessToken: 'old-access',
      refreshToken: 'old-refresh',
      expiresAt: NOW + 60 * 60 * 1000,
      scopes: ['user:inference', 'user:profile'],
      ...overrides
    }
  })
}

describe('parseClaudeOauthBlob', () => {
  it('returns the oauth block', () => {
    expect(parseClaudeOauthBlob(credentials())?.accessToken).toBe('old-access')
  })

  it('returns null for non-JSON or missing block', () => {
    expect(parseClaudeOauthBlob('not json')).toBeNull()
    expect(parseClaudeOauthBlob('{}')).toBeNull()
    expect(parseClaudeOauthBlob('{"claudeAiOauth":[]}')).toBeNull()
  })
})

describe('readRefreshToken', () => {
  it('reads a present token', () => {
    expect(readRefreshToken(credentials())).toBe('old-refresh')
  })

  it('returns null for blank or missing tokens', () => {
    expect(readRefreshToken(credentials({ refreshToken: '   ' }))).toBeNull()
    expect(readRefreshToken(credentials({ refreshToken: undefined }))).toBeNull()
  })
})

describe('isOauthTokenExpiring', () => {
  it('is false when well within validity', () => {
    expect(isOauthTokenExpiring(credentials(), NOW)).toBe(false)
  })

  it('is true within the 5-minute buffer', () => {
    expect(isOauthTokenExpiring(credentials({ expiresAt: NOW + 60 * 1000 }), NOW)).toBe(true)
  })

  it('is true when already expired', () => {
    expect(isOauthTokenExpiring(credentials({ expiresAt: NOW - 1000 }), NOW)).toBe(true)
  })

  it('treats missing/non-numeric expiry as expiring', () => {
    expect(isOauthTokenExpiring(credentials({ expiresAt: undefined }), NOW)).toBe(true)
    expect(isOauthTokenExpiring(credentials({ expiresAt: 'soon' }), NOW)).toBe(true)
  })

  it('is false for credentials without an oauth block', () => {
    expect(isOauthTokenExpiring('{}', NOW)).toBe(false)
  })
})

describe('applyRefreshedToken', () => {
  it('rotates access + refresh token and recomputes expiry', () => {
    const updated = applyRefreshedToken(
      credentials(),
      { access_token: 'new-access', expires_in: 3600, refresh_token: 'new-refresh' },
      NOW
    )
    const oauth = parseClaudeOauthBlob(updated!)!
    expect(oauth.accessToken).toBe('new-access')
    expect(oauth.refreshToken).toBe('new-refresh')
    expect(oauth.expiresAt).toBe(NOW + 3600 * 1000)
  })

  it('keeps the existing refresh token when the server does not rotate it', () => {
    const updated = applyRefreshedToken(
      credentials(),
      { access_token: 'new-access', expires_in: 3600 },
      NOW
    )
    expect(parseClaudeOauthBlob(updated!)!.refreshToken).toBe('old-refresh')
  })

  it('preserves unrelated top-level fields', () => {
    const raw = JSON.stringify({
      claudeAiOauth: { accessToken: 'a', refreshToken: 'r' },
      somethingElse: { keep: true }
    })
    const updated = applyRefreshedToken(raw, { access_token: 'b' }, NOW)
    expect(JSON.parse(updated!).somethingElse).toEqual({ keep: true })
  })

  it('splits scope string into scopes array', () => {
    const updated = applyRefreshedToken(
      credentials(),
      { access_token: 'b', scope: 'user:inference user:profile' },
      NOW
    )
    expect(parseClaudeOauthBlob(updated!)!.scopes).toEqual(['user:inference', 'user:profile'])
  })

  it('returns null when the response lacks an access token', () => {
    expect(applyRefreshedToken(credentials(), {}, NOW)).toBeNull()
    expect(applyRefreshedToken('not json', { access_token: 'b' }, NOW)).toBeNull()
  })
})

describe('refreshClaudeOauthCredentials', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  it('returns null without a refresh token (no network call)', async () => {
    const result = await refreshClaudeOauthCredentials(
      credentials({ refreshToken: undefined }),
      NOW
    )
    expect(result).toBeNull()
    expect(netFetchMock).not.toHaveBeenCalled()
  })

  it('posts a form-urlencoded refresh grant and persists the rotation', async () => {
    netFetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        access_token: 'fresh-access',
        expires_in: 3600,
        refresh_token: 'fresh-refresh'
      })
    })

    const result = await refreshClaudeOauthCredentials(credentials(), NOW)

    expect(netFetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = netFetchMock.mock.calls[0]
    expect(url).toBe('https://platform.claude.com/v1/oauth/token')
    expect(init.method).toBe('POST')
    expect(init.headers['Content-Type']).toBe('application/x-www-form-urlencoded')
    const body = new URLSearchParams(init.body)
    expect(body.get('grant_type')).toBe('refresh_token')
    expect(body.get('refresh_token')).toBe('old-refresh')
    expect(body.get('client_id')).toBe('9d1c250a-e61b-44d9-88ed-5944d1962f5e')

    const oauth = parseClaudeOauthBlob(result!)!
    expect(oauth.accessToken).toBe('fresh-access')
    expect(oauth.refreshToken).toBe('fresh-refresh')
  })

  it('returns null on a non-ok response and logs the status for diagnosability', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    netFetchMock.mockResolvedValue({ ok: false, status: 429, json: async () => ({}) })
    expect(
      await refreshClaudeOauthCredentials(credentials({ refreshToken: 'logged-refresh' }), NOW)
    ).toBeNull()
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('429'))
    warn.mockRestore()
  })

  it('shares one request between concurrent refreshes of the same token', async () => {
    netFetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ access_token: 'fresh-access', refresh_token: 'fresh-refresh' })
    })
    const creds = credentials({ refreshToken: 'shared-refresh' })
    const [a, b] = await Promise.all([
      refreshClaudeOauthCredentials(creds, NOW),
      refreshClaudeOauthCredentials(creds, NOW)
    ])
    expect(netFetchMock).toHaveBeenCalledTimes(1)
    expect(a).toBe(b)
  })

  it('hands a stale-blob caller the settled rotation instead of re-sending the consumed token', async () => {
    netFetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ access_token: 'fresh-access', refresh_token: 'rotated-refresh' })
    })
    const stale = credentials({ refreshToken: 'consumed-refresh' })
    const first = await refreshClaudeOauthCredentials(stale, NOW)
    const second = await refreshClaudeOauthCredentials(stale, NOW + 1_000)
    expect(netFetchMock).toHaveBeenCalledTimes(1)
    expect(second).toBe(first)
    expect(parseClaudeOauthBlob(second!)?.refreshToken).toBe('rotated-refresh')
  })

  it('backs off after a throttled response instead of retrying immediately', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    netFetchMock.mockResolvedValue({ ok: false, status: 429, json: async () => ({}) })
    const creds = credentials({ refreshToken: 'throttled-refresh' })
    await refreshClaudeOauthCredentials(creds, NOW)
    await refreshClaudeOauthCredentials(creds, NOW + 1_000)
    expect(netFetchMock).toHaveBeenCalledTimes(1)
    await refreshClaudeOauthCredentials(creds, NOW + 61_000)
    expect(netFetchMock).toHaveBeenCalledTimes(2)
  })

  it('returns null when the request throws (never rejects)', async () => {
    netFetchMock.mockRejectedValue(new Error('network down'))
    await expect(
      refreshClaudeOauthCredentials(credentials({ refreshToken: 'throwing-refresh' }), NOW)
    ).resolves.toBeNull()
  })
})
