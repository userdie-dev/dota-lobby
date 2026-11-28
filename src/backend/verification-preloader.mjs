export async function preloadMatches({matches, load, isCurrent, isCached, onProgress, pause, maxFailures = 3}) {
  let checked = 0;
  let failures = 0;
  const report = running => onProgress({checked, total: matches.length, running});
  report(true);
  for (const match of matches) {
    if (!isCurrent()) return;
    const cached = isCached(match.match_id);
    try {
      await load(match.match_id);
      failures = 0;
    } catch (error) {
      if (!isCurrent()) return;
      if (error?.code === 'MATCH_UNAVAILABLE') failures = 0;
      else failures++;
    }
    if (!isCurrent()) return;
    checked++;
    report(true);
    if (failures >= maxFailures) break;
    if (!cached) await pause();
  }
  if (isCurrent()) report(false);
}
