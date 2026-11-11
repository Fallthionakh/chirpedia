import { describe, expect, it } from 'vitest';
import { applyCroTexts, canValidateCro, canonicalCro, filterCroReferences, type CroReference, type CroAlias } from '../src/lib/cro-reference';
const reference = (status = 'valide', diagnostic = 'HO', indication = 'Cure') => ({ id: '1', category: 'HO', diagnostic, indication, exploration: 'Anneau ouvert', gestes: 'Fermeture', status }) as CroReference;
describe('Référentiel CRO', () => {
  it('exclut les imports non validés et les modèles retirés', () => {
    expect(filterCroReferences([reference('a_verifier'), reference('retire'), reference()], [], { category: '', diagnostic: 'HO', indications: ['Cure'] })).toHaveLength(1);
  });
  it('requiert diagnostic et indication sans élargissement silencieux', () => {
    expect(filterCroReferences([reference()], [], { category: '', diagnostic: '', indications: ['Cure'] })).toEqual([]);
    expect(filterCroReferences([reference()], [], { category: '', diagnostic: 'Fracture', indications: ['Cure'] })).toEqual([]);
  });
  it('accepte plusieurs indications sans fusion des propositions', () => {
    const rows = filterCroReferences([reference(), reference('valide', 'HO', 'Réparation')], [], { category: 'HO', diagnostic: 'HO', indications: ['Cure', 'Réparation'] });
    expect(rows.map(r => r.indication)).toEqual(['Cure', 'Réparation']);
  });
  it('reconnaît les synonymes sans réécrire les données', () => {
    const row = reference(); const aliases = [{ kind: 'diagnostic', alias: 'HO', canonical: 'Hernie ombilicale' }] as CroAlias[];
    expect(filterCroReferences([row], aliases, { category: '', diagnostic: 'Hernie ombilicale', indications: ['Cure'] })).toHaveLength(1);
    expect(row.diagnostic).toBe('HO');
  });
  it('ne modifie pas les textes avant sélection explicite', () => { expect(applyCroTexts('Constat patient', [], 'replace')).toBe('Constat patient'); });
  it('préserve le texte existant en ajout et respecte l’ordre choisi', () => { expect(applyCroTexts('Existant', ['B', 'A'], 'append')).toBe('Existant\n\nB\n\nA'); });
  it('ne remplace que les textes explicitement sélectionnés', () => { expect(applyCroTexts('Existant', ['Nouveau'], 'replace')).toBe('Nouveau'); });
  it('réserve la validation aux chirurgiens et administrateurs', () => {
    expect(canValidateCro(['chirurgien'])).toBe(true); expect(canValidateCro(['administrateur'])).toBe(true);
    expect(canValidateCro(['medecin_anesthesiste', 'secretaire', 'infirmier'])).toBe(false);
  });
  it('termine même en présence d’anciens alias circulaires', () => {
    expect(canonicalCro('a', 'diagnostic', [{ kind: 'diagnostic', alias: 'a', canonical: 'b' }, { kind: 'diagnostic', alias: 'b', canonical: 'a' }])).toBe('a');
  });
});