// サンプル版の入口。中身は app/watch/page.tsx と同じ（静的に書き出すため force-dynamic を外す）
import { WatchView } from '@/components/watch-view';

export default function Page() {
  return <WatchView />;
}
