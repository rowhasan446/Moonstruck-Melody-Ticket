import '../admin.css';
import { isAdmin } from '@/lib/auth';
import Login from '@/components/admin/Login';
import CheckIn from '@/components/admin/CheckIn';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Door check-in: Moonstruck Melody', robots: { index: false, follow: false } };
export default async function Page({ searchParams }) {
  const { code } = await searchParams;
  return (await isAdmin()) ? <CheckIn initial={typeof code === 'string' ? code : ''} /> : <Login />;
}
