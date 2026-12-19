import {Problem} from './common'
const banned='最正宗 第一 顶级 极致 唯一 绝对 全网最佳 最佳 最好 最强 最优 最便宜 最美味 最地道 最受欢迎 最高级 全网最低 全国首创 世界级 国家级 无敌 顶尖 史上最 绝无仅有 独家 秘方 独家秘方 100%保证 no1 治病 治疗 疗效 养生功效 防癌 抗癌 降血压 降血糖 降血脂 防病 治愈 根治 药用 排毒 减肥 增强免疫力 包治百病'.split(' ')
const normalize=(text:string)=>text.normalize('NFKC').toLowerCase().replace(/[\p{P}\p{S}\p{Z}\p{C}\s]/gu,'')
const terms=[...banned,...'天下第一 全市第一 行业领先 首屈一指 无与伦比 独一无二 冠军 之王 最低价 最美 最鲜 最香 最辣 最实惠 最受好评 全网首家 纯天然 零风险 百分百保证 降三高 调节血糖 预防癌症 改善睡眠 提高免疫力 消炎 抗炎 抗肿瘤 保健功效 降压 降脂 降糖 抗衰老'.split(' ')]
const patterns=terms.map(word=>({word,pattern:normalize(word)}))
export function checkCompliance(text:string) {
  const normalized=normalize(text)
  const violations=patterns.filter(({pattern})=>normalized.includes(pattern)).map(({word})=>word)
  return {ok:!violations.length,violations}
}
export function compliant(text:string) {
  const {violations}=checkCompliance(text)
  if(violations.length) throw new Problem('文案含禁用词 '+violations.join('、'),400,{violations})
  return text
}
