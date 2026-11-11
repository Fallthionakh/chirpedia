import { describe, expect, it } from 'vitest';
import { hasPermission } from '../src/lib/permissions';
import { canEditCro, canValidateCro } from '../src/lib/cro-reference';

describe('Droits de modification des référentiels', () => {
  it('autorise le chirurgien pédiatre à modifier les trois référentiels', () => {
    expect(hasPermission(['chirurgien'], 'pathologies.write')).toBe(true);
    expect(hasPermission(['chirurgien'], 'biologie.manage')).toBe(true);
    expect(canEditCro(['chirurgien'])).toBe(true);
  });
  it('autorise le médecin anesthésiste-réanimateur à modifier les trois référentiels', () => {
    expect(hasPermission(['medecin_anesthesiste'], 'pathologies.write')).toBe(true);
    expect(hasPermission(['medecin_anesthesiste'], 'biologie.manage')).toBe(true);
    expect(canEditCro(['medecin_anesthesiste'])).toBe(true);
  });
  it('ne confond pas modification et validation médicale du CRO', () => {
    expect(canEditCro(['medecin_anesthesiste'])).toBe(true);
    expect(canValidateCro(['medecin_anesthesiste'])).toBe(false);
  });
  it('ne donne pas les droits de modification aux autres métiers', () => {
    for (const role of ['secretaire', 'infirmier', 'archiviste', 'ssi', 'technicien_radiologie']) {
      expect(hasPermission([role], 'pathologies.write')).toBe(false);
      expect(canEditCro([role])).toBe(false);
    }
  });
});