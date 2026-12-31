import React, { useRef, useState } from 'react';
import { ClipboardCopy, Download, Upload } from 'lucide-react';
import { exportBook, importBook } from '../services/storage';
import { Sheet } from '../design/components';

/** Garder son historique, ou le faire passer de Safari à l'app posée sur l'écran d'accueil, qui a son propre stockage. */
export const Backup: React.FC<{ onClose: () => void; onImported: () => void }> = ({ onClose, onImported }) => {
  const [text, setText] = useState(''), [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const copy = async () => {
    try { await navigator.clipboard.writeText(exportBook()); setNote({ ok: true, text: 'Historique copié. Ouvrez Zayyin AI de l’autre côté et collez-le ici.' }); }
    catch { setNote({ ok: false, text: 'La copie a été refusée. Enregistrez plutôt le fichier.' }); }
  };
  const download = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([exportBook()], { type: 'application/json' }));
    a.download = `zayyin-${new Date().toISOString().slice(0, 10)}.json`;
    a.click(); URL.revokeObjectURL(a.href);
  };
  const restore = (s: string) => {
    const n = importBook(s);
    if (n === null) { setNote({ ok: false, text: 'Ce n’est pas une sauvegarde complète. Copiez-la à nouveau en entier.' }); return; }
    setText(''); onImported();
    setNote({ ok: true, text: n ? `${n} prise${n > 1 ? 's' : ''} ajoutée${n > 1 ? 's' : ''}.` : 'Tout était déjà là.' });
  };
  return (
    <Sheet onClose={onClose} title="Mon historique"
      subtitle="Il reste sur cet appareil. Safari et l'icône de l'écran d'accueil gardent chacun le leur : copiez-le de l'un, collez-le dans l'autre. Les enregistrements de votre voix n'y sont pas.">
      <div className="space-y-6">
        <section className="space-y-3">
          <h3 className="font-semibold">Emporter</h3>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-primary" onClick={copy}><ClipboardCopy className="w-4 h-4" />Copier</button>
            <button className="btn btn-secondary" onClick={download}><Download className="w-4 h-4" />Enregistrer un fichier</button>
          </div>
        </section>
        <section className="space-y-3 pt-2">
          <h3 className="font-semibold">Retrouver</h3>
          <textarea aria-label="Coller l'historique copié" placeholder="Collez ici l'historique copié" value={text} onChange={e => { setText(e.target.value); setNote(null); }}
            className="w-full h-20 p-3 rounded-2xl bg-[var(--zy-off)] text-base text-ink placeholder:text-muted" />
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-primary" disabled={!text.trim()} onClick={() => restore(text)}>Ajouter</button>
            <button className="btn btn-secondary" onClick={() => file.current?.click()}><Upload className="w-4 h-4" />Choisir un fichier</button>
            <input ref={file} type="file" accept="application/json,.json" className="hidden" aria-label="Choisir une sauvegarde"
              onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) restore(await f.text()); }} />
          </div>
        </section>
        <p role="status" className={`text-sm ${note ? '' : 'sr-only'} ${note?.ok ? 'text-good' : 'text-bad'}`}>{note?.text}</p>
      </div>
    </Sheet>
  );
};
