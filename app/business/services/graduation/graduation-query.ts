import { instance } from '@/app/utils/api/instance';
import { HttpError } from '@/app/utils/http/http-error';
import { HttpStatusCode } from '@/app/utils/http/http-status-code';
import type { GraduationBusy } from './graduation.type';

const DEFAULT_DELAY_MS = 1_000;
const MAX_AUTO_DELAY_MS = 2_000;
const JITTER_MS = 250;

function retryDelay(value: string | null) {
  if (!value) return DEFAULT_DELAY_MS;
  const delay = /^\d+$/.test(value) ? Number(value) * 1_000 : Date.parse(value) - Date.now();
  return Number.isSafeInteger(delay) && delay > 0 ? delay : DEFAULT_DELAY_MS;
}

// Server Actions에서는 예상된 과부하를 직렬화 가능한 값으로 전달한다.
export async function getGraduationResult<T>(url: string): Promise<T | GraduationBusy> {
  for (let attempt = 0; ; attempt++) {
    try {
      const { data } = await instance.get<T>(url, {
        cache: 'no-store',
        // 같은 렌더에서 첫 503 응답을 다시 사용하지 않도록 재시도 시 메모이제이션을 건너뛴다.
        ...(attempt > 0 && { signal: new AbortController().signal }),
      });
      return data;
    } catch (error) {
      if (
        !(error instanceof HttpError) ||
        error.statusCode !== HttpStatusCode.ServiceUnavailable ||
        error.response?.data?.errorCode !== 'GRADUATION_QUERY_BUSY'
      ) {
        throw error;
      }

      const retryAfterMs = retryDelay(error.response.headers?.get('Retry-After') ?? null);
      if (attempt > 0 || retryAfterMs > MAX_AUTO_DELAY_MS) {
        return { errorCode: 'GRADUATION_QUERY_BUSY', retryAfterMs };
      }
      await new Promise((resolve) => setTimeout(resolve, retryAfterMs + Math.floor(Math.random() * JITTER_MS)));
    }
  }
}
