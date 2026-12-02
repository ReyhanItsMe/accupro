/** Accounting bridge: UUID/SQL models to the existing journal UI shape. */
import { callBackend, isRealBackend } from './tauriBridge.js'
import { mockAccounts, mockJournals } from './mockData.js'

export const SIMULATED_DELAY_MS = 400
const LOCAL_KEY = 'accupro.journals.local'
const legacy = { '1-1000':'1101','1-1100':'1102','1-1200':'1201','1-1300':'1301','2-1000':'2101','3-1000':'3101','4-1000':'4101','5-1000':'5101','5-2000':'5103','5-3000':'5104' }
const categories = { ASSET:'Aset', LIABILITY:'Kewajiban', EQUITY:'Ekuitas', REVENUE:'Pendapatan', EXPENSE:'Beban' }
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
function localJournals() { try { const result=JSON.parse(localStorage.getItem(LOCAL_KEY) ?? '[]');return Array.isArray(result)?result:[] } catch { return [] } }
const toAccount = row => ({ id:row.id,code:row.code,name:row.name,type:categories[row.category] ?? row.category,normalBalance:row.normal_balance.toLowerCase() })
const toJournal = row => ({ id:row.reference_no,backendId:row.id,referenceNo:row.reference_no,date:row.transaction_date,description:row.description,kind:row.kind||'',lines:row.entries.map(e => ({ accountCode:e.account_code,accountName:e.account_name,debit:e.debit,credit:e.credit })) })

export const journalService = {
  async listAccounts() {
    if (!isRealBackend()) return mockAccounts
    return (await callBackend('get_accounts')).map(toAccount)
  },
  async listJournals() {
    if (!isRealBackend()) { await wait(SIMULATED_DELAY_MS);return [...mockJournals,...localJournals()].sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id)) }
    const result = []
    for (let offset=0; offset<=100000; offset+=500) {
      const page = await callBackend('get_journals',{ limit:500,offset })
      result.push(...page.map(toJournal))
      if (page.length < 500) return result
    }
    throw new Error('Terlalu banyak jurnal untuk laporan ini; ekspor atau arsipkan data terlebih dahulu.')
  },
  async createJournal(input) {
    if (!isRealBackend()) {
      await wait(SIMULATED_DELAY_MS)
      const journal={id:`JRN-${input.date.replaceAll('-','')}-${Date.now().toString(36).toUpperCase()}`,date:input.date,description:input.description.trim(),lines:input.lines.map(({accountCode,accountName,debit,credit})=>({accountCode,accountName,debit:Math.round(debit||0),credit:Math.round(credit||0)}))}
      localStorage.setItem(LOCAL_KEY,JSON.stringify([journal,...localJournals()]))
      return journal
    }
    const accounts=await callBackend('get_accounts')
    const byCode=new Map(accounts.map(account=>[account.code,account.id]))
    const entries=input.lines.map(line=>{
      const account_id=byCode.get(legacy[line.accountCode] ?? line.accountCode)
      if(!account_id) throw new Error(`Akun ${line.accountCode} belum ditemukan. Tambahkan akun tersebut terlebih dahulu.`)
      return {account_id,debit:line.debit,credit:line.credit,memo:null}
    })
    return toJournal(await callBackend('create_journal',{ transaction_date:input.date,description:input.description,entries }))
  },
}
