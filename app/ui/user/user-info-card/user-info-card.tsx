import { isInitUser } from '@/app/business/services/user/user.validation';
import { fetchUser } from '@/app/business/services/user/user.query';
import type { ResultCategoryKey } from '@/app/utils/key/result-category.key';
import InitUserAnnounce from './init-user-announce';
import UserInfoContent from './user-info-content/user-info-content';

export default async function UserInfoCard({ category }: { category?: ResultCategoryKey }) {
  const data = await fetchUser();
  return isInitUser(data) ? <InitUserAnnounce /> : <UserInfoContent data={data} category={category} />;
}
