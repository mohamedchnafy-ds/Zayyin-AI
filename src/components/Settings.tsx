import React, { useEffect, useState } from 'react';
import { Archive, Check } from 'lucide-react';
import { RECITERS } from '../coach/reciters';
import { FAMILY_COLOR, RULES } from '../coach/rules';
import { furthest, info, loadPage, PAGE_COUNT, toPageEnd, verses } from '../coach/text';
import type { Take } from '../coach/useTake';
import { LIGHT_MB, LISTENING, PRECISE_MB, type Gloss, type Paper, type Prefs } from '../services/prefs';
import { clearVoice, onVoice, voiceSize } from '../services/voice';
import { ImportButton } from './Recorder';
import { Segmented, Sheet } from '../design/components';
import { COVERS, coverOf } from '../design/covers';
import { BEATS, nearBeat } from './HoldMadd';
import { previewChime } from '../coach/chime';
import { Follow } from './Follow';
import { REPLAYS, SPEEDS, TIMES, VeilPicture, VEILS } from './Menus';
import { Logo } from './ui';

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
const SENSES: { id: Gloss; label: string }[] = [{ id: 'deux', label: 'Les deux' }, { id: 'mots', label: 'Mot à mot' }, { id: 'verset', label: 'Le verset' }];
const AFTER = [2, 3, 5].map(n => ({ id: String(n), label: `${n} essais` }));
const PAPERS: { id: Paper; label: string }[] = [{ id: 'auto', label: 'Automatique' }, { id: 'jour', label: 'Jour' }, { id: 'nuit', label: 'Nuit' }];

/** Ce que l'écran du Coran ajoute aux réglages : la page ouverte, la prise et les règles du passage. */
export interface OnPage { page: number; goPage: (p: number) => Promise<boolean>; take: Take; rules: string[]; focus: string | null; setFocus: (r: string | null) => void }

const Passage: React.FC<{ prefs: Prefs; setPrefs: (p: Partial<Prefs>) => void; onPage: OnPage; onClose: () => void }> = ({ prefs, setPrefs, onPage: { page, goPage }, onClose }) => {
  const { surah, from, to } = prefs, all = verses(surah), whole = toPageEnd(surah, from);
  return (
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
  );
};

/** La couverture du livre : le modèle, puis sa teinte. */
const Covers: React.FC<{ prefs: Prefs; setPrefs: (p: Partial<Prefs>) => void; onSee: () => void }> = ({ prefs, setPrefs, onSee }) => {
  const { style, tint } = coverOf(prefs.cover, prefs.tint);
  return (
    <Group title="Couverture du livre" plain>
      <div className="space-y-3">
        <div className="bk-shelf" role="radiogroup" aria-label="Couverture du livre">
          {COVERS.map(c => (
            <label key={c.id}><input type="radio" name="cover" aria-label={c.name} checked={c === style} onChange={() => setPrefs({ cover: c.id, tint: 0 })} />
              <img src={coverOf(c.id, c === style ? prefs.tint : 0).small} alt="" /></label>
          ))}
        </div>
        <p className="leading-snug pt-1">{style.name}<span className="block text-[13px] text-muted">{style.text}</span></p>
        <div className="bk-tints" role="radiogroup" aria-label="Teinte de la couverture">
          {style.tints.map((t, i) => <label key={t[0]}><input type="radio" name="tint" aria-label={t[0]} checked={t === tint} onChange={() => setPrefs({ tint: i })} /><i style={{ background: t[1] }} /></label>)}
          <span className="pl-2 text-muted">{tint[0]}</span>
        </div>
        <button className="btn btn-secondary" onClick={onSee}>Voir la couverture</button>
      </div>
    </Group>
  );
};

/** Sa voix sur les mots manqués : la garder ou non, voir sa place, tout effacer en deux touches. */
const MyVoice: React.FC<{ prefs: Prefs; setPrefs: (p: Partial<Prefs>) => void }> = ({ prefs, setPrefs }) => {
  const [size, setSize] = useState({ clips: 0, bytes: 0 }), [sure, setSure] = useState(false);
  useEffect(() => { const read = () => void voiceSize().then(setSize); read(); return onVoice(read); }, []);
  const { clips, bytes } = size, mb = bytes / 1e6;
  return (
    <Group title="Ma voix">
      <Toggle label="Garder ma voix sur mes erreurs" note="De courts extraits des mots manqués ou à vérifier, sur cet appareil seulement, à réécouter en touchant le mot sur la page." on={prefs.voice} set={voice => setPrefs({ voice })} />
      <div className="px-[18px] py-3 space-y-2"><p>Vitesse quand je me réécoute</p><Segmented label="Vitesse quand je me réécoute" options={REPLAYS} value={String(prefs.replay)} onChange={v => setPrefs({ replay: +v })} /></div>
      {clips > 0 && <div className="flex flex-wrap items-center justify-between gap-3 px-[18px] py-3">
        <span className="text-muted">{clips} extrait{clips > 1 ? 's' : ''}, {mb < 1 ? 'moins de 1' : Math.round(mb)} Mo</span>
        <button className={`btn btn-secondary ${sure ? '!text-bad' : ''}`} onBlur={() => setSure(false)} onClick={() => { if (sure) void clearVoice(); setSure(!sure); }}>{sure ? 'Effacer pour toujours ?' : 'Tout effacer'}</button>
      </div>}
    </Group>
  );
};

/** L'engrenage, ouvert depuis l'accueil ou depuis une page du Coran. */
export const Settings: React.FC<{
  onClose: () => void; prefs: Prefs; setPrefs: (p: Partial<Prefs>) => void; onPage?: OnPage; firstUse: boolean; onBackup: () => void; onShut: () => void;
}> = ({ onClose, prefs, setPrefs, onPage, firstUse, onBackup, onShut }) => {
  return (
    <Sheet onClose={onClose} title="Réglages">
      <div className="space-y-7">
        {onPage && <Passage prefs={prefs} setPrefs={setPrefs} onPage={onPage} onClose={onClose} />}

        <Group title="Réciter de mémoire">
          <Toggle label="Cacher le texte" note="Chaque mot se montre une fois que vous l'avez dit. Le ruban « Cacher », sous la page, fait la même chose." on={prefs.hide} set={hide => setPrefs(hide ? { hide, ...LISTENING } : { hide })} />
          <Toggle label="M'arrêter quand je me trompe" note="L'app attend que vous repreniez le mot avant de continuer. Seules les erreurs de lecture l'arrêtent, jamais le tajwid." on={prefs.strict} set={strict => setPrefs(strict ? { strict, ...LISTENING } : { strict })} />
          {prefs.strict && <Toggle label="Me prévenir par un son" note="Deux notes douces, à chaque fois qu'il faut reprendre." on={prefs.chime} set={chime => { setPrefs({ chime }); if (chime) previewChime(); }} />}
          {prefs.strict && <div className="px-[18px] py-3 space-y-2"><p className="leading-snug">Me souffler la première lettre après<span className="block text-[13px] text-muted">Ensuite vient le début du mot, puis le mot entier.</span></p><Segmented label="Me souffler la première lettre après" options={AFTER} value={String(prefs.after)} onChange={n => setPrefs({ after: +n })} /></div>}
        </Group>

        <Group title="Ce que je cache">
          <div className="divide-y divide-line" role="radiogroup" aria-label="Ce que « Cacher » cache">
            {VEILS.map(v => <label key={v.id} className="flex items-center justify-between gap-4 px-[18px] py-3 min-h-[52px] cursor-pointer"><span className="leading-snug flex-1">{v.name}<span className="block text-[13px] text-muted">{v.text}</span></span><VeilPicture veil={v.id} />
              <input type="radio" name="veil" className="w-5 h-5 accent-[var(--zy-gold)]" checked={prefs.veil === v.id} onChange={() => setPrefs({ veil: v.id })} /></label>)}
          </div>
          {prefs.veil === 'alterne' && <Toggle label="Cacher les autres mots" note="Les mots cachés et les mots montrés s'échangent." on={prefs.odd} set={odd => setPrefs({ odd })} />}
        </Group>

        <Group title="Suivre ma récitation">
          <Toggle label="Agrandir le verset que je récite" note="Il reprend sa place sur la page quand vous terminez." on={prefs.lens} set={lens => setPrefs({ lens })} />
          <Follow value={prefs.guide} onChange={guide => setPrefs({ guide })} />
          {!(prefs.words && prefs.live) && <p className="px-[18px] py-3 text-[13px] text-muted">Pour suivre vos mots, activez aussi « Montrer mes erreurs pendant que je récite ».</p>}
        </Group>

        <Group title="Cheikh à écouter">
          <div className="divide-y divide-line" role="radiogroup" aria-label="Cheikh à écouter">
            {RECITERS.map(r => (
              <label key={r.id} className="flex items-center justify-between gap-4 px-[18px] py-3 min-h-[52px] cursor-pointer">{r.name}
                <input type="radio" name="reciter" className="w-5 h-5 accent-[var(--zy-gold)]" checked={prefs.reciter === r.id} onChange={() => setPrefs({ reciter: r.id })} />
              </label>
            ))}
          </div>
          <div className="px-[18px] py-3 space-y-2"><p>Vitesse</p><Segmented label="Vitesse du cheikh" options={SPEEDS} value={String(prefs.speed)} onChange={v => setPrefs({ speed: +v })} /></div>
          <div className="px-[18px] py-3 space-y-2"><p>Chaque verset</p><Segmented label="Combien de fois chaque verset" options={TIMES} value={String(prefs.repeat)} onChange={v => setPrefs({ repeat: +v })} /></div>
          <Toggle label="Me laisser répéter" note="Le cheikh se tait après chaque verset, le temps que vous le redisiez." on={prefs.gap} set={gap => setPrefs({ gap })} />
        </Group>

        <Group title="Ce que l'app corrige">
          <Toggle label="Erreurs de lecture" note="Mot sauté ou changé, lettre ou voyelle fausse." on={prefs.misread} set={misread => setPrefs(misread ? { misread } : { misread, hide: false, strict: false })} />
          <Toggle label="Règles de tajwid" note="Madd, ghunna, qalqala, idghâm, ikhfâ'…" on={prefs.tajwid} set={tajwid => setPrefs({ tajwid })} />
          {!prefs.misread && !prefs.tajwid && <p className="px-[18px] py-3 text-[13px] text-muted">Rien ne sera corrigé. L'app suit seulement vos mots.</p>}
        </Group>

        <Group title="Pendant la récitation">
          <Toggle label="Montrer mes erreurs pendant que je récite" note={firstUse ? `Premier usage : ${prefs.precise ? PRECISE_MB : LIGHT_MB} Mo à télécharger, mieux vaut être en Wi-Fi.` : undefined}
            on={prefs.words && prefs.live} set={on => setPrefs(on ? { words: true, live: true } : { live: false, hide: false, strict: false })} />
          <Toggle label="Compter les temps pendant que je récite" note="Sous le mot, une barre montre combien de temps tenir le madd ou la ghunna, et se remplit tant que vous tenez." on={prefs.count} set={count => setPrefs({ count })} />
          {prefs.count && <div className="px-[18px] py-3 space-y-2"><p>Mon rythme, pour compter un temps</p><Segmented label="Mon rythme" options={BEATS} value={nearBeat(prefs.beat)} onChange={b => setPrefs({ beat: +b })} /></div>}
          <Toggle label="Écoute plus précise (essai)" note={`Trouve plus d'erreurs, mais répond moins vite. ${PRECISE_MB} Mo à télécharger une fois, dès que vous l'activez, de préférence en Wi-Fi.`}
            on={prefs.precise} set={precise => setPrefs({ precise })} />
          <div className="px-[18px] py-3.5 space-y-2 leading-snug">
            <p>Cet Enseignant du Coran est un modèle d'intelligence artificielle qui peut commettre des erreurs. Il n'est destiné qu'à l'assistance et ne doit pas être considéré comme fiable. Il ne remplace pas un enseignant compétent et dûment autorisé, car le Coran n'est reçu que par transmission orale (mushafahah).</p>
            <p dir="rtl" lang="ar">هذا المعلّم القرآني نموذج ذكاء اصطناعي قد يخطئ؛ فهو للإعانة فقط ولا يُعتمد عليه، وليس بديلاً عن معلّمٍ مُتقِنٍ مُجاز؛ لأنّ القرآن لا يُؤخذ إلا بالمشافهة.</p>
          </div>
        </Group>

        <MyVoice prefs={prefs} setPrefs={setPrefs} />

        <Group title="Affichage">
          <div className="divide-y divide-line">
            <div className="px-[18px] py-3 space-y-2">
              <p className="leading-snug">Papier{prefs.paper === 'auto' && <span className="block text-[13px] text-muted">Papier de nuit dès que votre appareil est en mode sombre.</span>}</p>
              <Segmented label="Papier" options={PAPERS} value={prefs.paper} onChange={paper => setPrefs({ paper })} />
            </div>
            <Toggle label="Couleurs du tajwid" on={prefs.colors} set={colors => setPrefs({ colors })} />
            <div className="px-[18px] py-3 space-y-2"><p>Le sens, en français</p><Segmented label="Ce que montre le sens" options={SENSES} value={prefs.gloss} onChange={gloss => setPrefs({ gloss })} /></div>
            <Toggle label="Expliquer les règles depuis le début" on={prefs.beginner} set={beginner => setPrefs({ beginner })} />
          </div>
        </Group>

        <Covers prefs={prefs} setPrefs={setPrefs} onSee={() => { onClose(); onShut(); }} />

        {onPage && onPage.rules.length > 0 && (
          <Group title="Suivre une règle sur la page" plain>
            <div className="flex flex-wrap gap-2">
              {onPage.rules.map(r => (
                <button key={r} className="btn btn-secondary" aria-pressed={onPage.focus === r} style={{ color: FAMILY_COLOR[RULES[r].fam], boxShadow: onPage.focus === r ? 'inset 0 0 0 1.5px currentColor' : undefined }}
                  onClick={() => { onPage.setFocus(onPage.focus === r ? null : r); onClose(); }}>{onPage.focus === r && <Check className="w-4 h-4" />}{RULES[r].n}</button>
              ))}
            </div>
          </Group>
        )}

        <Group title="Mon historique" plain>
          <div className="flex flex-wrap gap-2">
            {onPage && <ImportButton take={onPage.take} className="btn btn-secondary" onPicked={onClose} />}
            <button className="btn btn-secondary" onClick={() => { onClose(); onBackup(); }}><Archive className="w-4 h-4" />Sauvegarder ou retrouver</button>
          </div>
        </Group>

        <footer className="pt-2 px-[18px] text-xs text-muted leading-relaxed">
          <p className="flex items-center gap-2 mb-2 font-display text-base text-ink"><Logo className="w-6 h-6 text-gilt" />Zayyin AI</p>
          Texte coranique : <a className="underline" href="https://tanzil.net">Tanzil Project</a>, édition uthmani. Écriture du mushaf de Médine : Uthman Taha, © complexe du roi Fahd pour l'impression du noble Coran, d'après <a className="underline" href="https://qul.tarteel.ai">QUL</a>, pour un usage gratuit. Pages et lignes :{' '}
          <a className="underline" href="https://github.com/MohamadHajjRabee/quran-qcf4">quran-qcf4</a> (MIT). Repérage des règles :{' '}
          <a className="underline" href="https://github.com/cpfair/quran-tajweed">quran-tajweed</a> (CC BY 4.0). Écoute mot à mot :{' '}
          <a className="underline" href="https://huggingface.co/Hisnlabs/tajweed-v2">HisnLabs Tajweed v2</a> (Apache-2.0) ; écoute plus précise : <a className="underline" href="https://huggingface.co/obadx/muaalem-fastconformer-base-v1">Quran Muaalem</a> (<a className="underline" href={`${import.meta.env.BASE_URL}models/MUAALEM-LICENSE.txt`}>QML 1.1</a>). Sens des mots : <a className="underline" href="https://github.com/DrUsamaN/CoranMot">traduction mot à mot du Coran</a>, Dr Usama Nonnenmacher. Traduction des versets : Rachid Maach, <a className="underline" href="https://quranenc.com/fr/browse/french_rashid">QuranEnc.com</a>. Versets semblables : d'après <a className="underline" href="https://github.com/Waqar144/Quran_Mutashabihat_Data">Quran Mutashabihat Data</a> (CC0). Récitations : <a className="underline" href="https://everyayah.com">EveryAyah</a> et <a className="underline" href="https://www.mp3quran.net">MP3Quran</a>. Le son est analysé sur votre appareil, il n'est jamais envoyé.
          Le coach aide à s'entraîner ; il ne remplace pas l'oreille d'un professeur.
        </footer>
      </div>
    </Sheet>
  );
};
