import '@fontsource/cinzel/latin-400.css';
import '@fontsource/cinzel/latin-500.css';
import '@fontsource/tiro-bangla/latin-400.css';
import '@fontsource/tiro-bangla/latin-400-italic.css';
import '@fontsource/hind-siliguri/latin-400.css';
import '@fontsource/hind-siliguri/latin-500.css';
import '@fontsource/hind-siliguri/latin-600.css';
import './globals.css';
import { EVENT } from '@/lib/config';

const description = `An evening of classical music with ${EVENT.artist}. ${EVENT.dateLong}, ${EVENT.time}, ${EVENT.venue}, ${EVENT.venueLine}.`;
export const metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'),
  title: `${EVENT.title} by ${EVENT.artist}: tickets`,
  description,
  openGraph: { title: `${EVENT.title} by ${EVENT.artist}`, description, images: ['/art/poster.jpg'], type: 'website' },
};
export const viewport = { themeColor: '#1b0621' };

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js')" }} />
        {children}
      </body>
    </html>
  );
}
