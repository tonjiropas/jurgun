import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Jurgun: เกมปาร์ตี้แต่งคำตอบหลอกเพื่อน',
  description: 'แต่งคำตอบหลอก ตบตาเพื่อน แล้วหาคำตอบจริงให้เจอ',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  themeColor: '#de5c8e',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th">
      <body>{children}</body>
    </html>
  );
}
