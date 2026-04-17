import type { Metadata } from 'next';
import { Inspector } from 'react-dev-inspector';
import Link from 'next/link';
import './globals.css';

export const metadata: Metadata = {
  title: 'RunningHub 工作流性能测试',
  description: '测试和对比 RunningHub ComfyUI 工作流的执行性能',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const isDev = process.env.COZE_PROJECT_ENV === 'DEV';

  return (
    <html lang="zh-CN">
      <body className={`antialiased min-h-screen bg-background text-foreground`}>
        {isDev && <Inspector />}
        <nav className="border-b border-border bg-card">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex items-center justify-between h-14">
              <div className="flex items-center gap-6">
                <h1 className="text-base font-semibold">RunningHub 性能测试</h1>
                <div className="flex gap-1">
                  <Link
                    href="/"
                    className="px-3 py-1.5 text-sm rounded-md hover:bg-accent transition-colors"
                  >
                    首页
                  </Link>
                  <Link
                    href="/settings"
                    className="px-3 py-1.5 text-sm rounded-md hover:bg-accent transition-colors"
                  >
                    设置
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </nav>
        <main>{children}</main>
      </body>
    </html>
  );
}
