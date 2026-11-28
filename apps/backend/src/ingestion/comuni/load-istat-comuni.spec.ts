import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ISTAT_COMUNI_USER_AGENT } from './istat-comuni.constants';
import { loadIstatComuniBytes } from './load-istat-comuni';

const fixture = readFileSync(
  path.join(__dirname, '../../../test/fixtures/elenco-comuni-mini.xlsx'),
);

describe('loadIstatComuniBytes', () => {
  it('reads a local file and does not call the network', async () => {
    const fetchImpl = jest.fn();
    const bytes = await loadIstatComuniBytes({
      filePath: path.join(__dirname, '../../../test/fixtures/elenco-comuni-mini.xlsx'),
      fetchImpl,
    });

    expect(bytes.equals(fixture)).toBe(true);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('retries a transient HTTP error and sends a clear user agent', async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValueOnce(response(503, Buffer.from('no')))
      .mockResolvedValueOnce(response(200, fixture));
    const sleep = jest.fn().mockResolvedValue(undefined);

    const bytes = await loadIstatComuniBytes({
      url: 'https://example.test/comuni.xlsx',
      fetchImpl,
      sleep,
      maxAttempts: 3,
    });

    expect(bytes.equals(fixture)).toBe(true);
    expect(sleep).toHaveBeenCalledTimes(1);
    const init = fetchImpl.mock.calls[0]?.[1] as RequestInit;
    expect((init.headers as Record<string, string>)['User-Agent']).toBe(ISTAT_COMUNI_USER_AGENT);
  });

  it('does not retry a missing file', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(response(404, Buffer.from('missing')));
    await expect(
      loadIstatComuniBytes({
        url: 'https://example.test/missing.xlsx',
        fetchImpl,
        sleep: jest.fn().mockResolvedValue(undefined),
        maxAttempts: 3,
      }),
    ).rejects.toThrow(/HTTP 404/);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('stops when the body is not a workbook', async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValue(response(200, Buffer.from('<html>blocked</html>')));
    await expect(
      loadIstatComuniBytes({
        url: 'https://example.test/comuni.xlsx',
        fetchImpl,
        sleep: jest.fn(),
        maxAttempts: 3,
      }),
    ).rejects.toThrow(/non è un XLSX/);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});

function response(status: number, body: Buffer): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => null },
    arrayBuffer: () =>
      Promise.resolve(body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength)),
  } as unknown as Response;
}
