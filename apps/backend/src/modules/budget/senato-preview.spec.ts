import { ExecutionContext } from '@nestjs/common';
import { SenatoPreviewGuard } from './senato-budget.module';
import { validateDocument } from '../../import-senato-preview';

describe('anteprima Senato', () => {
  const original = process.env;
  afterEach(() => {
    process.env = original;
  });
  const context = (token?: string) =>
    ({
      switchToHttp: () => ({ getRequest: () => ({ get: () => token }) }),
    }) as unknown as ExecutionContext;

  it('nega production anche con opt-in e token valido', () => {
    process.env = {
      ...original,
      NODE_ENV: 'production',
      CSI_SENATO_PREVIEW: '1',
      CSI_SENATO_PREVIEW_TOKEN: 'a'.repeat(32),
    };
    expect(() => new SenatoPreviewGuard().canActivate(context('a'.repeat(32)))).toThrow();
  });

  it('nega senza opt-in, token, o con token errato e consente development autorizzato', () => {
    process.env = {
      ...original,
      NODE_ENV: 'development',
      CSI_SENATO_PREVIEW: '0',
      CSI_SENATO_PREVIEW_TOKEN: 'a'.repeat(32),
    };
    const guard = new SenatoPreviewGuard();
    expect(() => guard.canActivate(context('a'.repeat(32)))).toThrow();
    process.env.CSI_SENATO_PREVIEW = '1';
    expect(() => guard.canActivate(context())).toThrow();
    expect(() => guard.canActivate(context('b'.repeat(32)))).toThrow();
    expect(guard.canActivate(context('a'.repeat(32)))).toBe(true);
    process.env.CSI_SENATO_PREVIEW_TOKEN = 'short';
    expect(() => guard.canActivate(context('short'))).toThrow();
  });

  it('rifiuta un documento non approvato prima delle scritture', () => {
    expect(() => validateDocument(Buffer.from('{}'))).toThrow('SHA256 non autorizzato');
  });
});
