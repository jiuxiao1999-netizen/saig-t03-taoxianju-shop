import assert from 'node:assert/strict'
import { constants, mkdtemp, open, readFile, realpath } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { homedir } from 'node:os'
import { execFileSync } from 'node:child_process'
import { parseArgs } from 'node:util'

const {values} = parseArgs({options:{check:{type:'boolean'},results:{type:'string'}}})
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const orders = [17,19,21]
const results = values.results && JSON.parse(await readFile(values.results,'utf8'))
const pending = new Map()
if (values.results) {
  assert.equal(Object.keys(results).length,15)
  for (const id of orders) for(let i=1;i<=5;i++){
    const key = id+'.'+i
    const value = results[key]
    assert(typeof value==='string' && value.trim() && !/[<>|&\r\n]/.test(value), 'Invalid metric '+key)
  }
}

async function source(file, count) {
  assert.equal(await realpath(file),file)
  let text = await readFile(file,'utf8')
  if (results) {
    const found = new Set()
    text = text.replace(/待测 (\d+\.\d) · [^|<\n]+/g,(_,key)=>{
      assert(Object.hasOwn(results,key))
      found.add(key)
      return results[key].trim()
    })
    assert.equal(found.size,count,'Check pending fields in '+file)
    pending.set(file,text)
  }
  assert(!text.includes(homedir()+'/'))
  return text
}

function verify(pdf){
  const raw = pdf.toString('latin1')
  assert(raw.startsWith('%PDF-') && raw.includes('%%EOF'))
  assert.equal(raw.match(/\/Type\s*\/Page\b/g)?.length,1,'Expected one page')
  assert.match(raw,/\/Count\s+1\b/)
  const box = /\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(raw)
  assert(box && Math.abs(box[1]-595.28)<2 && Math.abs(box[2]-841.89)<2,'Expected A4')
  assert(!raw.includes(homedir()+'/'))
}

const candidates = ['../node_modules/playwright-core/index.js'].map(p=>resolve(root,p))
const modulePath = process.env.PW_CORE_PATH || candidates.find(p=>existsSync(p))
assert(modulePath,'Set PW_CORE_PATH to playwright-core/index.js')
const pw = await import(pathToFileURL(resolve(modulePath)).href)
const chromium = pw.chromium ?? pw.default.chromium
const channel = existsSync(chromium.executablePath()) ? 'chromium' : 'chrome'
if(results) await source(resolve(root,'../README.md'),15)
const temp = await mkdtemp(resolve(root,'.print-'))
process.env.TMPDIR = temp
let browser
try {
  browser = await chromium.launch({channel,headless:true,
    env:{HOME:temp,TMPDIR:temp,CFFIXED_USER_HOME:temp,PATH:process.env.PATH,LANG:'zh_CN.UTF-8'},
    args:['--disable-background-networking','--disable-component-update','--disable-sync',
          '--host-resolver-rules=MAP * ~NOTFOUND']})
  console.log(channel,browser.version())
  const context = await browser.newContext({offline:true,javaScriptEnabled:false,serviceWorkers:'block',
    viewport:{width:794,height:1123}})
  const requests = []
  await context.route('**/*',r=>{requests.push(r.request().resourceType());return r.abort()})
  const page = await context.newPage()
  await page.emulateMedia({media:'print'})
  for(const id of orders){
    const base = resolve(root,'order-'+id,'ONE_PAGE_GUIDE')
    const html = await source(base+'.html',5)
    if(results) await source(base+'.md',5)
    assert(!/<(?:script|link|iframe|object|embed|base)\b|@import\b|url\s*\(|\b(?:src|href)\s*=|@font-face/i.test(html))
    await page.setContent(html)
    await page.evaluate(()=>document.fonts.ready)
    const height = await page.evaluate(()=>{
      const main=document.querySelector('main')
      const bounds=main.getBoundingClientRect()
      if (bounds.width>210*96/25.4+1 || [...main.querySelectorAll('*')].some(el=>{
        const b=el.getBoundingClientRect()
        return b.left<bounds.left-1 || b.right>bounds.right+1 || b.bottom>bounds.bottom+1 ||
          (el.clientWidth && el.scrollWidth>el.clientWidth+1) ||
          (el.clientHeight && el.scrollHeight>el.clientHeight+1)
      })) throw Error('Overflow')
      return bounds.height*25.4/96
    })
    assert(height<=297,'Order '+id+' height '+height+' mm')
    const pdf = await page.pdf({format:'A4',printBackground:true,displayHeaderFooter:false,scale:1})
    verify(pdf)
    assert.deepEqual(requests,[])
    pending.set(base+'.pdf',pdf)
    console.log({id,pages:1,size:'A4',heightMM:height.toFixed(1),bytes:pdf.length,external:requests.length})
  }
} finally {
  try {await browser?.close()} finally {execFileSync('/usr/bin/trash',[temp])}
}
if(!values.check) for(const [file,data] of pending){
  const dest=await open(file,constants.O_WRONLY|constants.O_CREAT|constants.O_TRUNC|constants.O_NOFOLLOW,0o644)
  try {await dest.writeFile(data)} finally {await dest.close()}
}
