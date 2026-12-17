import { TicketView } from '@/components/ticket-view';

export const dynamic = 'force-dynamic';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <TicketView ticketId={id} />;
}
