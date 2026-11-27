import { sortBy, takeRight } from 'es-toolkit'

export interface OcrWord { text: string; x: number; y: number; w: number; h: number }
export interface Capture { words: OcrWord[]; width: number; height: number; image: string }
export interface MatchRow { hero: string; date: string; time: string; duration: string; type: string; result: 'Победа' | 'Поражение' | 'Неизвестно' | 'Проверить'; key: string; valid: boolean; top: number; bottom: number; id?: string; review?: string }
interface OcrLine { y: number; words: OcrWord[] }
const norm = (s: string) => s.toLocaleLowerCase('ru').replace(/\s+/g, ' ').trim()
const dateRe = /\b\d{1,2}[.\/-]\d{1,2}[.\/-]\d{2,4}\b/
const startRe = /^\d{1,2}:\d{2}$/
const durationRe = /^\d{1,2}:\d{2}(?::\d{2})?$/
const center = (w: OcrWord) => w.x + w.w / 2
export function parseScreen(frame: Capture) {
  const words = frame.words || []
  const headers = ['герой', 'результат', 'дата', 'время', 'тип игры']
  const lines: OcrLine[] = []
  for (const w of sortBy(words, ['y'])) {
    let line = lines.find(l => Math.abs(l.y-w.y) < Math.max(6,w.h*.6))
    if (!line) lines.push(line = {y:w.y, words:[]})
    line.words.push(w)
  }
  let header: { line: OcrLine; found: OcrWord[] } | undefined
  for (const l of lines) {
    const ws = sortBy(l.words, ['x'])
    const found = headers.map(h => {
      if (h === 'тип игры') { const i=ws.findIndex(w=>norm(w.text)==='тип'); return i>=0 && ws[i+1] && norm(ws[i+1].text).startsWith('игр') ? ws[i] : null }
      return ws.find(w=>norm(w.text).replace(/[^а-яё]/g,'')===h)
    })
    if (found.every((w): w is OcrWord => !!w) && found.every((w,i)=>!i || w.x>found[i-1].x)) { header={line:l, found}; break }
  }
  if (!header) throw new Error('Заголовки таблицы не найдены. Откройте историю на русском языке и убедитесь, что окно приложения не закрывает таблицу.')
  const starts=header.found.map(w=>w.x)
  const boundaries=starts.map((x,i)=>i ? (x+starts[i-1])/2 : Math.max(0,x-40))
  // Date and duration anchors make rows independent of text line wrapping.
  const dateWords=sortBy(words.filter(w=>w.y>header.line.y+15 && center(w)>=boundaries[2] && center(w)<boundaries[3] && dateRe.test(w.text)), ['y'])
  const rows: MatchRow[]=[]
  for (let i=0;i<dateWords.length;i++) {
    const d=dateWords[i]; const prev=dateWords[i-1], next=dateWords[i+1]
    const top=prev ? (prev.y+d.y)/2 : Math.max(header.line.y+25,d.y-25)
    const bottom=next ? (d.y+next.y)/2 : d.y+(prev ? (d.y-prev.y)/2 : 30)
    if (bottom>frame.height-2) continue
    const cells=starts.map((_,j)=>sortBy(words.filter(w=>w.y+w.h/2>=top && w.y+w.h/2<bottom && center(w)>=boundaries[j] && (j===4 || center(w)<boundaries[j+1])), ['y', 'x']))
    const cell = (j: number) => cells[j].map(w=>w.text).join(' ').trim()
    const date=(cell(2).match(dateRe)||[])[0] || ''
    const time=cells[2].map(w=>w.text).find(t=>startRe.test(t)) || ''
    const duration=cells[3].map(w=>w.text).find(t=>durationRe.test(t)) || ''
    const hero=cell(0), type=cell(4), resultText=norm(cell(1))
    const result=resultText.includes('победа')?'Победа':resultText.includes('поражение')?'Поражение':!resultText?'Неизвестно':'Проверить'
    rows.push({hero,date,time,duration,type,result, key:[norm(hero),date,time,duration].join('|'), valid:!!(hero&&date&&time&&duration), top, bottom})
  }
  if (!rows.length) throw new Error('Полностью видимые строки не найдены. Проверьте масштаб и положение таблицы.')
  return { rows, x:Math.round((boundaries[0]+Math.min(frame.width,starts[4]+200))/2), y:Math.round((header.line.y+frame.height)/2) }
}
export function overlap(oldRows: MatchRow[],newRows: MatchRow[]) {
  const tail=takeRight(oldRows, 3)
  let matches: { n: number; i: number }[]=[]
  for (let n=Math.min(tail.length,newRows.length);n>=1;n--) {
    const suffix=takeRight(tail, n)
    for (let i=0;i<=newRows.length-n;i++) if (suffix.every((r,j)=>r.valid&&newRows[i+j].valid&&r.key===newRows[i+j].key)) matches.push({n,i})
    if(matches.length) break
  }
  if(matches.length!==1 || matches[0].i!==0) return null
  return matches[0].n
}
export { norm }

export function parseMatchDate(value: string): string | null {
  const match = /^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4})$/.exec(value)
  if (!match) return null
  const day = Number(match[1]), month = Number(match[2]), year = Number(match[3])
  const date = new Date(Date.UTC(year, month - 1, day))
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null
  return `${match[3]}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}
