import type { Metadata } from 'next';
import { PermissionsMatrixView } from '@/features/settings/settings-views';

export const metadata: Metadata = { title: 'Matriks Hak Akses' };

export default function SettingsPermissionsPage() {
  return <PermissionsMatrixView />;
}
