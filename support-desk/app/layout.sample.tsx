// サンプル版の layout。app/layout.tsx に、/api/* をブラウザ内で答える SampleInstall を足したもの
import { AppShell } from '@/components/app-shell';
import { QueryProvider } from '@/components/query-provider';
import { SampleInstall } from '@/components/sample-install';
import { ThemeProvider } from '@/components/theme-provider';
import { APP_TITLE, DEFAULT_THEME } from '@/lib/constants';
import { asset } from '@/lib/hosted';
import '@fontsource-variable/noto-sans-jp';
import '@fontsource/zen-maru-gothic/500.css';
import '@fontsource/zen-maru-gothic/700.css';
import type { Metadata } from 'next';
import type React from 'react';
import './globals.css';

const THEME_SCRIPT = `try{var t=localStorage.getItem("theme")||${JSON.stringify(DEFAULT_THEME)};if(t==="dark"||(t==="system"&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("dark")}catch(e){}`;

export const metadata: Metadata = {
  title: `${APP_TITLE}（サンプル版）`,
  description: 'お客様相談室の問い合わせを AI で仕分け、ナレッジを根拠にした回答案と、お客様の声の要約を見る例（架空データ・ブラウザだけで動くサンプル版）',
  icons: { icon: asset('/icon.svg') },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ja" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-screen antialiased">
        <SampleInstall />
        <ThemeProvider>
          <QueryProvider>
            <AppShell>{children}</AppShell>
          </QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
