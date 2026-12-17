import { InboxView } from '@/components/inbox-view';

// Data comes from /api/inbox in the browser (the build never connects to Snowflake).
export const dynamic = 'force-dynamic';

export default function Page() {
  return <InboxView />;
}
