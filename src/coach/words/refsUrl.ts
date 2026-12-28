/** Ce que l'on doit entendre, une sourate par fichier. Voir scripts/build_word_refs.py. */
const files = import.meta.glob<string>('./refs/*.json', { query: '?url&no-inline', import: 'default', eager: true });
export const refsUrl = (n: number) => files[`./refs/${n}.json`];
