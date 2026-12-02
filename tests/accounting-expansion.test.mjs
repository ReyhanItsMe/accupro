import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { balanceSheet, incomeStatement, cashSummary, monthlySeries } from '../src/utils/reporting.js'

const entry = (id, date, description, lines, kind='') => ({id,date,description,lines:lines.map(([accountCode, debit, credit]) => ({accountCode,accountName:accountCode,debit,credit})),kind})
const sample = [
 entry('1','2026-01-01','Capital',[['1101',1000,0],['3101',0,1000]]),
 entry('2','2026-01-05','Revenue',[['1101',400,0],['4101',0,400]]),
 entry('3','2026-01-06','Expense',[['5101',100,0],['1101',0,100]]),
 entry('4','2026-01-31','Close',[['4101',400,0],['5101',0,100],['3101',0,300]],'CLOSING'),
]

test('akun numerik Go terklasifikasi, laba rugi tidak hilang setelah penutupan', () => {
 assert.equal(cashSummary(sample).total,1300)
 assert.equal(incomeStatement(sample).labaBersih,300)
 const sheet=balanceSheet(sample)
 assert.equal(sheet.totalAset,1300)
 assert.equal(sheet.totalEkuitas,1300)
 assert.equal(sheet.balanced,true)
 assert.equal(monthlySeries(sample,1)[0].pemasukan,400)
})

test('rute modul akuntansi tersedia dan halaman kasir menyatakan Coming Soon', () => {
 const app=readFileSync(new URL('../src/App.jsx',import.meta.url),'utf8')
 for(const path of ['receivable','payable','assets','inventory','banking','payroll','reports/equity-changes','reports/trial-balance','reports/budget','shop']) assert.ok(app.includes(`path="${path}"`))
 const shop=readFileSync(new URL('../src/pages/tools/ShopComingSoonPage.jsx',import.meta.url),'utf8')
 assert.match(shop,/COMING SOON/)
 assert.match(shop,/Kasir AccuPro segera hadir/)
 assert.doesNotMatch(shop,/placeholder|error/i)
})
