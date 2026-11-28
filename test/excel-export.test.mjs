import {test} from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import {createMatchesWorkbook} from '../src/backend/excel-export.mjs';

test('Excel export preserves large IDs, UTC timestamps and unknown results', async () => {
  const bytes = await createMatchesWorkbook([
    {match_id:'18446744073709551615', start_time:1700000000, hero_id:109, duration:0, lobby_type:1, winner:false},
    {match_id:'42'}
  ]);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(bytes);
  const sheet = workbook.worksheets[0];
  assert.equal(sheet.getCell('A2').value, '18446744073709551615');
  assert.equal(sheet.getCell('B2').value, '2023-11-14T22:13:20.000Z');
  assert.equal(sheet.getCell('D2').value, 0);
  assert.equal(sheet.getCell('F2').value, 'loss');
  assert.equal(sheet.getCell('F3').value, 'unknown');
});
