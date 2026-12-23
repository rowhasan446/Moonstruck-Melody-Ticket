import './admin.css';
import { isAdmin } from '@/lib/auth';
import Login from '@/components/admin/Login';
import Dashboard from '@/components/admin/Dashboard';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Registrations: Moonstruck Melody', robots: { index: false, follow: false } };
export default async function Admin() { return (await isAdmin()) ? <Dashboard /> : <Login />; }
