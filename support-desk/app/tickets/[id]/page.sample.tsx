// サンプル版の入口。中身は app/tickets/[id]/page.tsx と同じ。記録した問い合わせごとに HTML を書き出す
import { TicketView } from '@/components/ticket-view';
import snapshot from '@/lib/sample/snapshot.json';

export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(snapshot.tickets).map((id) => ({ id }));
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <TicketView ticketId={id} />;
}
