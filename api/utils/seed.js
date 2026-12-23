export function parseSeed(seedValue) {
  const seedText = String(seedValue ?? '').trim();
  if (!/^\d{1,10}$/.test(seedText)) {
    return { error: 'La Seed Debe Contener Solo Números.' };
  }
  const seed = Number(seedText);
  if (!Number.isSafeInteger(seed) || seed < 1 || seed > 2147483647) {
    return { error: 'La Seed Debe Estar Entre 1 y 2,147,483,647.' };
  }
  return { seed };
}
