export class Problem extends Error {
  constructor(message:string, public status=400, public details={}) { super(message) }
}
export function ensure(value:unknown, error='参数不正确', status=400): asserts value {
  if(!value) throw new Problem(error,status)
}
export function str(s:unknown,max=500) {
  ensure(typeof s==='string' && s.trim() && s.length<=max,'请输入有效文字')
  return s.trim()
}
export function int(n:unknown,min=1,max=2147483647) {
  ensure(Number.isInteger(n) && Number(n)>=min && Number(n)<=max,'整数超出范围')
  return Number(n)
}
export function cents(n:unknown) {
  ensure(typeof n==='number' && /^\d{1,6}(?:\.\d{1,2})?$/.test(String(n)),'金额须非负且精确到分')
  return Math.round(n*100)
}
export const now=()=>new Date().toISOString()
