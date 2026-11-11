import { describe, expect, it } from 'vitest';
import { croTypeDefaults, fillEmptyCroFields } from '../src/lib/cro-type-defaults';
import type { CroReference } from '../src/lib/cro-reference';

describe('Remplissage selon le type opératoire', () => {
  it('remplit exploration et gestes pour une appendicectomie connue', () => {
    const result = croTypeDefaults('Appendicectomie à ciel ouvert', []);
    expect(result.exploration).toContain('Cavité abdominale');
    expect(result.gestes).toContain('Appendicectomie');
  });
  it('ne confond pas le type combiné de la capture avec une indication différente', () => {
    const row = { indication: 'ABAISSEMENT + ORCHIDOPEXIE', status: 'a_verifier', exploration: 'Historique', gestes: 'Historique' } as CroReference;
    const result = croTypeDefaults('Abaissement ± orchidopexie ± cure ± circoncision', [row]);
    expect(result.exploration).toBe('');
    expect(result.gestes).toBe('');
  });
  it('reprend une référence portant exactement le type choisi', () => {
    const row = { indication: 'Geste technique exact', status: 'a_verifier', exploration: 'Exploration modèle', gestes: 'Geste modèle', abord: '' } as CroReference;
    expect(croTypeDefaults('Geste technique exact', [row]).gestes).toBe('Geste modèle');
  });
  it('laisse les données cliniques vides pour un type sans modèle', () => {
    const result = croTypeDefaults('Type sans modèle XYZ', []);
    expect(result.exploration).toBe(''); expect(result.gestes).toBe('');
  });
  it('remplit un temps existant vide sans écraser les textes saisis', () => {
    const result = fillEmptyCroFields({ installation: '', abord: '', exploration: 'Constat personnel', gestes: '', spo: '' }, croTypeDefaults('Appendicectomie à ciel ouvert', []));
    expect(result.exploration).toBe('Constat personnel'); expect(result.gestes).toContain('Appendicectomie');
  });
});
