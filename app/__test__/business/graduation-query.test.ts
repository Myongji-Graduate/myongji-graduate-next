import { fetchCredits, fetchResultCategoryDetailInfo } from '@/app/business/services/user/user.query';

jest.mock('next/headers', () => ({ cookies: () => ({ get: () => undefined }) }));

function response(status: number, data: unknown, retryAfter?: string) {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  if (retryAfter !== undefined) headers.set('Retry-After', retryAfter);
  return new Response(JSON.stringify(data), { status, headers });
}

const busy = (value?: string) => response(503, { errorCode: 'GRADUATION_QUERY_BUSY' }, value);

beforeEach(() => {
  // undici가 응답 본문을 처리하는 마이크로태스크는 실제로 실행한다.
  jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask'] });
  jest.spyOn(Math, 'random').mockReturnValue(0.5);
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it('이수학점은 Retry-After와 분산 지연 뒤 새 GET을 한 번만 보내고 정상 데이터를 반환한다', async () => {
  const credits = [{ category: 'COMMON_CULTURE', takenCredit: 3 }];
  const request = jest
    .spyOn(global, 'fetch')
    .mockResolvedValueOnce(busy('1'))
    .mockResolvedValueOnce(response(200, credits));

  const result = fetchCredits();
  await jest.advanceTimersByTimeAsync(1_124);
  expect(request).toHaveBeenCalledTimes(1);
  await jest.advanceTimersByTimeAsync(1);
  await expect(result).resolves.toEqual(credits);
  expect(request).toHaveBeenCalledTimes(2);
  expect(request).toHaveBeenLastCalledWith(
    expect.stringMatching(/graduations\/credits$/),
    expect.objectContaining({ method: 'GET', cache: 'no-store', signal: expect.any(AbortSignal) }),
  );
});

it.each([undefined, 'invalid', '0'])(
  '상세 거절이 계속되면 기본 대기 후 마지막 응답의 대기 시간을 전달한다 (%s)',
  async (header) => {
    const request = jest.spyOn(global, 'fetch').mockResolvedValueOnce(busy(header)).mockResolvedValueOnce(busy('4'));
    const result = fetchResultCategoryDetailInfo('COMMON_CULTURE');
    await jest.advanceTimersByTimeAsync(999);
    expect(request).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(10_000);
    await expect(result).resolves.toEqual({ errorCode: 'GRADUATION_QUERY_BUSY', retryAfterMs: 4_000 });
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[0][0]).toEqual(request.mock.calls[1][0]);
    expect(request.mock.calls[0][0]).toEqual(expect.stringContaining('/detail?graduationCategory=COMMON_CULTURE'));
  },
);

it('서버가 긴 대기를 요청하면 자동 재시도하지 않는다', async () => {
  jest.setSystemTime(new Date('2026-12-16T00:00:00Z'));
  const request = jest.spyOn(global, 'fetch').mockResolvedValueOnce(busy('Wed, 16 Dec 2026 00:00:15 GMT'));
  await expect(fetchCredits()).resolves.toEqual({ errorCode: 'GRADUATION_QUERY_BUSY', retryAfterMs: 15_000 });
  expect(request).toHaveBeenCalledTimes(1);
});

it.each([
  [401, 'INVALIDATED_AUTH_TOKEN'],
  [500, 'GRADUATION_QUERY_BUSY'],
  [503, 'OTHER_ERROR'],
] as const)('다른 HTTP 오류는 재시도 없이 기존 예외로 전달한다 (%i, %s)', async (status, errorCode) => {
  const request = jest.spyOn(global, 'fetch').mockResolvedValueOnce(response(status, { errorCode }));
  await expect(fetchCredits()).rejects.toMatchObject({ statusCode: status, response: { data: { errorCode } } });
  expect(request).toHaveBeenCalledTimes(1);
});

it('재시도 중 인증이 만료되면 과부하 안내로 바꾸지 않는다', async () => {
  const request = jest
    .spyOn(global, 'fetch')
    .mockResolvedValueOnce(busy('1'))
    .mockResolvedValueOnce(response(401, { errorCode: 'INVALIDATED_AUTH_TOKEN' }));
  const result = expect(fetchCredits()).rejects.toMatchObject({ name: 'UnauthorizedError', statusCode: 401 });
  await jest.advanceTimersByTimeAsync(2_000);
  await result;
  expect(request).toHaveBeenCalledTimes(2);
});
