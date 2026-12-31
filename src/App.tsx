import React, { useState } from 'react';
import { Backup } from './components/Backup';
import { Cover } from './components/Cover';
import { VocalCoach } from './components/VocalCoach';
import { loadTakes } from './services/storage';

const App: React.FC = () => {
  const [takes, setTakes] = useState(loadTakes), [backup, setBackup] = useState(false);
  return (
    <div className="zy">
      <VocalCoach takes={takes} setTakes={setTakes} onBackup={() => setBackup(true)} />
      <Cover />
      {backup && <Backup onClose={() => setBackup(false)} onImported={() => setTakes(loadTakes())} />}
    </div>
  );
};
export default App;
