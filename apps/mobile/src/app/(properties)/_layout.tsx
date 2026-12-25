import { SectionTabs } from '@/features/navigation/SectionTabs';

/** The tab the section opens on, and where Back from another tab returns. */
export const unstable_settings = { anchor: '(home)' };

export default function PropertiesTabs() {
  return <SectionTabs section="properties" />;
}
