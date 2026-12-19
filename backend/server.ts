import type {Database} from 'bun:sqlite'
import {openDB} from './db'
import {Problem,ensure,str,int,cents,now} from './common'
import {menu,saveItem,place,order} from './shop'
import {aiQuota,compose,deepseek,outbound,suggest,type Model} from './ai'
import {addReview,safeReply,review} from './review_engine'
import {join,member,permission,unsubscribe,remind,redeem,stats} from './member_engine'
import {realpathSync} from 'node:fs'
import {resolve} from 'node:path'

const headers={
  'Content-Security-Policy':"default-src 'self'; connect-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  get 'X-Outbound-Requests'(){return String(outbound)},'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'
}
const json=(data:any,status=200)=>Response.json({ok:status<400,...data},{status,headers})
const frontend=resolve(import.meta.dir,'../frontend')
async function page(path:string){
  const pages=new Map([['/','index.html'],['/m','mobile.html'],['/kitchen','kitchen.html']])
  const file=pages.get(path)??(/^\/assets\/(?:[\w-]+\/)*[\w.-]+\.(css|js|mjs|png|svg|webp|avif|jpe?g|ico|woff2?|ttf|gif|mp3|wav|json)$/i.test(path)?path.slice(1):null)
  if(file){
    const target=resolve(frontend,file)
    const data=Bun.file(target)
    if(await data.exists() && realpathSync(target)===target){
      if(file.endsWith('.mp3')) return new Response(data,{headers:{...headers,'Content-Type':'audio/mpeg','Cache-Control':'public, max-age=3600'}})
      if(!file.endsWith('.html')) return new Response(data,{headers})
      // Allow the theme bootstrap in trusted static documents only.
      const nonce=crypto.randomUUID()
      const html=(await data.text()).replaceAll('<script>', '<script nonce="'+nonce+'">')
      const csp=headers['Content-Security-Policy'].replace("script-src 'self'", "script-src 'self' 'nonce-"+nonce+"'")
      return new Response(html,{headers:{...headers,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':csp}})
    }
  }
  return json({error:'页面不存在'},404)
}
function api(db:Database,method:string,url:URL,b:any,generated?:Awaited<ReturnType<typeof compose>>){
  const path=url.pathname.slice(4),q=url.searchParams
  const get=method==='GET',post=method==='POST',patch=method==='PATCH'
  const all=(sql:string,...args:any[]):any[]=>db.query(sql).all(...args)
  const one=(sql:string,...args:any[]):any=>db.query(sql).get(...args)
  const id=Number(path.split('/')[2])
  if(get&&path==='/health') return {service:'t03-taoxianju-shop',version:'1.0.4',ai_engine:process.env.DEEPSEEK_API_KEY?'deepseek+local-fallback':'local-offline',outbound_requests:outbound,db_ok:true,
    counts:one('SELECT (SELECT count(*) FROM menu_items) menu,(SELECT count(*) FROM orders) orders,(SELECT count(*) FROM reviews) reviews,(SELECT count(*) FROM members) members')}
  if(get&&path==='/overview'){
    const s=stats(db)
    const today=one(`SELECT count(*) today_orders,coalesce(sum(total_cents),0)/100.0 today_revenue_yuan FROM orders WHERE date(created_at,'+8 hours')=date('now','+8 hours')`)
    const pending_orders=one("SELECT count(*) n FROM orders WHERE status IN ('pending','preparing')").n
    const unread_negative_count=one("SELECT count(*) n FROM reviews WHERE sentiment='negative' AND status!='published'").n
    const overview={...today,...s,pending_orders,unread_negative_count,today_order_count:today.today_orders,pending_order_count:pending_orders,redeemed_coupons:s.total_coupons_redeemed}
    return {...overview,overview}
  }
  if(get&&path==='/menu') return {items:menu(db,q.get('available_only')==='1')}
  if(post&&path==='/menu') return {item:saveItem(db,b)}
  if(patch&&/^\/menu\/\d+$/.test(path)) return {item:saveItem(db,b,int(id))}
  if(post&&path==='/orders') return {order:place(db,b)}
  if(get&&path==='/orders') return {orders:all('SELECT id FROM orders WHERE (? IS NULL OR status=?) ORDER BY id DESC',q.get('status'),q.get('status')).map(r=>order(db,r.id))}
  if(patch&&/^\/orders\/\d+\/status$/.test(path)){
    const current=order(db,id),states=['pending','preparing','ready','completed']
    ensure(states.indexOf(b.status)>0,'订单状态无效')
    ensure(states.indexOf(b.status)>=states.indexOf(current.status),'不能回退出餐状态',409)
    db.run('UPDATE orders SET status=? WHERE id=?',[b.status,id])
    return {order:order(db,id)}
  }
  const getReview=(rid:number)=>review(one('SELECT * FROM reviews WHERE id=?',rid))
  if(get&&path==='/reviews'){
    const rows=all('SELECT * FROM reviews ORDER BY id DESC').map(review)
    const stats={total:rows.length,positive:rows.filter(r=>r.sentiment==='positive').length,negative:rows.filter(r=>r.sentiment==='negative').length,
      neutral:rows.filter(r=>r.sentiment==='neutral').length,unread_negative_count:rows.filter(r=>r.alert_urgent).length,published_count:rows.filter(r=>r.status==='published').length}
    return {stats,reviews:rows.filter(r=>['sentiment','status'].every(k=>!q.get(k)||r[k]===q.get(k)))}
  }
  if(post&&path==='/reviews/import'){
    ensure(Array.isArray(b.reviews)&&b.reviews.length&&b.reviews.length<=500,'请导入 1 至 500 条评价')
    const reviews=b.reviews.map((r:any)=>getReview(addReview(db,r)))
    return {reviews,imported:reviews.length,imported_count:reviews.length,urgent_count:reviews.filter((r:any)=>r.alert_urgent).length}
  }
  if(post&&/^\/reviews\/\d+\/(generate-draft|publish)$/.test(path)){
    const r=getReview(id)
    if(path.endsWith('/publish')){
      ensure(b.operator_confirmed===true,'请店主人工确认后再发布')
      const reply=safeReply(b.reply_text,r.customer_alias)
      ensure(r.status!=='published','已发布',409)
      db.run("UPDATE reviews SET published_reply=?,status='published',published_at=? WHERE id=?",[reply,now(),id])
    } else {
      ensure(r.status!=='published','已发布',409)
      db.run("UPDATE reviews SET draft_reply=?,status='draft' WHERE id=?",[generated!.reply,id])
    }
    const updated=getReview(id)
    return {engine:generated?.engine,review:updated,draft_reply:updated.draft_reply,published_reply:updated.published_reply}
  }
  if(get&&path==='/members'){
    const summary=stats(db)
    return {summary,stats:summary,members:all('SELECT id FROM members ORDER BY id DESC').map(r=>member(db,r.id))}
  }
  if(post&&path==='/members/join'){
    const m=join(db,b)
    return {member:m,coupons:m.coupons}
  }
  if(get&&/^\/members\/\d+$/.test(path)){
    const m=member(db,id)
    const points_ledger=all('SELECT * FROM points_ledger WHERE member_id=? ORDER BY id DESC',id)
    return {member:m,coupons:m.coupons,points_ledger,ledger:points_ledger,orders:all('SELECT id FROM orders WHERE member_id=? ORDER BY id DESC',id).map(r=>order(db,r.id))}
  }
  if(post&&/^\/members\/\d+\/unsubscribe$/.test(path)) return {member:unsubscribe(db,id)}
  if(post&&/^\/members\/\d+\/consent$/.test(path)){
    ensure(member(db,id).status==='active','会员已退订',403)
    const {consent,channel}=permission(b)
    db.run('UPDATE members SET marketing_consent=?,channel=? WHERE id=?',[consent,channel,id])
    return {member:member(db,id)}
  }
  if(post&&/^\/members\/\d+\/coupons\/\d+\/redeem$/.test(path)){
    ensure(member(db,id).status==='active','会员已退订',403)
    const cid=Number(path.split('/')[4])
    const amount=b.subtotal_yuan??b.amount_yuan
    const discount=redeem(db,id,cid,amount!=null?cents(amount):b.subtotal_cents!=null?int(b.subtotal_cents,0):undefined)
    const m=member(db,id)
    return {member:m,coupon:m.coupons.find((c:any)=>c.id===cid),discount_yuan:discount/100}
  }
  if(post&&path==='/members/reminders/send') return remind(db,b)
  if(get&&path==='/members/reminders/logs') return {logs:all('SELECT l.*,m.nickname FROM reminder_logs l JOIN members m ON m.id=l.member_id ORDER BY l.id DESC')}
  throw new Problem('接口不存在',404)
}
function sameOrigin(req:Request,url:URL){
  const h=req.headers
  const host=(h.get('x-forwarded-host')||h.get('host')||url.host).split(',')[0].trim()
  const forwarded=h.get('x-forwarded-proto')
  const proto=(forwarded||url.protocol.slice(0,-1)).split(',')[0].trim()
  const expected=proto+'://'+host
  const allowed=(value:string)=>value===expected||(!forwarded&&host===url.host&&value===url.origin)
  if(h.has('origin')&&!allowed(h.get('origin')!)) return false
  if(h.has('referer')){
    try{return allowed(new URL(h.get('referer')!).origin)}catch{return false}
  }
  return true
}
export function handler(db:Database,model:Model|undefined=process.env.DEEPSEEK_API_KEY?deepseek:undefined){
  const reserve=aiQuota()
  const run=db.transaction((method:string,url:URL,b:any,generated?:Awaited<ReturnType<typeof compose>>)=>api(db,method,url,b,generated))
  return async (req:Request,server?:Pick<Bun.Server<any>,'requestIP'>)=>{
    try{
      const url=new URL(req.url)
      if(!url.pathname.startsWith('/api/')) return await page(url.pathname)
      if(req.method==='GET') return json(run.deferred(req.method,url,{}))
      ensure(sameOrigin(req,url),'仅允许同源操作',403)
      const text=await req.text()
      const body=text?JSON.parse(text):{}
      ensure(body&&typeof body==='object'&&!Array.isArray(body))
      const allow=()=>reserve(req.headers.get('X-Forwarded-For')?.split(',')[0].trim()
        ||req.headers.get('X-Real-IP')?.trim()||server?.requestIP(req)?.address||'unknown')
      // Never hold a SQLite transaction while waiting for an external service.
      if(req.method==='POST'&&url.pathname==='/api/assistant/recommend') return json(await suggest(db,body,model,allow))
      const match=url.pathname.match(/^\/api\/reviews\/(\d+)\/generate-draft$/)
      let generated
      if(req.method==='POST'&&match){
        const r=review(db.query('SELECT * FROM reviews WHERE id=?').get(Number(match[1])))
        ensure(r.status!=='published','已发布',409)
        generated=await compose(r,body.tone,model,allow)
      }
      const result:any=run.immediate(req.method,url,body,generated)
      // Commit the denial audit before returning HTTP 403.
      if(body.member_ids?.length===1&&result.blocked_count===1) return json({...result,error:'未授权或已退订',blocked_reason:result.blocked[0].blocked_reason},403)
      return json(result)
    }catch(e){
      if(e instanceof Problem) return json({error:e.message,...e.details},e.status)
      if(e instanceof SyntaxError||e instanceof TypeError) return json({error:'请求内容格式有误'},400)
      if(String(e).includes('UNIQUE constraint failed')) return json({error:'记录已存在'},409)
      console.error(e)
      return json({error:'本地服务异常'},500)
    }
  }
}
if(import.meta.main){
  const db=openDB(process.env.DB_PATH||'data/taoxianju.db')
  const server=Bun.serve({hostname:process.env.HOST||'127.0.0.1',port:Number(process.env.PORT||8750),fetch:handler(db),maxRequestBodySize:4*1024*1024,development:false})
  for(const path of ['/','/m','/kitchen']) console.log(new URL(path,server.url).href)
}
