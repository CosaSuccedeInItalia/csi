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

  it('nega senza opt-in, token, o con token errato', () => {
    process.env = { ...original, CSI_SENATO_PREVIEW_TOKEN: 'a'.repeat(32) };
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
