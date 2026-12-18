import { CALENDAR_FETCH_TIMEOUT_MS, fetchWithTimeout } from '../net';

describe('fetchWithTimeout', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.useRealTimers();
  });

  it('預設限時 10 秒', () => {
    expect(CALENDAR_FETCH_TIMEOUT_MS).toBe(10_000);
  });

  it('把 signal 傳給 fetch，成功後回傳 response', async () => {
    const response = { ok: true } as Response;
    const fetchMock = jest.fn().mockResolvedValue(response);
    global.fetch = fetchMock as unknown as typeof fetch;

    const result = await fetchWithTimeout('https://example.test/calendar.json', {
      cache: 'no-store',
    });

    expect(result).toBe(response);
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(init.cache).toBe('no-store');
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(init.signal?.aborted).toBe(false);
  });

  it('超過時限會 abort 並丟出中文的逾時錯誤', async () => {
    jest.useFakeTimers();
    let capturedSignal: AbortSignal | undefined;
    global.fetch = jest.fn(
      (_url: string, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          capturedSignal = init?.signal ?? undefined;
          init?.signal?.addEventListener('abort', () => {
            reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
          });
        }),
    ) as unknown as typeof fetch;

    const pending = fetchWithTimeout('https://example.test/slow.json', {}, 1000);
    const assertion = expect(pending).rejects.toThrow('連線超過 1 秒未回應');
    jest.advanceTimersByTime(1000);

    await assertion;
    expect(capturedSignal?.aborted).toBe(true);
  });

  it('不是逾時的錯誤會原樣拋出', async () => {
    global.fetch = jest
      .fn()
      .mockRejectedValue(new Error('Network request failed')) as unknown as typeof fetch;

    await expect(fetchWithTimeout('https://example.test/offline.json')).rejects.toThrow(
      'Network request failed',
    );
  });
});
