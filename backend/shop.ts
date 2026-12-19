import type {Database} from 'bun:sqlite'
import {str,int,cents,ensure,now} from './common'
import {compliant} from './ad_compliance'
import {credit,redeem,member} from './member_engine'

export function menu(db:Database,available=false){
  return db.query('SELECT * FROM menu_items WHERE is_sold_out<=? ORDER BY sort_order,id').all(available?0:1).map((r:any)=>({...r,tags:JSON.parse(r.tags),price_yuan:r.price_cents/100,is_sold_out:!!r.is_sold_out}))
}
export function saveItem(db:Database,b:any,id?:number){
  const old=id?menu(db).find(m=>m.id===id):null
  ensure(!id||old,'菜品不存在',404)
  const item={category:'主食',description:'',tags:[],spicy_level:0,is_sold_out:false,sort_order:100,...old,...b}
  const price=b.price_yuan!==undefined?cents(b.price_yuan):int(b.price_cents??old?.price_cents,1,99999999)
  ensure(price>0,'价格须大于零')
  const tags=typeof item.tags==='string'?item.tags.split(/[,，、 ]+/).filter(Boolean):item.tags
  ensure(Array.isArray(tags)&&tags.length<=30,'标签格式不正确')
  ensure([0,1,false,true].includes(item.is_sold_out),'售罄状态无效')
  ensure(typeof item.description==='string'&&item.description.length<=1000,'描述无效')
  const fields=[compliant(str(item.name,60)),compliant(str(item.category,30)),price,compliant(item.description),
    JSON.stringify(tags.map(t=>compliant(str(t,40)))),int(item.spicy_level,0,5),Number(item.is_sold_out),int(item.sort_order,0),now()]
  if(id) db.run('UPDATE menu_items SET name=?,category=?,price_cents=?,description=?,tags=?,spicy_level=?,is_sold_out=?,sort_order=?,updated_at=? WHERE id=?',[...fields,id])
  else id=Number(db.run('INSERT INTO menu_items(name,category,price_cents,description,tags,spicy_level,is_sold_out,sort_order,updated_at) VALUES(?,?,?,?,?,?,?,?,?)',fields).lastInsertRowid)
  return menu(db).find(m=>m.id===id)
}
export function recommendationOptions(db:Database,b:any){
  const message=str(b.message??'推荐'), preference=message+' '+(b.spicy??'')
  const parsed=message.match(/(\d+(?:\.\d{1,2})?)\s*(?:块|元|以内|以下)/)??message.match(/预算\s*(\d+)/)
  const limit=cents(b.budget_yuan??(parsed?Number(parsed[1]):999999))
  const mild=/不辣|不要辣|不吃辣|不能吃辣|免辣|清淡|none|no_spicy/.test(preference)
  const light=/微辣|少辣|mild/.test(preference)
  const spicy=!mild && /辣|spicy|hot|medium|mild/.test(preference)
  const pair=/双人|[两二2]个?[人位]/.test(message)
  const drink=/饮|喝|解腻|酸梅|蛋酒/.test(message)
  const side=/小菜|卤蛋|萝卜|小吃/.test(message)
  function score(m:any){
    const hits=['鱼籽','鲜肉','素椒','馄饨','蛋酒','酸梅','卤蛋','萝卜','炸酱面','面条','套餐'].filter(k=>message.includes(k)&&m.name.includes(k))
    return hits.length*30 + (pair&&m.category==='套餐'?50:0) + (spicy&&m.spicy_level?20:0)
      + (drink&&m.category==='饮品'?12:0)+(side&&m.category==='小菜'?12:0)
      + (['主食','面食'].includes(m.category)?6:0)
  }
  const pool=menu(db,true).filter(m=>m.price_cents<=limit && (!mild||!m.spicy_level) && (!light||m.spicy_level<=1) && (!/素食|吃素|不要肉/.test(message)||!/肉|鱼籽|双人/.test(m.name)))
    .sort((a,b)=>score(b)-score(a))
  return {message,pool,limit,pair,drink,side}
}
export function recommend(db:Database,b:any){
  const {message,pool,limit,pair,drink,side}=recommendationOptions(db,b)
  const chosen:any[]=[]
  let sum=0
  function pick(m:any){
    if(m&&!chosen.includes(m)&&sum+m.price_cents<=limit){chosen.push(m);sum+=m.price_cents}
  }
  if(pair&&!pool.some(m=>m.category==='套餐')){
    const mains=pool.filter(m=>['主食','面食'].includes(m.category))
    for(const first of mains){
      const second=mains.find(m=>m.id!==first.id && m.price_cents+first.price_cents<=limit)
      if(second){pick(first);pick(second);break}
    }
  }else pick(pool[0])
  for(const category of ['主食','面食','饮品','小菜']){
    if(!chosen.length || /只要|只想|单点/.test(message)) break
    if(['主食','面食'].includes(category) && (!/面|馄饨/.test(message)||chosen.some(m=>['主食','面食','套餐'].includes(m.category)))) continue
    if(!chosen.some(m=>m.category===category) && (drink||side||/搭配|套餐|组合|配点/.test(message))) pick(pool.find(m=>m.category===category&&sum+m.price_cents<=limit))
  }
  const label=(m:any)=>m.name+'（'+(['不辣','微辣','中辣'][m.spicy_level]??'重辣')+'）'
  const reply=chosen.length?(b.dine_type==='takeout'?'打包建议':'推荐')+chosen.map(label).join('、')+'，合计 '+sum/100+' 元。'+chosen[0].description:'当前没有符合条件的在售菜品，可以调整预算或口味。'
  return {reply:compliant(reply),recommended_items:chosen,total_yuan:sum/100}
}
export function order(db:Database,id:number){
  const r:any=db.query('SELECT * FROM orders WHERE id=?').get(id)
  ensure(r,'订单不存在',404)
  const items=db.query('SELECT *,price_cents/100.0 price_yuan,price_cents*qty/100.0 subtotal_yuan FROM order_items WHERE order_id=?').all(id)
  return {...r,items,subtotal_yuan:r.subtotal_cents/100,discount_yuan:r.discount_cents/100,total_yuan:r.total_cents/100}
}
// Caller holds the write transaction from price lookup through credit.
export function place(db:Database,b:any,time=now(),status='pending'){
  ensure(Array.isArray(b.items)&&b.items.length&&b.items.length<=100,'请选择菜品')
  ensure(['dine_in','takeout'].includes(b.dine_type),'用餐方式无效')
  const table=str(b.table_no||(b.dine_type==='takeout'?'打包':''),32)
  const items=b.items.map((i:any)=>{
    const m:any=db.query('SELECT * FROM menu_items WHERE id=?').get(int(i.menu_id))
    ensure(m,'菜品不存在',404)
    ensure(!m.is_sold_out,m.name+'已售罄',409)
    return {...m,qty:int(i.qty,1,99)}
  })
  const subtotal=items.reduce((s:number,m:any)=>s+m.qty*m.price_cents,0)
  const mid=b.member_id??null,cid=b.coupon_id??null
  const active=mid!==null&&member(db,mid).status==='active'
  if(cid!==null) ensure(active,'请选择有效会员',403)
  const discount=cid===null?0:redeem(db,mid,cid,subtotal,time)
  const total=subtotal-discount
  const next=(db.query('SELECT coalesce(max(id),0)+1 n FROM orders').get() as any).n
  const no='TXJ'+time.slice(0,10).replaceAll('-','')+'-'+String(next).padStart(3,'0')
  db.run('INSERT INTO orders(order_no,table_no,dine_type,note,member_id,coupon_id,subtotal_cents,discount_cents,total_cents,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)',[no,table,b.dine_type,b.note?str(b.note):'',mid,cid,subtotal,discount,total,status,time])
  for(const i of items) db.run('INSERT INTO order_items(order_id,menu_id,name,price_cents,qty) VALUES(?,?,?,?,?)',[next,i.id,i.name,i.price_cents,i.qty])
  if(active) credit(db,mid,Math.floor(total/100),next,time)
  return order(db,next)
}
