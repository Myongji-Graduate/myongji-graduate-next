'use client';

import { useEffect, useState } from 'react';
import Button from '@/app/ui/view/atom/button/button';

interface GraduationBusyNoticeProps {
  subject: string;
  retryAfterMs: number;
  isFetching: boolean;
  onRetry: () => void;
}

export default function GraduationBusyNotice({
  subject,
  retryAfterMs,
  isFetching,
  onRetry,
}: GraduationBusyNoticeProps) {
  const [waiting, setWaiting] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => setWaiting(false), Math.min(retryAfterMs, 2_147_483_647));
    return () => window.clearTimeout(timer);
  }, [retryAfterMs]);

  return (
    <div className="flex flex-col items-center gap-5 py-8 text-center">
      <div role="status">
        <p className="font-bold text-base md:text-xl">{subject} 조회가 잠시 지연되고 있어요.</p>
        <p className="mt-2 text-sm text-gray-7">요청이 많아요. 잠시 후 다시 조회해 주세요.</p>
      </div>
      <Button
        type="button"
        size="xs"
        disabled={waiting}
        loading={isFetching}
        label={isFetching ? '조회 중' : '다시 조회하기'}
        onClick={onRetry}
      />
    </div>
  );
}
