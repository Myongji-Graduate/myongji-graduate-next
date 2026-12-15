'use client';

import type { UserInfoResponse } from '@/app/business/services/user/user.type';
import type { ResultCategoryKey } from '@/app/utils/key/result-category.key';
import { isGraduationBusy, useFetchCredits, useFetchResultCategoryDetailInfo } from '@/app/store/querys/result';
import GraduationBusyNotice from '@/app/ui/result/graduation-busy-notice';
import UserInfoContentViewer from './user-info-content-viewer';

interface UserInfoContentProp {
  data: UserInfoResponse;
  category?: ResultCategoryKey;
}

function SelectedCategoryRetry({ category }: { category: ResultCategoryKey }) {
  const credits = useFetchCredits();
  const detail = useFetchResultCategoryDetailInfo(category);
  if (!isGraduationBusy(credits.data)) return null;
  const detailBusy = isGraduationBusy(detail.data) ? detail.data : null;

  async function retry() {
    const result = await credits.refetch({ cancelRefetch: false });
    if (detailBusy && result.isSuccess && !isGraduationBusy(result.data)) {
      await detail.refetch({ cancelRefetch: false });
    }
  }

  return (
    <GraduationBusyNotice
      key={`${credits.dataUpdatedAt}-${detail.dataUpdatedAt}`}
      subject={detailBusy ? '졸업 결과' : '이수학점'}
      retryAfterMs={
        detailBusy ? Math.max(credits.data.retryAfterMs, detailBusy.retryAfterMs) : credits.data.retryAfterMs
      }
      isFetching={credits.isFetching || detail.isFetching}
      onRetry={retry}
    />
  );
}

export default function UserInfoContent({ data, category }: UserInfoContentProp) {
  const credits = useFetchCredits();
  if (!isGraduationBusy(credits.data)) return <UserInfoContentViewer data={data} categories={credits.data} />;
  if (category) return <SelectedCategoryRetry category={category} />;

  return (
    <GraduationBusyNotice
      key={credits.dataUpdatedAt}
      subject="이수학점"
      retryAfterMs={credits.data.retryAfterMs}
      isFetching={credits.isFetching}
      onRetry={() => credits.refetch({ cancelRefetch: false })}
    />
  );
}
