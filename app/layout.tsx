import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: '小小的大志',
  description: '小橘专属的温柔陪伴聊天网页。',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
