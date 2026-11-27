import ExcelJS from 'exceljs'
import { save } from '@tauri-apps/plugin-dialog'
import { writeFile } from '@tauri-apps/plugin-fs'
import { countBy } from 'es-toolkit'
import type { MatchRow } from '../history'

export async function saveMatches(rows: MatchRow[]): Promise<string | null> {
  const path = await save({
    defaultPath: 'lobby_matches.xlsx',
    filters: [{ name: 'Excel', extensions: ['xlsx'] }],
  })
  if (!path) return null

  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet('Матчи')
  sheet.columns = [
    { header: 'Дата', key: 'date', width: 16 },
    { header: 'Время начала', key: 'time', width: 17 },
    { header: 'Герой', key: 'hero', width: 22 },
    { header: 'Длительность', key: 'duration', width: 17 },
    { header: 'Тип игры', key: 'type', width: 22 },
    { header: 'Результат', key: 'result', width: 18 },
    { header: 'ID матча', key: 'id', width: 20 },
    { header: 'Проверка', key: 'review', width: 30 },
  ]
  sheet.addRows(rows.map(({ date, time, hero, duration, type, result, id, review }) => ({ date, time, hero, duration, type, result, id: id ?? '', review: review ?? '' })))
  sheet.getRow(1).font = { bold: true }
  sheet.views = [{ state: 'frozen', ySplit: 1 }]
  const counts = countBy(rows, row => row.result)
  const wins = counts['Победа'] ?? 0, losses = counts['Поражение'] ?? 0
  const summary = workbook.addWorksheet('Сводка')
  summary.columns = [{ width: 30 }, { width: 25 }]
  summary.addRows([
    ['Найдено матчей', rows.length],
    ['Победы', wins],
    ['Поражения', losses],
    ['Неизвестный результат', rows.length - wins - losses],
    ['Известный результат', wins + losses],
    ['Винрейт', wins + losses ? wins / (wins + losses) : 'Недостаточно данных'],
  ])
  if (wins + losses) summary.getCell('B6').numFmt = '0.00%'
  const buffer = await workbook.xlsx.writeBuffer()
  await writeFile(path, new Uint8Array(buffer))
  return path
}
