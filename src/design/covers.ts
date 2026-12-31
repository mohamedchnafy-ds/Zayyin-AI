/** Les couvertures du livre. teintes : nom, cuir, cuir des médaillons. L'image de chacune : covers/<id>-<rang de la teinte>.webp */
export interface CoverStyle { id: string; name: string; text: string; grain?: number; silk?: 1; tints: [string, string, string][] }
export const COVERS: CoverStyle[] = [
  { id: 'mamelouk', name: 'Le Caire', text: 'Étoile à douze branches entrelacée, comme les reliures mameloukes.', tints: [['Grenat', '#5a1018', '#2a0508'], ['Vert impérial', '#0d3b2a', '#041a13'], ['Bleu de Médine', '#14305f', '#071430'], ['Havane', '#5b3216', '#2a1307']] },
  { id: 'shamsa', name: 'Istanbul', text: 'L’amande des reliures ottomanes et ses rinceaux dorés.', grain: 1.2, tints: [['Bleu nuit', '#12254f', '#4a0d16'], ['Émeraude', '#0c4030', '#0a1c33'], ['Bordeaux', '#531019', '#0c1a35'], ['Noir', '#17171a', '#4a0d16']] },
  { id: 'fes', name: 'Fès', text: 'Un entrelacs pressé sur tout le cuir, très peu d’or.', tints: [['Fauve', '#6b3814', '#3a1b09'], ['Nuit', '#16233f', '#0a1224'], ['Cèdre', '#4a2413', '#240f07'], ['Olive', '#434a20', '#20240d']] },
  { id: 'kiswa', name: 'La Mecque', text: 'Soie tissée et bandeau brodé d’or, en écho au voile de la Kaaba.', silk: 1, tints: [['Noir', '#08080a', '#08080a'], ['Vert', '#04231a', '#04231a'], ['Rouge', '#3a070c', '#3a070c'], ['Bleu', '#07142f', '#07142f']] },
  { id: 'epure', name: 'Pleine page', text: 'Deux filets et le titre en grand, rien d’autre.', grain: 1.3, tints: [['Vert profond', '#0e3a2b', '#0e3a2b'], ['Encre', '#16203a', '#16203a'], ['Grenat', '#561019', '#561019'], ['Noir', '#141416', '#141416']] },
];
const FULL = import.meta.glob<string>('./covers/*.webp', { query: '?url', import: 'default', eager: true });
const SMALL = import.meta.glob<string>('./covers/min/*.webp', { query: '?url', import: 'default', eager: true });
/** La couverture choisie ; la première si le réglage enregistré n'existe plus. */
export const coverOf = (id: string, tint: number) => {
  const style = COVERS.find(c => c.id === id) ?? COVERS[0], n = style.tints[tint] ? tint : 0;
  return { style, tint: style.tints[n], url: FULL[`./covers/${style.id}-${n}.webp`], small: SMALL[`./covers/min/${style.id}-${n}.webp`] };
};
