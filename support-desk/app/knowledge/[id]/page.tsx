import { ArticleView } from '@/components/knowledge-view';

export const dynamic = 'force-dynamic';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ArticleView articleId={id} />;
}
