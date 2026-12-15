import { fetchCredits, fetchResultCategoryDetailInfo } from '@/app/business/services/user/user.query';
import { QUERY_KEY } from '@/app/utils/query/react-query-key';
import { useSuspenseQuery } from '@tanstack/react-query';
import type { GraduationBusy } from '@/app/business/services/graduation/graduation.type';

export type {
  LectureInfoResponse,
  ResultCategoryDetailLecturesResponse,
  MandatoryOptionResponse,
  ResultCategoryDetailResponse,
  CreditResponse,
} from '@/app/business/services/graduation/graduation.type';

export function isGraduationBusy(data: unknown): data is GraduationBusy {
  return typeof data === 'object' && data !== null && 'errorCode' in data && data.errorCode === 'GRADUATION_QUERY_BUSY';
}

// 자동 재시도는 서버에서만 한 번 수행한다. 거절 후에는 탭 전환이나 재연결로 요청을 늘리지 않는다.
function canRefetch(query: { state: { data: unknown } }) {
  return !isGraduationBusy(query.state.data);
}

function useGraduationQuery<T>(key: string, queryFn: () => Promise<T>) {
  const query = useSuspenseQuery({
    queryKey: [key],
    queryFn,
    staleTime: 60_000,
    retry: false,
    refetchOnMount: canRefetch,
    refetchOnWindowFocus: canRefetch,
    refetchOnReconnect: canRefetch,
  });

  // 수동 재조회 중 발생한 다른 오류를 이전 과부하 안내로 가리지 않는다.
  if (isGraduationBusy(query.data) && query.error && !query.isFetching) throw query.error;
  return query;
}

export const useFetchCredits = () => useGraduationQuery(QUERY_KEY.CREDIT, () => fetchCredits());

export const useFetchResultCategoryDetailInfo = (category: string) =>
  useGraduationQuery(`${QUERY_KEY.CATEGORY}/${category}`, () => fetchResultCategoryDetailInfo(category));
