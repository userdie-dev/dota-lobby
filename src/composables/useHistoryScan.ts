import { ref, computed } from 'vue'
import { clamp, countBy, delay, isEqual } from 'es-toolkit'
import { invoke } from '@tauri-apps/api/core'
import { parseScreen, overlap, norm, parseMatchDate } from '../history'
import type { Capture, MatchRow } from '../history'
import { saveMatches } from '../services/matchesFile'
export function useHistoryScan() {
const label=ref('Тренировка'), matches=ref<MatchRow[]>([]), status=ref('Готово к запуску'), running=ref(false), log=ref<string[]>([]), saved=ref(''), steps=ref(3), dateFrom=ref(''), dateTo=ref('')
const stats = computed(() => {
  const counts = countBy(matches.value, row => row.result)
  const win = counts['Победа'] ?? 0
  const loss = counts['Поражение'] ?? 0
  return { win, loss, unknown: matches.value.length - win - loss, rate: win + loss ? (win / (win + loss) * 100).toFixed(1) + '%' : 'Недостаточно данных' }
})
function note(s: string){log.value.unshift(s)}
async function saveManually(){ try { const path = await saveMatches(matches.value); if (path) saved.value = path } catch (error) { status.value = 'Ошибка сохранения: ' + String(error); note(status.value) } }
async function review(frame: Capture,reason: string){const path=await invoke<string>('save_review',{image:frame.image,name:`review-${Date.now()}`}); note(`${reason} Кадр: ${path}`)}
async function scan(){
 if(!norm(label.value)) { status.value='Укажите тип игры';return }
 if(dateFrom.value && dateTo.value && dateFrom.value > dateTo.value) { status.value='Начальная дата не может быть позже конечной.'; return }
 running.value=true; matches.value=[]; log.value=[]; saved.value=''; status.value='Через 5 секунд начнётся захват. Перейдите в Dota 2 и откройте начало истории.'
 await delay(5000)
 let previous: MatchRow[] | null = null, unchanged=0, recoveries=0
 let lastDate: string | null = null, reachedStart = false
 try {
  while(running.value){
   let frame=await invoke<Capture>('capture'), screen=parseScreen(frame), rows=screen.rows
   if(rows.some(r=>!r.valid)) {await review(frame,'Не удалось надёжно прочитать строку.'); throw Error('Неполный проход: строка не распознана целиком.')}
   let start=0
   if(previous){
    if(isEqual(rows.map(r=>r.key), previous.map(r=>r.key))){
      if(++unchanged>=3) throw Error('Дальнейшая прокрутка не подтверждена. Проверьте фокус окна и нижнюю границу списка.')
      await delay(1800); await invoke('scroll',{x:screen.x,y:screen.y,amount:-120}); await delay(1500); continue
    }
    unchanged=0; const n=overlap(previous,rows)
    if(n===null){
      await review(frame,'Перекрытие строк не подтверждено.')
      if(++recoveries>4) throw Error('Неполный проход: восстановить перекрытие не удалось.')
      await invoke('scroll',{x:screen.x,y:screen.y,amount:120}); await delay(1500); continue
    }
    recoveries=0; start=n
   }
   for(const row of rows.slice(start)){
    const date = parseMatchDate(row.date)
    if (!date) { await review(frame, 'Дата требует проверки.'); throw Error('Неполный проход: дата не распознана однозначно.') }
    if (lastDate && date > lastDate) { await review(frame, 'Нарушен порядок дат.'); throw Error('Неполный проход: порядок дат нарушен.') }
    lastDate = date
    if (dateFrom.value && date < dateFrom.value) { reachedStart = true; break }
    if (dateTo.value && date > dateTo.value) continue
    if(!row.type){await review(frame,'Тип игры не распознан.'); throw Error('Неполный проход: тип игры не распознан.')}
    if(norm(row.type)===norm(label.value)) {
      if(row.result==='Проверить') {await review(frame,'Результат требует проверки.'); row.review='Результат требует проверки';row.result='Неизвестно'}
      matches.value.push(row)
    }
   }
   if (reachedStart) { status.value='Достигнута начальная дата: сканирование выбранного периода завершено.'; break }
   previous=rows; status.value=`Найдено: ${matches.value.length}. Проверяю следующие строки…`
   await invoke('scroll',{x:screen.x,y:screen.y,amount:-120*clamp(Number(steps.value)||1, 1, 6)}); await delay(1800)
  }
  if (!reachedStart) status.value='Остановлено пользователем. Проход неполный.'
 } catch(e){ status.value=e instanceof Error ? e.message : String(e); note(status.value) }
 running.value=false
}
function stop(){running.value=false}
return { label, matches, status, running, log, saved, steps, dateFrom, dateTo, stats, save: saveManually, scan, stop }
}
