import { validateEnv } from './env.validation';

const valid = {
  NODE_ENV: 'test',
  PORT: '3001',
  DATABASE_URL: 'postgresql://csi@localhost:5432/csi',
  CORS_ORIGIN: 'http://localhost:3000',
  LOG_LEVEL: 'error',
};

describe('validateEnv', () => {
  it('applies defaults for port, environment, cors and log level', () => {
    const env = validateEnv({ DATABASE_URL: valid.DATABASE_URL });

    expect(env).toEqual({
      nodeEnv: 'development',
      port: 3001,
      databaseUrl: valid.DATABASE_URL,
      corsOrigin: 'http://localhost:3000',
      logLevel: 'log',
      istatComuniFile: undefined,
    });
  });

  it('splits a comma-separated CORS list', () => {
    const env = validateEnv({
      ...valid,
      CORS_ORIGIN: 'http://localhost:3000, https://cosasuccedeinitalia.it',
    });

    expect(env.corsOrigin).toEqual(['http://localhost:3000', 'https://cosasuccedeinitalia.it']);
  });

  it('rejects a missing or non-postgres database url', () => {
    expect(() => validateEnv({})).toThrow(/DATABASE_URL/);
    expect(() => validateEnv({ ...valid, DATABASE_URL: 'mysql://localhost/csi' })).toThrow(
      /DATABASE_URL/,
    );
  });

  it('rejects a wildcard or missing CORS origin in production', () => {
    expect(() => validateEnv({ ...valid, NODE_ENV: 'production', CORS_ORIGIN: '*' })).toThrow(
      /CORS_ORIGIN/,
    );
    expect(() => validateEnv({ ...valid, NODE_ENV: 'production', CORS_ORIGIN: '' })).toThrow(
      /CORS_ORIGIN/,
    );
  });

  it('allows a wildcard CORS origin outside production', () => {
    expect(validateEnv({ ...valid, NODE_ENV: 'development', CORS_ORIGIN: '*' }).corsOrigin).toBe(
      '*',
    );
  });

  it('rejects an invalid port', () => {
    expect(() => validateEnv({ ...valid, PORT: '0' })).toThrow(/PORT/);
    expect(() => validateEnv({ ...valid, PORT: 'abc' })).toThrow(/PORT/);
  });
});
