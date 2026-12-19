import type {Database} from 'bun:sqlite'
import {ensure,int,str,now} from './common'
import {compliant} from './ad_compliance'

export function classifyReview(rating:number,text:string) {
  const t=text.replace(/\s+/g,'').replace(/不是不(好吃|满意|喜欢|推荐)/g,"尚可").replace(/不(是)?(难吃|差|慢|咸|油腻|坨|辣|贵)|没(有)?(坨|漏|洒|凉)|没有异味|没毛病|没有异物|没有不满意|不赖/g,'不错')
  const bad=/不好吃|不太好|不新鲜|不满意|不推荐|不值|不会再|再也不|不行|没熟|难吃|差评|太差|糟糕|失望|投诉|退款|异物|头发|虫|吃坏|拉肚子|变质|馊|发臭|漏[了汤送装掉]|洒了|撒了|送错|少送|没送|没给|没(?:有)?收到|凉透|凉了|坨了|坨成|太慢|超时|太咸|等了.*小时|无法入口|没法吃|不卫生|不干净|肚子疼|异味|难以下咽/
  const mild=/一般|还行|普通|中规中矩|凑合|马马虎虎|还可以|有点|稍微|偏[慢咸淡辣油少硬软]|略|不过|但是|希望|还好|尚可|无功无过/
  const good=/好吃|满意|不错|推荐|喜欢|很香|鲜美|好评|很快|赞|棒|回购|再来|分量足|份量足|超值|地道|合口味|惊喜|准时|美味/
  if(bad.test(t)) return 'negative'
  if(rating<=2) return 'negative'
  if(mild.test(t) && (rating<=3 || !good.test(t))) return 'neutral'
  if(good.test(t) || rating>=4) return 'positive'
  return 'neutral'
}
export function checkPrivacyLeak(text:string) {
  const t=text.normalize('NFKC').replace(/[\s\p{Cf}_.·()（）\-—]/gu,'')
  const numbers=t.replace(/[\p{P}\p{S}]/gu,'')
  if(/\d{11}|0\d{9,11}|(?:^|[^\d])\d{7,8}(?!\d)/.test(numbers)) return true
  const contact=/(?:电话|手机|微信|地址|身份证|姓名|联系人|收件人|顾客全名|住址)(?:为|是|[:：])?[\p{L}\d@]{2,}/u
  const address=/[一二三四五六七八九十百零〇两\dA-Z]+(?:号|栋|幢|单元|室|楼|层|座|弄)|(?:路|街|巷|小区|公寓|花园|大厦)\d+/
  const name=/(?:^|[，,。！!：:]|顾客|客人|客户|用户|您好|你好|亲爱的|谢谢|感谢|联系|叫|是|给|向)[，,:：]?(?!谢谢|张罗|陈述|高兴|王道|许多|麻烦)[赵钱孙李周吴郑王冯陈褚卫蒋沈韩杨朱秦许何吕张刘林徐黄胡郭罗高梁谢宋唐杜袁邓彭萧肖马董曹曾程蔡余潘叶苏魏丁田范汪傅江卢陆方钟熊白廖邹万金雷段严武孔邱欧][\p{Script=Han}]{1,2}(?:先生|女士|同学|您好|你好|的|您|[，,。！!]|$)/u
  return contact.test(t)||address.test(t)||name.test(t)
}
export function safeReply(text:string,alias:string){
  const reply=compliant(str(text,1000))
  ensure(!checkPrivacyLeak(reply) && !(/^[\u4e00-\u9fff]{2,4}$/.test(alias) && reply.includes(alias)),'回复含隐私信息，请移除姓名、联系方式或地址')
  return reply
}
const details:[RegExp,string][]=[
  [/坨|粘成|结团/,'面条结团会影响口感，我们会检查拌油和分装步骤'],
  [/盖子|盒盖/,'盒盖松动容易洒漏，我们会逐盒按紧四角再打包'],
  [/漏汤|洒|漏了/,'汤汁洒漏让您收餐添了麻烦，我们会检查封口，汤盒单独装袋'],
  [/少送|漏送|漏装|没给|少了/,'漏装影响了这顿饭，我们会对着小票逐件清点再封袋'],
  [/凉|冷了/,'收到时餐品温度不够，我们会检查保温袋和取餐等待时间'],
  [/慢|迟|等了|超时/,'让您等久了，我们会核对出餐与交接时间，减少餐品等候'],
  [/咸/,'酱汁咸度我们会再试味，拌面时留意用量'],
  [/辣了|偏辣|太辣/,'辣度没合口味，下次可备注辣椒另装'],
  [/少|不够吃/,'分量没达到预期，我们会重新核对每份用量'],
  [/送错|拿错/,'收到的餐品不对，我们会复核取餐单号和封签'],
  [/硬|软烂/,'面条软硬度的反馈收到了，我们会复核煮面时间'],
  [/油腻|太油/,'油量的反馈记下了，我们会检查炒酱时的用油量'],
  [/分量足|份量足/,'您吃得满足，我们也高兴，会照着这份分量认真配餐'],
  [/筋道|劲道|弹牙/,'面条的嚼劲合您口味，我们会继续看好下锅的火候'],
  [/香/,'您喜欢这口香味，灶台边炒酱的师傅听了一定很开心'],
  [/准时|很快/,'赶上您用餐的时间真好，我们会继续留意出餐节奏'],
  [/包装|打包/,'餐盒稳稳当当送到手，我们就放心了'],
  [/清爽|解腻/,'这一口清爽搭配热面，正好换换口味'],
  [/馅/,'馅料合口味真好，我们会继续用心调馅'],
  [/淡/,'口味偏淡的建议记下了，我们会再试试调味的比例'],
  [/价格|性价比/,'价格方面的意见记下了，我们会一起看看分量和搭配'],
]
export function draft(r:any,tone='warm'){
  ensure(['warm','sincere','concise'].includes(tone),'语气无效')
  const negative=r.sentiment==='negative',positive=r.sentiment==='positive'
  const dish=r.content.match(/鱼籽炸酱面|鲜肉炸酱面|素椒炸酱面|小馄饨|酸梅汤|炸酱面|鱼籽|鲜肉|素椒|馄饨|蛋酒|卤蛋|萝卜|面条|套餐/)?.[0]
  const content=r.content.replace(/没(?:有)?(?:坨|漏汤|洒|凉)|不(?:太)?(?:咸|硬|慢|油腻)/g,'')
  const issue=details.slice(0,12).find(([re])=>re.test(content))
  const praise=details.slice(12,19).find(([re])=>re.test(content))
  const body=(negative?issue:issue||praise||details.slice(19).find(([re])=>re.test(content)))?.[1] ??
    (negative?'我们会核查这单的备餐记录，您也可通过订单页补充情况':positive?'很高兴这顿饭合您的口味，欢迎再来尝尝':'您的感受我们记下了，也想听听哪些地方可以做得更好')
  const intro=negative?['让您扫兴了，真抱歉','对不起，这次没能照顾好您的用餐体验','抱歉']:positive?['谢谢您的惦记','感谢您的认可','谢谢']:['谢谢您愿意细说','感谢您坦诚反馈','收到']
  const index=['warm','sincere','concise'].indexOf(tone)
  return safeReply(intro[index]+'。'+(dish?'关于'+dish+'，':'')+body+'。',r.customer_alias)
}
export function addReview(db:Database,b:any){
  const rating=int(b.rating,1,5),content=str(b.content,2000)
  const time=b.created_at??now()
  ensure(typeof time==='string' && Number.isFinite(Date.parse(time)),'评价时间无效')
  const alias=str(b.customer_alias??'匿名食客',40)
  const masked=/^(匿名食客\d{0,3}|[\u4e00-\u9fff](先生|女士|同学|\*+))$/.test(alias)?alias:'匿名食客'
  return Number(db.run('INSERT INTO reviews(customer_alias,rating,content,order_items,created_at,sentiment) VALUES(?,?,?,?,?,?)',
    [masked,rating,content,JSON.stringify(b.order_items??[]),time,classifyReview(rating,content)]).lastInsertRowid)
}
export function review(r:any){
  ensure(r,'评价不存在',404)
  return {...r,order_items:JSON.parse(r.order_items),alert_urgent:r.sentiment==='negative' && r.status!=='published'}
}
