import type { Metadata } from 'next';
import '@fontsource/tomorrow/400.css';
import '@fontsource/tomorrow/600.css';
import '@fontsource/tomorrow/700.css';
import '@fontsource/silkscreen/400.css';
import '@fontsource/silkscreen/700.css';
import '@fontsource/manrope/400.css';
import '@fontsource/manrope/500.css';
import '@fontsource/manrope/600.css';
import '@fontsource/manrope/700.css';
import '@fontsource/mr-dafoe/400.css';
import './globals.css';
import { AppProvider } from '@/components/shared/AppProvider';

export const metadata: Metadata = {
  title: 'QuestLog — Productividad Académica y Proyectos RPG',
  description:
    'Aplicación local-first de productividad académica, gestión de proyectos, Pomodoro y gamificación RPG.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es" data-theme="arcane" className="dark">
      <body className="antialiased">
        <AppProvider>{children}</AppProvider>
      </body>
    </html>
  );
}
