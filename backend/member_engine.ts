import type {Database} from 'bun:sqlite'
import {ensure,int,str,now} from './common'
import {compliant} from './ad_compliance'
import {checkPrivacyLeak} from './review_engine'

export function member(db:Database,id:number){
  const m:any=db.query('SELECT *, (SELECT count(*) FROM orders WHERE member_id=members.id) order_count FROM members WHERE id=?').get(int(id))
  ensure(m,'会员不存在',404)
  const coupons=db.query('SELECT *, min_spend_cents/100.0 min_spend_yuan, discount_cents/100.0 discount_yuan FROM coupons WHERE member_id=?').all(id)
  return {...m,is_repeat:m.order_count>=2,coupons}
}
export function stats(db:Database) {
  return db.query(`WITH counts AS (SELECT m.*,count(o.id) n FROM members m LEFT JOIN orders o ON o.member_id=m.id GROUP BY m.id),
    totals AS (SELECT count(*) total_members,count(*) FILTER(WHERE status='active') active_members,
    count(*) FILTER(WHERE status='active' AND marketing_consent=1) consented_members,
    count(*) FILTER(WHERE n>=2) repeat_customers FROM counts),
    vouchers AS (SELECT count(*) total_coupons_issued,count(redeemed_at) total_coupons_redeemed FROM coupons)
    SELECT *,coalesce(round(100.0*repeat_customers/total_members,1),0) repeat_rate_pct,
    coalesce(round(100.0*total_coupons_redeemed/total_coupons_issued,1),0) redemption_rate_pct FROM totals,vouchers`).get() as any
}
export function permission(b:any) {
  ensure(typeof b.marketing_consent==='boolean','授权须明确选择')
  const channel=b.channel??'wechat'
  ensure(['wechat','sms','none'].includes(channel),'提醒渠道无效')
  const allowed=b.marketing_consent && channel!=='none'
  return {consent:Number(allowed),channel:allowed?channel:'none'}
}
export function credit(db:Database,id:number,points:number,order:number|null,time:string) {
  db.run('UPDATE members SET points=points+? WHERE id=?',[points,id])
  db.run('INSERT INTO points_ledger(member_id,order_id,points,reason,created_at) VALUES(?,?,?,?,?)',[id,order,points,order?'消费积分':'入会赠送',time])
}
export function join(db:Database,b:any,time=now()){
  const nickname=str(b.nickname,30),tail=str(b.phone_tail,4),birthday=b.birthday_mmdd||null
  ensure(!checkPrivacyLeak(nickname),'昵称请勿填写隐私信息')
  ensure(/^\d{4}$/.test(tail),'仅填写手机尾号四位')
  if(birthday){
    const match=str(birthday,5).match(/^(\d\d)-?(\d\d)$/)
    ensure(match && Number(match[1])>=1 && Number(match[1])<=12 && Number(match[2])>=1 && Number(match[2])<=new Date(2024,Number(match[1]),0).getDate(),'生日无效')
  }
  const {consent,channel}=permission({marketing_consent:false,...b})
  const id=Number(db.run('INSERT INTO members(nickname,phone_tail,birthday_mmdd,marketing_consent,channel,created_at) VALUES(?,?,?,?,?,?)',[nickname,tail,birthday,consent,channel,time]).lastInsertRowid)
  credit(db,id,20,null,time)
  db.run("INSERT INTO coupons(member_id,name,min_spend_cents,discount_cents,issued_at) VALUES(?,'生日欢迎券 · 满18减5元',1800,500,?)",[id,time])
  return member(db,id)
}
export function unsubscribe(db:Database,id:number){
  member(db,id)
  db.run("UPDATE members SET status='unsubscribed',marketing_consent=0,channel='none',unsubscribed_at=coalesce(unsubscribed_at,?) WHERE id=?",[now(),id])
  return member(db,id)
}
export function redeem(db:Database,id:number,cid:number,subtotal?:number,time=now()){
  const c:any=db.query('SELECT * FROM coupons WHERE id=? AND member_id=?').get(int(cid),int(id))
  ensure(c,'优惠券不属于该会员',403)
  ensure(c.status==='unused','优惠券已核销',409)
  if(subtotal!==undefined) ensure(subtotal>=c.min_spend_cents,'未达到优惠券使用门槛')
  ensure(db.run("UPDATE coupons SET status='redeemed',redeemed_at=? WHERE id=? AND status='unused'",[time,cid]).changes,'优惠券已核销',409)
  return c.discount_cents
}
// No transport. Both outcomes are recorded locally, including denied single requests.
export function remind(db:Database,b:any){
  const message=compliant(str(b.message)),title=compliant(str(b.campaign_title??'到店提醒',80))
  const targets=b.member_ids===undefined?db.query('SELECT id FROM members').all().map((m:any)=>m.id):b.member_ids
  ensure(Array.isArray(targets)&&targets.length,'请选择会员')
  const sent:any[]=[],blocked:any[]=[]
  for(const id of new Set(targets)){
    const m=member(db,int(id))
    const allowed=m.status==='active' && m.marketing_consent===1
    const status=allowed?'sent':'blocked',reason=allowed?null:'NO_CONSENT_OR_UNSUBSCRIBED'
    db.run('INSERT INTO reminder_logs(member_id,message,campaign_title,status,blocked_reason,channel,created_at) VALUES(?,?,?,?,?,?,?)',[m.id,message,title,status,reason,m.channel,now()])
    const item={member_id:m.id,nickname:m.nickname,status,blocked_reason:reason,channel:m.channel}
    if(allowed) sent.push(item)
    else blocked.push(item)
  }
  return {sent,blocked,sent_count:sent.length,blocked_count:blocked.length}
}
