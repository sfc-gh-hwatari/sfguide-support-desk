// サンプル版の入口。中身は app/gaps/page.tsx と同じ（静的に書き出すため force-dynamic を外す）
import { GapsView } from '@/components/gaps-view';

export default function Page() {
  return <GapsView />;
}
