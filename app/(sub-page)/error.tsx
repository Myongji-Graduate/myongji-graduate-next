'use client';
import { useEffect } from 'react';
import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import { isGraduationBusy } from '@/app/store/querys/result';

export default function Error({ error, reset }: { error: Error; reset: () => void }) {
  const queryClient = useQueryClient();

  useEffect(() => {
    console.error(error);
  }, [error]);

  if (error.message === 'Unauthorized') {
    return (
      <div>
        <h2>Unauthorized</h2>
        <Link href="/sign-in">to Login</Link>
      </div>
    );
  }

  return (
    <div>
      <h2>Something went wrong!!!!!</h2>
      <button
        onClick={() => {
          // 실패한 요청만 다시 시작한 뒤 오류 화면을 닫는다. 다른 영역의 대기 상태는 건드리지 않는다.
          void queryClient.refetchQueries(
            { predicate: ({ state }) => state.error === error && isGraduationBusy(state.data) },
            { cancelRefetch: false },
          );
          reset();
        }}
      >
        Try again
      </button>
    </div>
  );
}
