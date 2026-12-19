import type { Metadata } from 'next';
import { PreferencesView } from '@/features/settings/settings-views';

export const metadata: Metadata = { title: 'Preferensi Aplikasi' };

export default function SettingsPreferencesPage() {
  return <PreferencesView />;
}
