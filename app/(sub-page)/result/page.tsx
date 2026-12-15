import UserInfoCard from '@/app/ui/user/user-info-card/user-info-card';
import { Suspense } from 'react';
import UserInfoCardSkeleton from '@/app/ui/user/user-info-card/user-info-card.skeleton';
import ResultCategorySkeleton from '@/app/ui/result/result-category/result-category.skeleton';
import ContentContainer from '@/app/ui/view/atom/content-container/content-container';
import { ResultCategoryKey } from '@/app/utils/key/result-category.key';
import type { Metadata } from 'next';
import ResultCategoryDetailContainer from '@/app/(sub-page)/result/components/result-category-detail-container';
import dynamic from 'next/dynamic';
import { dehydrate, HydrationBoundary, QueryClient } from '@tanstack/react-query';
import { fetchCredits, fetchResultCategoryDetailInfo } from '@/app/business/services/user/user.query';
import { QUERY_KEY } from '@/app/utils/query/react-query-key';

const ResultCategory = dynamic(() => import('@/app/ui/result/result-category/result-category'), {
  ssr: false,
  loading: () => <ResultCategorySkeleton />,
});

export const metadata: Metadata = {
  title: '졸업 요건 검사 결과',
  description: '졸업사정 결과와, 카테고리별 미이수 / 이수 과목정보 및 잔여학점을 확인해요',
  openGraph: {
    siteName: '졸업을 부탁해',
    url: 'https://mju-graduate.com/result',
    images: [
      {
        url: 'https://github.com/user-attachments/assets/2093a57f-af35-4280-8acb-d403341fc8ff',
        width: 1200,
        height: 630,
        alt: 'result-page iamge',
      },
    ],
  },
};

interface ResultPageProp {
  searchParams: { category: ResultCategoryKey };
}

async function ResultPage({ searchParams }: ResultPageProp) {
  const { category } = searchParams;
  const queryClient = new QueryClient();

  await Promise.all([
    queryClient.fetchQuery({ queryKey: [QUERY_KEY.CREDIT], queryFn: () => fetchCredits() }),
    ...(category
      ? [
          queryClient.prefetchQuery({
            queryKey: [`${QUERY_KEY.CATEGORY}/${category}`],
            queryFn: () => fetchResultCategoryDetailInfo(category),
          }),
        ]
      : []),
  ]);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <div className="flex justify-center items-end">
        <ContentContainer className="max-md:max-w-[500px] md:w-[700px] p-4 py-6 md:p-8">
          <Suspense fallback={<UserInfoCardSkeleton />}>
            <UserInfoCard category={category} />
          </Suspense>
        </ContentContainer>
        <ResultCategory />
        <ResultCategoryDetailContainer category={category} />
      </div>
    </HydrationBoundary>
  );
}

export default ResultPage;
