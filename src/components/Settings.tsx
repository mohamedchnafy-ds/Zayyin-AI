import React, { useState } from 'react';
import { Archive, Check, ChevronRight, Dumbbell, History as HistoryIcon, TrendingUp } from 'lucide-react';
import { RECITERS } from '../coach/reciters';
import { FAMILY_COLOR, RULES } from '../coach/rules';
import { furthest, info, loadPage, PAGE_COUNT, toPageEnd, verses } from '../coach/text';
import type { Take } from '../coach/useTake';
import type { Prefs } from '../services/prefs';
import { cleanZoom, MAX_ZOOM } from './MushafPage';
import { ImportButton } from './Recorder';
import { Logo, Modal } from './ui';
import type { View } from './VocalCoach';

const Toggle: React.FC<{ label: string; note?: string; on: boolean; set: (on: boolean) => void }> = ({ label, note, on, set }) => (
  <label className="flex items-center justify-between gap-4 px-[18px] py-3 min-h-[52px] cursor-pointer">
    <span className="leading-snug">{label}{note && <span className="block text-[13px] text-muted">{note}</span>}</span>
    <input type="checkbox" role="switch" className="switch" checked={on} onChange={e => set(e.target.checked)} />
  </label>
);

/** Un groupe de réglages. plain : des boutons posés sans fond commun. */
const Group: React.FC<{ title: string; plain?: boolean; children: React.ReactNode }> = ({ title, plain, children }) => (
  <section><h3 className="label mb-2 px-[18px]">{title}</h3><div className={plain ? 'px-[18px]' : 'surface overflow-hidden divide-y divide-line'}>{children}</div></section>
);

const PageJump: React.FC<{ page: number; goPage: (p: number) => Promise<boolean>; onDone: () => void }> = ({ page, goPage, onDone }) => {
  const [asked, setAsked] = useState(String(page)), n = Number(asked), ok = Number.isInteger(n) && n >= 1 && n <= PAGE_COUNT;
  const [failed, setFailed] = useState(false);
  return (
    <form className="flex flex-wrap items-end gap-2 px-[18px] py-4" onSubmit={async e => { e.preventDefault(); if (!ok) return; setFailed(false); if (await goPage(n)) onDone(); else setFailed(true); }}>
      <label className="grid gap-1 text-sm text-muted">Page (1 à {PAGE_COUNT})
        <input className={`${SELECT} w-28`} inputMode="numeric" value={asked} onFocus={e => e.target.select()} onChange={e => setAsked(e.target.value.trim())} />
      </label>
      <button className="btn btn-secondary " disabled={!ok}>Ouvrir</button>
      {failed && <p role="alert" className="basis-full text-sm text-bad">Cette page n'a pas pu se charger. Vérifiez votre connexion.</p>}
    </form>
  );
};

const SELECT = 'field';

/** L'engrenage : tout ce qui n'est pas la page du Coran. */
export const Settings: React.FC<{
  onClose: () => void; prefs: Prefs; setPrefs: (p: Partial<Prefs>) => void; page: number; goPage: (p: number) => Promise<boolean>; take: Take;
  rules: string[]; focus: string | null; setFocus: (r: string | null) => void; firstUse: boolean;
  go: (v: View) => void; onBackup: () => void; dark: boolean; onTheme: () => void;
}> = ({ onClose, prefs, setPrefs, page, goPage, take, rules, focus, setFocus, firstUse, go, onBackup, dark, onTheme }) => {
  const { surah, from, to } = prefs, all = verses(surah), whole = toPageEnd(surah, from);
  return (
    <Modal isOpen onClose={onClose} title="Réglages" maxWidth="max-w-lg">
      <div className="space-y-7">
        <ul className="surface overflow-hidden divide-y divide-line">
          {([['drills', 'Exercices', Dumbbell], ['history', 'Historique', HistoryIcon], ['progress', 'Progrès', TrendingUp]] as const).map(([id, label, Icon]) => (
            <li key={id}><button className="row" onClick={() => go(id)}>
              <Icon className="w-5 h-5" aria-hidden="true" /><span className="flex-1 font-medium">{label}</span><ChevronRight className="w-4 h-4 text-muted" aria-hidden="true" /></button></li>
          ))}
        </ul>

        <Group title="Passage à réciter">
          <div className="flex flex-wrap items-end gap-2 px-[18px] py-4">
            <span className="basis-full font-display text-[17px] mb-1">{info(surah).tr}</span>
            <label className="grid gap-1 text-sm text-muted">Du verset
              <select className={SELECT} value={from} onChange={async e => { const v = +e.target.value; const next = toPageEnd(surah, v); try { await loadPage(page); setPrefs(next); } catch { /* le passage ne change pas */ } }}>
                {all.map(v => <option key={v[0]}>{v[0]}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-sm text-muted">au verset
              <select className={SELECT} value={to} onChange={e => setPrefs({ to: +e.target.value })}>
                {all.slice(from - 1, Math.max(to, furthest(surah, from))).map(v => <option key={v[0]}>{v[0]}</option>)}
              </select>
            </label>
            {to !== whole.to && <button className="btn btn-secondary " onClick={() => setPrefs(whole)}>Jusqu'en bas de la page</button>}
          </div>
          <PageJump key={page} page={page} goPage={goPage} onDone={onClose} />
        </Group>

        <Group title="Cheikh à écouter">
          <div className="divide-y divide-line" role="radiogroup" aria-label="Cheikh à écouter">
            {RECITERS.map(r => (
              <label key={r.id} className="flex items-center justify-between gap-4 px-[18px] py-3 min-h-[52px] cursor-pointer">{r.name}
                <input type="radio" name="reciter" className="w-5 h-5 accent-[var(--accent)]" checked={prefs.reciter === r.id} onChange={() => setPrefs({ reciter: r.id })} />
              </label>
            ))}
          </div>
        </Group>

        <Group title="Pendant la récitation">
          <Toggle label="Montrer mes erreurs pendant que je récite" note={firstUse ? 'Premier usage : 40 Mo à télécharger, mieux vaut être en Wi-Fi.' : undefined}
            on={prefs.words && prefs.live} set={on => setPrefs(on ? { words: true, live: true } : { live: false })} />
        </Group>

        <Group title="Affichage">
          <div className="divide-y divide-line">
            <label className="block px-[18px] py-3.5">Taille du texte
              <span className="block text-[13px] text-muted">{prefs.zoom > 1 ? `${Math.round(prefs.zoom * 100)} %` : 'Page entière'}. Sur la page, écartez deux doigts pour agrandir.</span>
              <input type="range" className="w-full mt-2 accent-[var(--accent)]" min={1} max={MAX_ZOOM} step={0.1} value={prefs.zoom} onChange={e => setPrefs({ zoom: cleanZoom(+e.target.value) })} />
            </label>
            <Toggle label="Couleurs du tajwid" on={prefs.colors} set={colors => setPrefs({ colors })} />
            <Toggle label="Mode sombre" on={dark} set={onTheme} />
            <Toggle label="Expliquer les règles depuis le début" on={prefs.beginner} set={beginner => setPrefs({ beginner })} />
          </div>
        </Group>

        {rules.length > 0 && (
          <Group title="Suivre une règle sur la page" plain>
            <div className="flex flex-wrap gap-2">
              {rules.map(r => (
                <button key={r} className="btn btn-secondary" aria-pressed={focus === r} style={{ color: FAMILY_COLOR[RULES[r].fam], boxShadow: focus === r ? 'inset 0 0 0 1.5px currentColor' : undefined }}
                  onClick={() => { setFocus(focus === r ? null : r); onClose(); }}>{focus === r && <Check className="w-4 h-4" />}{RULES[r].n}</button>
              ))}
            </div>
          </Group>
        )}

        <Group title="Mes enregistrements" plain>
          <div className="flex flex-wrap gap-2">
            <ImportButton take={take} className="btn btn-secondary" onPicked={onClose} />
            <button className="btn btn-secondary" onClick={() => { onClose(); onBackup(); }}><Archive className="w-4 h-4" />Sauvegarder mon historique</button>
          </div>
        </Group>

        <footer className="pt-2 px-[18px] text-xs text-muted leading-relaxed">
          <p className="flex items-center gap-2 mb-2 font-display text-base text-ink"><Logo className="w-6 h-6 text-gilt" />Zayyin AI</p>
          Texte coranique : <a className="underline" href="https://tanzil.net">Tanzil Project</a>, édition uthmani. Pages et lignes du mushaf de Médine :{' '}
          <a className="underline" href="https://github.com/MohamadHajjRabee/quran-qcf4">quran-qcf4</a> (MIT). Repérage des règles :{' '}
          <a className="underline" href="https://github.com/cpfair/quran-tajweed">quran-tajweed</a> (CC BY 4.0). Écoute mot à mot :{' '}
          <a className="underline" href="https://huggingface.co/Hisnlabs/tajweed-v2">HisnLabs Tajweed v2</a> (Apache-2.0). Récitations : <a className="underline" href="https://everyayah.com">EveryAyah</a> et <a className="underline" href="https://www.mp3quran.net">MP3Quran</a>. Le son est analysé sur votre appareil, il n'est ni envoyé ni gardé.
          Le coach aide à s'entraîner ; il ne remplace pas l'oreille d'un professeur.
        </footer>
      </div>
    </Modal>
  );
};
