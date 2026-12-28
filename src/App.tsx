import React, { useEffect, useState } from 'react';
import { Archive, Moon, Sun } from 'lucide-react';
import { Backup } from './components/Backup';
import { VocalCoach } from './components/VocalCoach';
import { Logo } from './components/ui';
import { loadTakes } from './services/storage';

const THEME = 'tajweed_theme'; // partagé avec Tajwīd Mastery

const App: React.FC = () => {
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem(THEME);
    return saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  });
  const [takes, setTakes] = useState(loadTakes), [backup, setBackup] = useState(false);
  useEffect(() => { document.documentElement.classList.toggle('dark', dark); }, [dark]);
  const toggle = () => { setDark(!dark); localStorage.setItem(THEME, dark ? 'light' : 'dark'); };

  return (
    <div className="min-h-full bg-paper text-ink">
      <header className="sticky top-0 z-40 pt-[env(safe-area-inset-top)] bg-paper/90 backdrop-blur-xl border-b border-line">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <h1 className="flex items-center gap-2.5 font-display text-xl"><Logo className="w-7 h-7 text-gilt" />Zayyin AI</h1>
          <div className="flex items-center gap-1">
            <button className="btn btn-ghost btn-icon" aria-label="Sauvegarder ou retrouver mon historique" onClick={() => setBackup(true)}><Archive className="w-4 h-4" /></button>
            <button className="btn btn-ghost btn-icon" aria-label={dark ? 'Passer en mode clair' : 'Passer en mode sombre'} onClick={toggle}>{dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}</button>
          </div>
        </div>
      </header>
      <main className="max-w-5xl mx-auto px-4 sm:px-6">
        <VocalCoach takes={takes} setTakes={setTakes} onBackup={() => setBackup(true)} />
      </main>
      {backup && <Backup onClose={() => setBackup(false)} onImported={() => setTakes(loadTakes())} />}
    </div>
  );
};
export default App;
