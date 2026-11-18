import { describe, expect, it } from 'vitest';

import { parseEnv } from './env';

const valid = {
  VITE_SUPABASE_URL: 'http://127.0.0.1:54321',
  VITE_SUPABASE_ANON_KEY: 'a'.repeat(40),
  VITE_APP_ENV: 'local',
} as const;

describe('parseEnv', () => {
  it('accepts a complete local configuration', () => {
    expect(parseEnv(valid)).toEqual(valid);
  });

  it('defaults the app environment to local', () => {
    const { VITE_APP_ENV: _ignored, ...withoutEnv } = valid;
    expect(parseEnv(withoutEnv).VITE_APP_ENV).toBe('local');
  });

  it('rejects a missing or relative Supabase URL', () => {
    expect(() => parseEnv({ ...valid, VITE_SUPABASE_URL: '' })).toThrow(/VITE_SUPABASE_URL/);
    expect(() => parseEnv({ ...valid, VITE_SUPABASE_URL: '/api' })).toThrow(/VITE_SUPABASE_URL/);
  });

  it('rejects a placeholder anon key', () => {
    expect(() => parseEnv({ ...valid, VITE_SUPABASE_ANON_KEY: 'change-me' })).toThrow(
      /VITE_SUPABASE_ANON_KEY/,
    );
  });

  it('rejects an unknown environment name', () => {
    expect(() => parseEnv({ ...valid, VITE_APP_ENV: 'qa' })).toThrow(/VITE_APP_ENV/);
  });
});
