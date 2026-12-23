import { SectionTabs } from '../components/SectionTabs';
import { PrayerTimesView } from '../pages/PrayerTimesPage';
import { PrayerYearView } from '../pages/PrayerYearPage';
import { PrayerSettingsView } from '../pages/PrayerSettingsPage';
import { QiblaPage } from '../pages/QiblaPage';

export type PrayerTab = 'times' | 'year' | 'qibla' | 'settings';
const PRAYER_TABS: { id: PrayerTab; label: string }[] = [
  { id: 'times', label: 'مواقيت الصلاة' },
  { id: 'year', label: 'أوقات السنة' },
  { id: 'qibla', label: 'القبلة' },
  { id: 'settings', label: 'الإعدادات' },
];

interface PrayerSectionProps {
  active: boolean;
  tab: PrayerTab;
  onTabChange: (tab: PrayerTab) => void;
}

/** The «الأذان» page: daily times, the year table and settings as tabs. */
export function PrayerSection({ active, tab, onTabChange }: PrayerSectionProps) {
  return (
    <section className="section prayer-section" id="adhan" hidden={!active} aria-label="الأذان">
      <h1 className="sr-only">الأذان</h1>
      <SectionTabs
        id="adhan"
        label="أقسام الأذان"
        tabs={PRAYER_TABS}
        active={tab}
        onChange={onTabChange}
      />
      {active && tab === 'times' && <PrayerTimesView />}
      {active && tab === 'year' && <PrayerYearView />}
      {active && tab === 'qibla' && <QiblaPage />}
      {active && tab === 'settings' && <PrayerSettingsView />}
    </section>
  );
}
