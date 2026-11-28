import ExcelJS from 'exceljs';

export async function createMatchesWorkbook(matches) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Матчи');
  sheet.columns = [
    {header: 'Match ID', key: 'match_id', width: 24},
    {header: 'Дата и время (UTC)', key: 'start_time', width: 26},
    {header: 'ID героя', key: 'hero_id', width: 14},
    {header: 'Длительность (сек)', key: 'duration', width: 22},
    {header: 'Тип лобби', key: 'lobby_type', width: 14},
    {header: 'Результат', key: 'result', width: 16}
  ];
  sheet.getRow(1).font = {bold: true};
  sheet.views = [{state: 'frozen', ySplit: 1}];
  sheet.autoFilter = 'A1:F1';
  for (const match of matches) {
    sheet.addRow({
      match_id: String(match.match_id),
      start_time: match.start_time == null ? '' : new Date(match.start_time * 1000).toISOString(),
      hero_id: match.hero_id ?? null,
      duration: match.duration ?? null,
      lobby_type: match.lobby_type ?? null,
      result: match.winner == null ? 'unknown' : match.winner ? 'win' : 'loss'
    });
  }
  return workbook.xlsx.writeBuffer();
}
