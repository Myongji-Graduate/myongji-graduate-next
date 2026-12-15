import { Component, type PropsWithChildren } from 'react';
import SubPageError from '@/app/(sub-page)/error';
import { act, fireEvent, render, screen } from '@testing-library/react';
import {
  dehydrate,
  focusManager,
  onlineManager,
  HydrationBoundary,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import { fetchCredits, fetchResultCategoryDetailInfo } from '@/app/business/services/user/user.query';
import { QUERY_KEY } from '@/app/utils/query/react-query-key';
import ResultCategoryDetailInfo from '@/app/ui/result/result-category-detail/result-category-detail-info';
import ResultCategory from '@/app/ui/result/result-category/result-category';
import UserInfoContent from '@/app/ui/user/user-info-card/user-info-content/user-info-content';

jest.mock('../../../business/services/user/user.query', () => ({
  fetchCredits: jest.fn(),
  fetchResultCategoryDetailInfo: jest.fn(),
}));
jest.mock(
  '../../../ui/result/result-category-card/result-category-card',
  () =>
    function MockCategoryCard() {
      return <div>영역 카드</div>;
    },
);
jest.mock('../../../ui/view/molecule/pie-chart/pie-chart', () => () => null);

const student = {
  studentName: '합성테스트',
  studentNumber: '00210000',
  totalCredit: 12,
  takenCredit: 3,
  graduated: false,
  completeDivision: [],
};
const credits = [{ category: 'COMMON_CULTURE' as const, takenCredit: 3, totalCredit: 12, completed: false }];
const busy = { errorCode: 'GRADUATION_QUERY_BUSY' as const, retryAfterMs: 1_000 };
const retry = () => screen.getByRole('button', { name: '다시 조회하기' });
const advance = (ms: number) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });

let client: QueryClient;
beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  client = new QueryClient();
});

afterEach(() => {
  client.clear();
  jest.useRealTimers();
});

it('서버에서 이수학점이 거절돼도 추가 요청과 잘못된 졸업 판정 없이 안내 한 개만 보여준다', async () => {
  const server = new QueryClient();
  server.setQueryData([QUERY_KEY.CREDIT], busy);
  jest.mocked(fetchCredits).mockResolvedValueOnce(busy).mockResolvedValueOnce(credits);
  render(
    <QueryClientProvider client={client}>
      <HydrationBoundary state={dehydrate(server)}>
        <UserInfoContent data={student} />
        <ResultCategory />
      </HydrationBoundary>
    </QueryClientProvider>,
  );
  expect(screen.getByRole('status')).toHaveTextContent('이수학점 조회가 잠시 지연');
  expect(screen.queryByText(/졸업을 축하|학점 남았|영역 카드/)).not.toBeInTheDocument();
  fireEvent.click(retry());
  await advance(999);
  expect(retry()).toBeDisabled();
  expect(fetchCredits).not.toHaveBeenCalled();
  await advance(1);
  fireEvent.click(retry());
  await advance(10);
  expect(retry()).toBeDisabled();
  expect(fetchCredits).toHaveBeenCalledTimes(1);
  await advance(1_001);
  fireEvent.click(retry());
  await advance(10);
  expect(fetchCredits).toHaveBeenCalledTimes(2);
  expect(screen.getByText('9')).toBeInTheDocument();
  expect(screen.getByText('영역 카드')).toBeInTheDocument();
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
  server.clear();
});

it('이전 거절이 오래되어도 화면 재진입이나 탭 전환만으로 자동 재시도하지 않는다', async () => {
  client.setQueryData([QUERY_KEY.CREDIT], busy, { updatedAt: Date.now() - 70_000 });
  render(
    <QueryClientProvider client={client}>
      <UserInfoContent data={student} />
    </QueryClientProvider>,
  );
  try {
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await advance(1_100);
    expect(fetchCredits).not.toHaveBeenCalled();
    expect(retry()).toBeEnabled();
  } finally {
    focusManager.setFocused(undefined);
  }
});

it('상세만 거절되면 기존 학점을 유지하고 선택한 카테고리만 다시 조회한다', async () => {
  client.setQueryData([QUERY_KEY.CREDIT], credits);
  client.setQueryData([`${QUERY_KEY.CATEGORY}/COMMON_CULTURE`], busy);
  jest.mocked(fetchResultCategoryDetailInfo).mockResolvedValue({ totalCredit: 12, takenCredit: 3, detailCategory: [] });
  render(
    <QueryClientProvider client={client}>
      <UserInfoContent data={student} />
      <ResultCategoryDetailInfo category="COMMON_CULTURE" categories={credits} />
    </QueryClientProvider>,
  );
  expect(screen.getByText('9')).toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('공통교양 상세 조회가 잠시 지연');
  await advance(1_000);
  expect(fetchResultCategoryDetailInfo).not.toHaveBeenCalled();
  fireEvent.click(retry());
  await advance(10);
  expect(fetchResultCategoryDetailInfo).toHaveBeenCalledTimes(1);
  expect(fetchResultCategoryDetailInfo).toHaveBeenCalledWith('COMMON_CULTURE');
  expect(fetchCredits).not.toHaveBeenCalled();
  expect(screen.getByRole('heading', { name: '공통교양' })).toBeInTheDocument();
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
});

it.each([true, false])(
  '학점과 상세가 모두 거절되면 더 긴 대기 후 한 번의 클릭으로 필요한 조회만 복구한다 (학점 복구 %s)',
  async (recovered) => {
    const key = [`${QUERY_KEY.CATEGORY}/COMMON_CULTURE`];
    client.setQueryData([QUERY_KEY.CREDIT], busy);
    client.setQueryData(key, { ...busy, retryAfterMs: 2_000 });
    jest.mocked(fetchCredits).mockResolvedValueOnce(recovered ? credits : busy);
    const detail = { totalCredit: 12, takenCredit: 3, detailCategory: [] };
    jest.mocked(fetchResultCategoryDetailInfo).mockResolvedValueOnce(detail);
    render(
      <QueryClientProvider client={client}>
        <UserInfoContent data={student} category="COMMON_CULTURE" />
      </QueryClientProvider>,
    );
    await advance(1_999);
    expect(retry()).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('졸업 결과 조회가 잠시 지연');
    await advance(1);
    fireEvent.click(retry());
    await advance(10);
    expect(fetchCredits).toHaveBeenCalledTimes(1);
    expect(fetchResultCategoryDetailInfo).toHaveBeenCalledTimes(recovered ? 1 : 0);
    if (recovered) {
      expect(client.getQueryData(key)).toEqual(detail);
      expect(screen.getByText('9')).toBeInTheDocument();
    } else {
      expect(retry()).toBeDisabled();
    }
  },
);

it('상세가 이미 정상이라면 이수학점만 다시 요청한다', async () => {
  client.setQueryData([QUERY_KEY.CREDIT], busy);
  client.setQueryData([`${QUERY_KEY.CATEGORY}/COMMON_CULTURE`], {
    totalCredit: 12,
    takenCredit: 3,
    detailCategory: [],
  });
  jest.mocked(fetchCredits).mockResolvedValueOnce(credits);
  render(
    <QueryClientProvider client={client}>
      <UserInfoContent data={student} category="COMMON_CULTURE" />
    </QueryClientProvider>,
  );
  await advance(1_000);
  fireEvent.click(retry());
  await advance(10);
  expect(fetchCredits).toHaveBeenCalledTimes(1);
  expect(fetchResultCategoryDetailInfo).not.toHaveBeenCalled();
  expect(screen.getByText('9')).toBeInTheDocument();
});

it.each(['mount', 'focus', 'reconnect'])(
  '학점이 지연되는 동안 정상 상세가 오래돼도 %s에서 재조회하지 않는다',
  async (event) => {
    const detail = { totalCredit: 12, takenCredit: 3, detailCategory: [] };
    const options = { updatedAt: Date.now() - (event === 'mount' ? 61_000 : 0) };
    client.setQueryData([QUERY_KEY.CREDIT], busy, options);
    client.setQueryData([`${QUERY_KEY.CATEGORY}/COMMON_CULTURE`], detail, options);
    jest.mocked(fetchResultCategoryDetailInfo).mockResolvedValue(detail);
    render(
      <QueryClientProvider client={client}>
        <UserInfoContent data={student} category="COMMON_CULTURE" />
      </QueryClientProvider>,
    );
    try {
      await advance(61_000);
      act(() => {
        if (event === 'focus') {
          focusManager.setFocused(false);
          focusManager.setFocused(true);
        } else if (event === 'reconnect') {
          onlineManager.setOnline(false);
          onlineManager.setOnline(true);
        }
      });
      await advance(20);
      expect(screen.getByRole('status')).toHaveTextContent('이수학점 조회가 잠시 지연');
      expect(fetchCredits).not.toHaveBeenCalled();
      expect(fetchResultCategoryDetailInfo).not.toHaveBeenCalled();
    } finally {
      focusManager.setFocused(undefined);
      onlineManager.setOnline(true);
    }
  },
);

it('학점이 정상이면 만료된 상세는 탭 복귀 시 다시 조회한다', async () => {
  const detail = { totalCredit: 12, takenCredit: 3, detailCategory: [] };
  client.setQueryData([QUERY_KEY.CREDIT], credits);
  client.setQueryData([`${QUERY_KEY.CATEGORY}/COMMON_CULTURE`], detail);
  jest.mocked(fetchResultCategoryDetailInfo).mockResolvedValue(detail);
  render(
    <QueryClientProvider client={client}>
      <ResultCategoryDetailInfo category="COMMON_CULTURE" categories={credits} />
    </QueryClientProvider>,
  );
  try {
    await advance(61_000);
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await advance(20);
    expect(fetchResultCategoryDetailInfo).toHaveBeenCalledTimes(1);
  } finally {
    focusManager.setFocused(undefined);
  }
});

class TestBoundary extends Component<PropsWithChildren, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    return this.state.error ? (
      <SubPageError error={this.state.error} reset={() => this.setState({ error: null })} />
    ) : (
      this.props.children
    );
  }
}

it.each(['credits', 'detail'])(
  '과부하 후 %s 수동 조회가 실패해도 오류 화면에서 한 번 더 요청할 수 있다',
  async (target) => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
    const detail = { totalCredit: 12, takenCredit: 3, detailCategory: [] };
    const failure = new Error('Internal Server Error');
    const isCredits = target === 'credits';
    const active = isCredits ? fetchCredits : fetchResultCategoryDetailInfo;
    const other = isCredits ? fetchResultCategoryDetailInfo : fetchCredits;
    if (isCredits) {
      client.setQueryData([QUERY_KEY.CREDIT], busy);
      jest.mocked(fetchCredits).mockRejectedValueOnce(failure).mockResolvedValueOnce(credits);
    } else {
      client.setQueryData([`${QUERY_KEY.CATEGORY}/COMMON_CULTURE`], busy);
      jest.mocked(fetchResultCategoryDetailInfo).mockRejectedValueOnce(failure).mockResolvedValueOnce(detail);
    }
    try {
      render(
        <QueryClientProvider client={client}>
          <TestBoundary>
            {isCredits ? (
              <UserInfoContent data={student} />
            ) : (
              <ResultCategoryDetailInfo category="COMMON_CULTURE" categories={credits} />
            )}
          </TestBoundary>
        </QueryClientProvider>,
      );
      await advance(1_010);
      fireEvent.click(retry());
      await advance(20);
      expect(active).toHaveBeenCalledTimes(1);
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
      await advance(50);
      expect(active).toHaveBeenCalledTimes(2);
      expect(other).not.toHaveBeenCalled();
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
      expect(isCredits ? screen.getByText('9') : screen.getByRole('heading', { name: '공통교양' })).toBeInTheDocument();
    } finally {
      consoleError.mockRestore();
    }
  },
);
