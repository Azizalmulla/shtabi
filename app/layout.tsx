import './globals.css';
import type { Metadata, Viewport } from 'next';
import { Space_Grotesk } from 'next/font/google';

// Space Grotesk via Google Fonts (regular, medium, semi-bold)
const spaceGrotesk = Space_Grotesk({
    weight: ['400','500','600'],
    subsets: ['latin'],
    display: 'swap',
});

export const metadata: Metadata = {
    title: 'shtabi',
    description: 'Your Kuwait‑savvy AI guide for where to go and what to do.',
};

export const viewport: Viewport = {
    themeColor: '#0A0A0A',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
    return (
        <html lang="en">
            <body className={spaceGrotesk.className}>{children}</body>
        </html>
    );
}


