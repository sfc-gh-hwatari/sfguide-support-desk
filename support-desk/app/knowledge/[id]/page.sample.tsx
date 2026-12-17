// サンプル版の入口。中身は app/knowledge/[id]/page.tsx と同じ。記事ごとに HTML を書き出す
import { ArticleView } from '@/components/knowledge-view';
import snapshot from '@/lib/sample/snapshot.json';

export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(snapshot.articleDetails).map((id) => ({ id }));
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ArticleView articleId={id} />;
}
