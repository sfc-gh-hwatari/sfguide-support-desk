import { AppShell } from '@/components/app-shell';
import { QueryProvider } from '@/components/query-provider';
import { ThemeProvider } from '@/components/theme-provider';
import { APP_TITLE, DEFAULT_THEME } from '@/lib/constants';
import '@fontsource-variable/noto-sans-jp';
import '@fontsource/zen-maru-gothic/500.css';
import '@fontsource/zen-maru-gothic/700.css';
import type { Metadata } from 'next';
import type React from 'react';
import './globals.css';

// Sets the dark class before first paint so dark mode never flashes light.
const THEME_SCRIPT = `try{var t=localStorage.getItem("theme")||${JSON.stringify(DEFAULT_THEME)};if(t==="dark"||(t==="system"&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("dark")}catch(e){}`;

export const metadata: Metadata = {
  title: APP_TITLE,
  description: 'お客様相談室の問い合わせを AI で仕分け、ナレッジを根拠にした回答案と、お客様の声の要約を見る例（架空データ）',
  icons: { icon: '/icon.svg' },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ja" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-screen antialiased">
        <ThemeProvider>
          <QueryProvider>
            <AppShell>{children}</AppShell>
          </QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
