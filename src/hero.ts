import heroes from './heroes.json';
// Hero names and image slugs are sourced from OpenDota dotaconstants.
const heroMap: Record<string, {name: string; image: string}> = heroes;
export function heroName(id?: number) { return id == null ? 'Неизвестный герой' : heroMap[String(id)]?.name ?? 'Неизвестный герой'; }
export function heroImage(id?: number) {
  const image = id == null ? undefined : heroMap[String(id)]?.image;
  return image ? 'https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/heroes/' + image + '.png' : undefined;
}
export function duration(seconds?: number) {
  return seconds == null ? '—' : Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}
