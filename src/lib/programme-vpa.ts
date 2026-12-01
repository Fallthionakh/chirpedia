export function programmeVpaFields(value: string) {
  const text = value.trim();
  const number = Number(text);
  return {
    numero_vpa: /^\d+$/.test(text) && Number.isSafeInteger(number) && number <= 2147483647 ? number : null,
    numero_vpa_texte: text || null,
  };
}