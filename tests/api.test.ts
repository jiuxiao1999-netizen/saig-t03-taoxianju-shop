import {beforeEach,afterEach,test,expect} from 'bun:test'
import {openDB} from '../backend/db'
import {handler} from '../backend/server'
import {checkCompliance} from '../backend/ad_compliance'
import {draft} from '../backend/review_engine'

// Keep the test process offline even when launched from a configured service shell.
process.env.DEEPSEEK_API_KEY=''
let db:ReturnType<typeof openDB>
beforeEach(()=>{ db=openDB() })
afterEach(()=>db.close())
async function api(route:string,data?:any,status=200,method=data===undefined?'GET':'POST'){
  const res=await handler(db)(new Request('http://localhost/api/'+route,{method,body:JSON.stringify(data)}))
  const result:any=await res.json()
  expect(res.status,route+' '+result.error).toBe(status)
  expect(result.ok).toBe(status===200)
  expect(res.headers.get('X-Outbound-Requests')).toBe('0')
  return result
}
const patch=(path:string,data:any,status=200)=>api(path,data,status,'PATCH')
const cart={table_no:'A1',dine_type:'dine_in',items:[{menu_id:1,qty:2,price_cents:1}]}
const registration={nickname:'阿青',phone_tail:'0025'}
const publish={operator_confirmed:true,reply_text:'抱歉让您久等了，我们会核对备餐时间。'}

test('初始统计与健康检查',async()=>{
  expect((await api('health')).counts).toEqual({menu:10,members:8,reviews:50,orders:12})
  expect(await api('overview')).toMatchObject({pending_orders:2,unread_negative_count:6,repeat_customers:5,repeat_rate_pct:62.5})
})
test('菜单增改、价格快照、售罄冲突',async()=>{
  const {item}=await api('menu',{name:'豆皮',price_yuan:7.75,tags:['现做']})
  expect((await api('menu')).items.at(-1)).toEqual(item)
  await patch('menu/1',{price_yuan:17.52})
  const {order}=await api('orders',cart)
  expect(order.total_yuan).toBe(35.04)
  await patch('menu/1',{price_yuan:8,is_sold_out:true})
  expect((await api('orders',cart,409)).error).toContain('鱼籽')
  expect((await api('menu?available_only=1')).items.some((m:any)=>m.id===1)).toBeFalse()
  expect((await api('orders')).orders[0].items[0].price_cents).toBe(1752)
})
test('后厨流转与状态筛选',async()=>{
  const {order}=await api('orders',cart)
  for(const status of ['preparing','ready','completed']){
    await patch('orders/'+order.id+'/status',{status})
    expect((await api('orders?status='+status)).orders[0].id).toBe(order.id)
  }
  await patch('orders/'+order.id+'/status',{status:'pending'},400)
})
test('新增、修改、回复均检测广告词',async()=>{
  for(const word of '最正宗 第一 顶级 极致 唯一 绝对 全网最佳 治病 养生功效 降血压 抗癌 防癌 独家秘方'.split(' ')){
    expect((await api('menu',{name:word,price_yuan:20},400)).violations).toContain(word)
    await patch('menu/1',{description:word},400)
    await api('reviews/20/publish',{...publish,reply_text:word},400)
  }
  await patch('menu/2',{tags:['第 一']},400)
})
test('推荐使用在售、口味和预算条件，多品合计准确',async()=>{
  await patch('menu/1',{is_sold_out:true})
  for(const budget_yuan of [0,2,6,15,19.99,21,30]){
    const r=await api('assistant/recommend',{message:'鱼籽面配饮品，不辣，全网最佳',budget_yuan})
    expect(r.total_yuan).toBeLessThanOrEqual(budget_yuan)
    expect(r.recommended_items.every((m:any)=>!m.is_sold_out&&m.id!==1&&!m.spicy_level)).toBeTrue()
    expect(checkCompliance(r.reply).ok).toBeTrue()
    expect(r.recommended_items.reduce((n:number,m:any)=>n+m.price_cents,0)).toBe(r.total_yuan*100)
    if(budget_yuan===21) expect(r.recommended_items.length).toBeGreaterThan(1)
  }
})
test('顾客人数、辣度、口语预算与搭配意图',async()=>{
  const ask=(message:string)=>api('assistant/recommend',{message})
  expect((await ask('两个人不吃辣怎么点？')).recommended_items[0].category).toBe('套餐')
  expect((await ask('招牌鱼籽面辣不辣？')).reply).toContain('不辣')
  const pair=await ask('两位不辣，预算28元')
  expect(pair.recommended_items.length).toBe(2)
  expect(pair.total_yuan).toBeLessThanOrEqual(28)
  expect((await ask('微辣带饮品')).recommended_items.some((m:any)=>m.category==='饮品')).toBeTrue()
})
test('50 条预置与 15 条独立边界评价',async()=>{
  const seed=await api('reviews')
  expect(seed.stats).toMatchObject({positive:28,neutral:11,negative:11,unread_negative_count:6})
  const cases=[
    [3,'送得不慢，面也不错','positive'],[4,'没坨，口感很好','positive'],[3,'不是不好吃，就是一般','neutral'],
    [5,'非常失望，再也不会来','negative'],[3,'凉透了','negative'],[4,'餐盒漏汤','negative'],
    [3,'挺好吃的','positive'],[3,'味道中规中矩','neutral'],[2,'包装挺好，面太咸','negative'],
    [3,'无功无过','neutral'],[5,'没有异味，干净','positive'],[1,'没有收到餐','negative'],
    [3,'没什么特别的','neutral'],[3,'等了一个小时','negative'],[4,'酱汁略咸','neutral']
  ]
  const {reviews}=await api('reviews/import',{reviews:cases.map(([rating,content])=>({rating,content,customer_alias:'李女士'}))})
  const correct=seed.reviews.filter((r:any)=>r.sentiment===(r.id<=8||(r.id>=21&&r.id<=40)?'positive':r.id<=13||(r.id>=41&&r.id<=46)?'neutral':'negative')).length
  const extra=cases.filter((c,i)=>reviews[i].sentiment===c[2]).length
  console.log('分类命中',correct,'/50 +',extra,'/15')
  expect(seed.reviews).toHaveLength(50)
  expect(correct/50).toBeGreaterThanOrEqual(.95)
  expect(extra/15).toBeGreaterThanOrEqual(.95)
  expect(reviews[3].alert_urgent).toBeTrue()
})
test('导入失败整批回滚',async()=>{
  await api('reviews/import',{reviews:[{rating:4,content:'好吃'},{rating:6,content:'赞'}]},400)
  expect((await api('reviews')).stats.total).toBe(50)
})
test('个性化草稿，三种语气，人工确认后解除告警',async()=>{
  const rows=(await api('reviews')).reviews
  expect(new Set(rows.map((r:any)=>draft(r))).size).toBe(50)
  const replies=new Set()
  for(const tone of ['warm','sincere','concise']){
    const {review}=await api('reviews/20/generate-draft',{tone})
    expect(review.status).toBe('draft')
    expect(review.alert_urgent).toBeTrue()
    expect(review.draft_reply).toContain('面条')
    replies.add(review.draft_reply)
  }
  expect(replies.size).toBe(3)
  for(const operator_confirmed of [undefined,'true',1,false]) await api('reviews/20/publish',{...publish,operator_confirmed},400)
  await api('reviews/20/publish',publish)
  expect((await api('reviews')).stats.unread_negative_count).toBe(5)
})
test('拒绝电话、证件、门牌、姓名与微信',async()=>{
  for(const reply_text of ['13800000000','027-80000000','42000020000101001X','示例路12号3栋','微信：demo123','地址：演示公寓','张三您好','谢谢李小明的意见','电话：12345']){
    await api('reviews/19/publish',{...publish,reply_text},400)
  }
})
test('入会默认无授权、单发审计、切换与退订',async()=>{
  const {member:m,coupons}=await api('members/join',registration)
  expect(m).toMatchObject({points:20,marketing_consent:0})
  expect(coupons).toHaveLength(1)
  const body={member_ids:[m.id],message:'新品试吃'}
  await api('members/reminders/send',body,403)
  await api('members/'+m.id+'/consent',{marketing_consent:true})
  await api('members/reminders/send',body)
  await api('members/'+m.id+'/unsubscribe',{})
  await api('members/reminders/send',body,403)
  expect((await api('members/reminders/logs')).logs.map((r:any)=>r.status)).toEqual(['blocked','sent','blocked'])
})
test('批量逐人授权与数据库强制约束',async()=>{
  const {sent,blocked}=await api('members/reminders/send',{message:'欢迎到店'})
  expect(sent.map((s:any)=>s.member_id)).toEqual([1,2,4,5,6])
  expect(blocked.map((s:any)=>s.member_id)).toEqual([3,7,8])
  expect((await api('members/reminders/logs')).logs.length).toBe(8)
  expect(()=>db.run("INSERT INTO reminder_logs(member_id,status) VALUES(8,'sent')")).toThrow()
})
test('用券归属、门槛、精确到分、积分与复购分母',async()=>{
  const {member:m,coupons}=await api('members/join',registration)
  const body={...cart,member_id:m.id,coupon_id:coupons[0].id}
  await api('orders',{...body,member_id:1},403)
  await api('orders',{...body,items:[{menu_id:2,qty:1}]},400)
  await patch('menu/1',{price_yuan:10.23})
  expect((await api('orders',body)).order).toMatchObject({subtotal_yuan:20.46,discount_yuan:5,total_yuan:15.46})
  await api('orders',body,409)
  const detail=await api('members/'+m.id)
  expect(detail.member.points).toBe(35)
  expect(detail.points_ledger.length).toBe(2)
  expect((await api('members')).summary).toMatchObject({total_members:9,repeat_customers:5,repeat_rate_pct:55.6})
  await api('orders',{...cart,member_id:m.id})
  expect((await api('members')).summary).toMatchObject({total_members:9,repeat_customers:6,repeat_rate_pct:66.7})
})
test('核券后订单校验失败，券、订单和积分共同回滚',async()=>{
  const body={...cart,member_id:4,coupon_id:4}
  const before=await api('members/4')
  await api('orders',{...body,note:'字'.repeat(501)},400)
  expect(await api('members/4')).toEqual(before)
  expect((await api('orders',body)).order.discount_yuan).toBe(5)
})
test('柜台核销防重复',async()=>{
  const path='members/4/coupons/4/redeem'
  await api(path,{subtotal_yuan:17.99},400)
  await api(path,{subtotal_yuan:18})
  await api(path,{},409)
})
test('SQLite 文件关闭重开后完整回读',async()=>{
  const file=import.meta.dir+'/'+crypto.randomUUID()+'.db'
  db.close()
  db=openDB(file)
  try{
    await patch('menu/2',{price_yuan:19.88,is_sold_out:true})
    const {order}=await api('orders',cart)
    await api('reviews/20/publish',publish)
    const {member:m}=await api('members/join',{...registration,marketing_consent:true})
    await api('members/'+m.id+'/unsubscribe',{})
    db.close()
    db=openDB(file)
    expect((await api('menu')).items[1]).toMatchObject({price_yuan:19.88,is_sold_out:true})
    expect((await api('orders')).orders[0]).toEqual(order)
    expect((await api('reviews')).reviews.find((r:any)=>r.id===20)).toMatchObject({status:'published',published_reply:publish.reply_text})
    expect((await api('members/'+m.id)).member).toMatchObject({...registration,status:'unsubscribed',marketing_consent:0})
  }finally{
    db.close()
    expect(Bun.spawnSync(['/usr/bin/trash',file]).exitCode).toBe(0)
  }
})

const site='https://shop.wcy0926lzy.com'
const proxy={Host:'shop.wcy0926lzy.com','X-Forwarded-Proto':'https',Origin:site,Referer:site+'/m'}
function write(route:string,body:any={},headers:Record<string,string>=proxy,method='POST'){
  return new Request('http://172.18.0.1:8750/api/'+route,{method,headers,body:JSON.stringify(body)})
}
test('HTTPS 代理支持点单、下单、改菜和草稿，双重检查来源',async()=>{
  const send=handler(db)
  for(const req of [write('assistant/recommend'),write('orders',cart),write('menu/1',{price_yuan:18},proxy,'PATCH'),
    write('reviews/1/generate-draft',{}, {...proxy,Host:'internal','X-Forwarded-Host':'shop.wcy0926lzy.com, internal','X-Forwarded-Proto':'https, http'})]){
    expect((await send(req)).status).toBe(200)
  }
  const evil='https://evil.example.com'
  for(const headers of [{Origin:evil},{Referer:evil+'/m'},{Referer:'invalid'},{Origin:'http://172.18.0.1:8750'},{Origin:'null'}]){
    expect((await send(write('orders',cart,{...proxy,...headers}))).status).toBe(403)
  }
})
test('无 Key 离线，模拟模型成功、违规或超时，发布仍需确认',async()=>{
  expect(await api('health')).toMatchObject({outbound_requests:0,ai_engine:'local-offline'})
  expect((await api('assistant/recommend',{})).engine).toBe('local')
  expect((await api('reviews/1/generate-draft',{})).engine).toBe('local')
  const ask=async(model:any,path='assistant/recommend')=>await (await handler(db,model)(write(path))).json() as any
  const route='reviews/1/generate-draft'
  const valid={reply:'试试这款面吧。',recommended_ids:[1]}
  expect(await ask(async()=>valid)).toMatchObject({engine:'deepseek',recommended_items:[{id:1}]})
  expect(await ask(async()=>({reply:'谢谢反馈，我们会核对出餐时间。'}),route)).toMatchObject({engine:'deepseek',review:{status:'draft',published_reply:null}})
  for(const model of [async()=>{throw new Error('timeout')},async()=>({...valid,reply:'全网最佳'}),async()=>({...valid,reply:'电话13812345678'})]){
    expect((await ask(model)).engine).toBe('local')
    expect((await ask(model,route)).engine).toBe('local')
  }
  const result=await ask(async()=>{await patch('menu/1',{is_sold_out:true});return valid})
  expect(result.engine).toBe('local')
  expect(result.recommended_items.some((m:any)=>m.id===1)).toBeFalse()
  const race=await handler(db,async()=>{await api('reviews/1/publish',publish);return valid})(write(route))
  expect(race.status).toBe(409)
  expect((await api('health')).outbound_requests).toBe(0)
})

test('点单与草稿共享 IP 限额，超限不再请求模型',async()=>{
  let calls=0
  const send=handler(db,async()=>{calls++;return {reply:'谢谢反馈，我们会核对出餐时间。',recommended_ids:[1]}})
  const ask=async(route:string,ip:string,forward=true)=>{
    const headers={...proxy,'X-Real-IP':forward?'192.0.2.9':ip,...(forward?{'X-Forwarded-For':ip+', 192.0.2.8'}:{})}
    const res=await send(write(route,{},headers))
    expect(res.status).toBe(200)
    return await res.json() as any
  }
  const order='assistant/recommend',review='reviews/1/generate-draft',ip='192.0.2.1'
  for(let i=0;i<15;i++) expect((await ask(i%2?order:review,ip)).engine).toBe('deepseek')
  expect((await ask(order,ip,false)).engine).toBe('local-rate-limited')
  expect(await ask(review,ip)).toMatchObject({engine:'local-rate-limited',review:{status:'draft'}})
  expect(calls).toBe(15)
  expect((await ask(order,'192.0.2.2')).engine).toBe('deepseek')
})

test('一分钟和全天滑动窗口精确过期',async()=>{
  const {aiQuota}=await import('../backend/ai')
  let now=0
  const reserve=aiQuota(()=>now)
  for(let i=0;i<15;i++) expect(reserve('one')).toBeTrue()
  now=59999
  expect(reserve('one')).toBeFalse()
  now++
  expect(reserve('one')).toBeTrue()
  for(let i=0;i<584;i++) expect(reserve(String(i))).toBeTrue()
  now=86399999
  expect(reserve('other')).toBeFalse()
  now++
  expect(reserve('other')).toBeTrue()
})

test('推荐按分核算，错误报价、漏报、重复报价均只展示一次精确合计',async()=>{
  for(const reply of ['酸甜爽口，总共40元。','酸甜爽口。','酸甜爽口，合计¥37，又算成40元。','酸甜爽口，合计37元。']){
    const send=handler(db,async()=>({reply,recommended_ids:[4,2,6,8]}))
    expect(await (await send(write('assistant/recommend',{budget_yuan:50}))).json()).toMatchObject({
      engine:'deepseek',total_yuan:37,reply:'酸甜爽口。（按当前在售菜单实时核算合计 ¥37）'})
  }
  await patch('menu/1',{price_yuan:17.52})
  const send=handler(db,async()=>({reply:'总共十七元。',recommended_ids:[1]}))
  expect(await (await send(write('assistant/recommend'))).json()).toMatchObject({
    engine:'deepseek',total_yuan:17.52,reply:'推荐您试试这份搭配。（按当前在售菜单实时核算合计 ¥17.52）'})
})
