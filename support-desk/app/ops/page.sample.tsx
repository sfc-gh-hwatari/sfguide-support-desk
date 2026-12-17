// サンプル版の入口。中身は app/ops/page.tsx と同じ（静的に書き出すため force-dynamic を外す）
import { OpsView } from '@/components/ops-view';

export default function Page() {
  return <OpsView />;
}
