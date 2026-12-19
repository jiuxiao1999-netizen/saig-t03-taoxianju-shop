import type {Database} from 'bun:sqlite'
import {saveItem,place} from './shop'
import {join,unsubscribe} from './member_engine'
import {addReview,draft,review} from './review_engine'
import {now} from './common'

const dishes:[string,string,number,string,string[],number?][]=[
 ['招牌鱼籽炸酱面','面食',18,'鱼籽在齿间轻轻爆开，拌上热炒肉酱和葱花。',['招牌','鱼籽']],
 ['经典鲜肉炸酱面','面食',15,'细切鲜肉慢炒收汁，酱香裹满手工面。',['鲜肉','酱香']],
 ['素椒炸酱面','面食',13,'红油辣椒配芽菜碎，咸香带辣。',['香辣','芽菜'],2],
 ['鲜肉小馄饨','主食',12,'薄皮鲜肉馅，配紫菜虾皮清汤。',['清汤','鲜肉']],
 ['现煮蛋酒','饮品',6,'米酒冲入蛋花，趁热喝有淡淡米香。',['热饮','含酒']],
 ['桂花酸梅汤','饮品',6,'乌梅和山楂慢煮，撒一撮桂花。',['凉饮','酸甜']],
 ['秘味卤蛋','小菜',3,'茶色蛋白透着八角香，适合拌面。',['卤味']],
 ['爽口脆萝卜','小菜',4,'萝卜条酸甜爽脆，配酱面解腻。',['爽脆']],
 ['双人分享面点餐','套餐',36,'鱼籽、鲜肉炸酱面各一碗，配一份脆萝卜。',['双人','分享']],
 ['加份手工面条','加料',4,'随主面加量，不含酱料。',['加面']]
]
const feedback:[number,string][]=[
 [5,'鱼籽分量足很香，拌开之后每一口都有。'],
 [5,'面条劲道，送到公司还冒热气。'],
 [4,'鲜肉小馄饨皮薄馅鲜，孩子喜欢。'],
 [5,'桂花酸梅汤很清爽，配酱面刚好。'],
 [5,'骑手很快，炸酱面还热乎。'],
 [4,'卤蛋很入味，打包也仔细。'],
 [5,'素椒辣得过瘾，还会回购！'],
 [5,'蛋酒米香浓，早八赶课喝一碗很舒服。'],
 [3,'面条有点坨，酱的味道还行。'],
 [3,'送达偏慢，不过温度尚可。'],
 [3,'打包盖子有点松，好在没洒。'],
 [3,'馄饨汤偏淡，加点盐就好了。'],
 [3,'双人套餐性价比一般，两个人刚吃完。'],
 [2,'面条太硬，嚼得累。'],
 [1,'点的卤蛋漏送了，只收到面。'],
 [2,'鲜肉炸酱面太咸，喝了两杯水。'],
 [1,'拿错餐了，明明选的素椒却是鲜肉。'],
 [2,'蛋酒送来已经凉了。'],
 [1,'馄饨漏汤了，袋子里全是汤。'],
 [1,'等了一个小时，面条坨成一团，没法吃。'],
 [5,'从江岸这边点的鱼籽炸酱面，面条弹牙，酱也能挂住。'],
 [5,'过早赶着上班，蛋酒准时送到，杯口封得严实。'],
 [4,'脆萝卜单独打包，咬起来咔嚓响，没泡进酱里。'],
 [5,'双人套餐分量足，两碗面还贴了口味标签。'],
 [5,'小馄饨汤和皮分开装，倒进去还是鲜美的。'],
 [4,'卤蛋切开后拌着肉酱吃，蛋黄吸了汁很香。'],
 [5,'鲜肉炸酱面送到二七路这边还热，肉丁很香。'],
 [5,'鱼籽一粒粒在嘴里爆开，配葱花很香。'],
 [4,'素椒炸酱面另配了辣油，自己拌很合口味。'],
 [5,'酸梅汤包装扎实，冰杯和热面隔开了。'],
 [5,'雨天送到后湖也准时，馄饨汤还烫嘴。'],
 [4,'萝卜酸甜解腻，吃两口再拌酱面正好。'],
 [5,'加面另装一盒，面条根根分明，筷子一挑就散。'],
 [5,'炸酱面肉末炒得很香，拌到底也有酱。'],
 [4,'小馄饨分量足，紫菜和虾皮都给了。'],
 [5,'蛋酒打包用了双层袋，拎上楼一滴都没洒。'],
 [5,'鱼籽分盒装，送来自己拌，颗粒感很明显。'],
 [4,'鲜肉炸酱面面条筋道，午休吃一碗刚好。'],
 [5,'套餐送得很快，开会前和同事分着吃完了。'],
 [5,'卤蛋准时跟面一起到，单独的小袋标了加料，拼单也容易分。'],
 [3,'鱼籽偏少，前几口有颗粒感，拌匀就不明显了。'],
 [3,'蛋酒甜度还行，米粒再多一点就好了。'],
 [3,'素椒炸酱面偏辣，辣油能单放就方便了。'],
 [3,'脆萝卜口感还可以，配一碗面量稍微小了点。'],
 [3,'午高峰馄饨送达偏慢，汤还是温的。'],
 [3,'鲜肉炸酱面酱汁偏油，盒底积了一层红油。'],
 [2,'双人套餐少送了一份脆萝卜，袋里只有两碗面。'],
 [1,'蛋酒杯口没压牢，洒了半杯，筷子袋也湿了。'],
 [2,'鱼籽炸酱面送来凉透了，肉酱凝在盒边。'],
 [1,'午休点的鲜肉炸酱面配送超时，下午开工才到。']
]
const ago=(minutes:number)=>new Date(Date.now()-minutes*60000).toISOString()
export function seed(db:Database){
  dishes.forEach(([name,category,price_yuan,description,tags,spicy_level=0],i)=>saveItem(db,{name,category,price_yuan,description,tags,spicy_level,sort_order:i+1}))
  feedback.forEach(([rating,content],i)=>{
    const id=addReview(db,{rating,content,customer_alias:i?'匿名食客'+String(i+1).padStart(2,'0'):'陈先生',created_at:ago((feedback.length-i)*13)})
    if(i>=13&&i<18){
      const reply=draft(review(db.query('SELECT * FROM reviews WHERE id=?').get(id)),'sincere')
      db.run("UPDATE reviews SET status='published',draft_reply=?,published_reply=?,published_at=? WHERE id=?",[reply,reply,now(),id])
    }
  })
  ;['小满','江边散步','糯米团','小橘','早班车','晨风','木棉','小禾'].forEach((nickname,i)=>{
    const m=join(db,{nickname,phone_tail:String(1001+i),marketing_consent:![2,6].includes(i),birthday_mmdd:'0'+(i+1)+'-12',channel:i%2?'sms':'wechat'},ago(50000))
    if(i<5) place(db,{table_no:'A3',dine_type:'dine_in',member_id:m.id,items:[{menu_id:1,qty:1}],coupon_id:i<3?m.coupons[0].id:null},ago(10000+i*300),'completed')
    if(i<7) place(db,{table_no:'B'+(i+1),dine_type:i%2?'takeout':'dine_in',member_id:m.id,items:[{menu_id:i%4+1,qty:1},{menu_id:6,qty:1}]},ago(45-i*7),i===6?'pending':i===5?'preparing':'completed')
    else unsubscribe(db,m.id)
  })
}
