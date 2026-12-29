import React, { useEffect, useState } from 'react';
import { Backup } from './components/Backup';
import { VocalCoach } from './components/VocalCoach';
import { loadTakes } from './services/storage';

const THEME = 'tajweed_theme'; // partagé avec Tajwīd Mastery

const App: React.FC = () => {
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem(THEME);
    return saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  });
  const [takes, setTakes] = useState(loadTakes), [backup, setBackup] = useState(false);
  useEffect(() => { document.documentElement.classList.toggle('dark', dark);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0b0c10' : '#ffffff');
  }, [dark]);
  const toggle = () => { setDark(!dark); localStorage.setItem(THEME, dark ? 'light' : 'dark'); };

  return (
    <div className="min-h-full bg-paper text-ink">
      <VocalCoach takes={takes} setTakes={setTakes} onBackup={() => setBackup(true)} dark={dark} onTheme={toggle} />
      {backup && <Backup onClose={() => setBackup(false)} onImported={() => setTakes(loadTakes())} />}
    </div>
  );
};
export default App;
