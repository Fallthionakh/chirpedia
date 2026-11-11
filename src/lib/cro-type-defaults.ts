import { findCroTemplate } from './cro-templates';
import { normalizeCro, type CroReference } from './cro-reference';

export function croTypeDefaults(type: string, rows: readonly CroReference[]) {
  const template = findCroTemplate(type);
  const key = normalizeCro(type);
  const reference = key ? rows.filter(r => r.status !== 'retire' && (r.exploration.trim() || r.gestes.trim()) && normalizeCro(r.indication) === key)
    .sort((a, b) => Number(b.status === 'valide') - Number(a.status === 'valide'))[0] : undefined;
  return {
    installation: template?.installation ?? '', abord: template?.abord || reference?.abord || '',
    exploration: template?.exploration || reference?.exploration || '',
    gestes: template?.gestes || reference?.gestes || '', spo: template?.spo ?? '',
  };
}

export function fillEmptyCroFields<T extends ReturnType<typeof croTypeDefaults>>(current: T, defaults: ReturnType<typeof croTypeDefaults>): T {
  return { ...current,
    installation: current.installation.trim() ? current.installation : defaults.installation,
    abord: current.abord.trim() ? current.abord : defaults.abord,
    exploration: current.exploration.trim() ? current.exploration : defaults.exploration,
    gestes: current.gestes.trim() ? current.gestes : defaults.gestes,
    spo: current.spo.trim() ? current.spo : defaults.spo,
  };
}
