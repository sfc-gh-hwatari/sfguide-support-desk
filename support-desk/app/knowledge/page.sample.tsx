// サンプル版の入口。中身は app/knowledge/page.tsx と同じ（静的に書き出すため force-dynamic を外す）
import { KnowledgeView } from '@/components/knowledge-view';

export default function Page() {
  return <KnowledgeView />;
}
