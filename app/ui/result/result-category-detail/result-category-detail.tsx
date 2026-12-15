'use client';

import ResultCategoryDetailContentSkeleton from '@/app/ui/result/result-category-detail-content/result-category-detail-content.skeleton';
import ResultCategoryDetailDialog from './result-category-detail-dialog';
import { Suspense } from 'react';
import { ResultCategoryKey } from '@/app/utils/key/result-category.key';
import ResultCategoryDetailInfo from './result-category-detail-info';
import { isGraduationBusy, useFetchCredits } from '@/app/store/querys/result';

export default function ResultCategoryDetail({ category }: { category: ResultCategoryKey }) {
  const { data: categories } = useFetchCredits();
  if (!category || isGraduationBusy(categories)) return null;

  return (
    <ResultCategoryDetailDialog>
      <Suspense fallback={<ResultCategoryDetailContentSkeleton />}>
        <ResultCategoryDetailInfo category={category} categories={categories} />
      </Suspense>
    </ResultCategoryDetailDialog>
  );
}
