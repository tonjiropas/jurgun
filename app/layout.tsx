import type { Metadata, Viewport } from 'next';
// Sarabun: easiest Thai font to read, including for older players. Bundled, so it works offline.
import '@fontsource/sarabun/400.css';
import '@fontsource/sarabun/600.css';
import '@fontsource/sarabun/700.css';
import '@fontsource/sarabun/800.css';
import './globals.css';

export const metadata: Metadata = {
  title: 'Jurgun: เกมปาร์ตี้เล่นกับเพื่อน',
  description: 'รู้จักเพื่อน สายลับอยู่ไหน ใบ้ฝัน และคำต้องห้าม เลือกเกมแล้วชวนเพื่อนมาเล่น',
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
