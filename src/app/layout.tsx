import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono, Space_Grotesk } from 'next/font/google';
import { ClerkProvider } from '@clerk/nextjs';
import { AnalyticsBootstrap } from '@/components/common/AnalyticsBootstrap';
import { strings } from '@/lib/strings';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  variable: '--font-space-grotesk',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: `${strings.app.name} - Kushtia to Meherpur 3D Motorcycle Game`,
    template: `%s | ${strings.app.name}`,
  },
  description: strings.app.description,
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#090d12',
};

const hasClerk = Boolean(
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim(),
);

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const body = (
    <html
      lang="en"
      className={`${inter.variable} ${spaceGrotesk.variable} ${jetbrainsMono.variable}`}
    >
      <body className="font-[family-name:var(--font-inter)] antialiased selection:bg-emerald-500/30 selection:text-emerald-100">
        <AnalyticsBootstrap />
        {children}
      </body>
    </html>
  );

  if (hasClerk) {
    return <ClerkProvider>{body}</ClerkProvider>;
  }
  return body;
}
