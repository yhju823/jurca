import { describe, expect, it } from 'vitest'
import { routeClaudeEnvToSystemDefault } from './environment'

describe('routeClaudeEnvToSystemDefault', () => {
  it('drops the routed config dir and pointer, restoring the user config dir', () => {
    const env = routeClaudeEnvToSystemDefault({
      ORCA_CLAUDE_PROFILE_POINTER: '/data/pointer.json',
      CLAUDE_CONFIG_DIR: '/data/accounts/yh/home',
      ORCA_CLAUDE_INJECTED_CONFIG_DIR: '/data/accounts/yh/home',
      ORCA_CLAUDE_USER_CONFIG_DIR: '/users/me/.claude-work'
    })

    expect(env).toEqual({
      CLAUDE_CONFIG_DIR: '/users/me/.claude-work',
      ORCA_CLAUDE_USER_CONFIG_DIR: '/users/me/.claude-work'
    })
  })

  it('keeps a non-injected CLAUDE_CONFIG_DIR', () => {
    const env = routeClaudeEnvToSystemDefault({
      CLAUDE_CONFIG_DIR: '/users/me/.claude-work',
      ORCA_CLAUDE_INJECTED_CONFIG_DIR: '/data/accounts/yh/home'
    })

    expect(env).toEqual({ CLAUDE_CONFIG_DIR: '/users/me/.claude-work' })
  })
})
