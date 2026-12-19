import {Database} from 'bun:sqlite'
import {mkdirSync} from 'node:fs'
import {dirname} from 'node:path'
import {seed} from './seed'
export function openDB(path=':memory:'){
  mkdirSync(dirname(path),{recursive:true})
  const db=new Database(path,{create:true,strict:true})
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;')
  db.transaction(()=>{
    if((db.query('pragma user_version').get() as any).user_version) return
    db.exec(`
    CREATE TABLE menu_items(id INTEGER PRIMARY KEY,name TEXT UNIQUE,category TEXT,price_cents INTEGER,description TEXT,tags TEXT,spicy_level INTEGER,is_sold_out INTEGER,sort_order INTEGER,updated_at TEXT);
    CREATE TABLE members(id INTEGER PRIMARY KEY,nickname TEXT,phone_tail TEXT,birthday_mmdd TEXT,marketing_consent INTEGER,channel TEXT,status TEXT DEFAULT 'active',points INTEGER DEFAULT 0,created_at TEXT,unsubscribed_at TEXT);
    CREATE TABLE coupons(id INTEGER PRIMARY KEY,member_id INTEGER REFERENCES members,name TEXT,min_spend_cents INTEGER,discount_cents INTEGER,status TEXT DEFAULT 'unused',issued_at TEXT,redeemed_at TEXT);
    CREATE TABLE orders(id INTEGER PRIMARY KEY,order_no TEXT UNIQUE,table_no TEXT,dine_type TEXT,note TEXT,member_id INTEGER REFERENCES members,coupon_id INTEGER UNIQUE REFERENCES coupons,subtotal_cents INTEGER,discount_cents INTEGER,total_cents INTEGER,status TEXT,created_at TEXT);
    CREATE TABLE order_items(id INTEGER PRIMARY KEY,order_id INTEGER REFERENCES orders,menu_id INTEGER REFERENCES menu_items,name TEXT,price_cents INTEGER,qty INTEGER);
    CREATE TABLE reviews(id INTEGER PRIMARY KEY,customer_alias TEXT,rating INTEGER,content TEXT,order_items TEXT,created_at TEXT,sentiment TEXT,status TEXT DEFAULT 'pending',draft_reply TEXT,published_reply TEXT,published_at TEXT);
    CREATE TABLE points_ledger(id INTEGER PRIMARY KEY,member_id INTEGER REFERENCES members,order_id INTEGER UNIQUE REFERENCES orders,points INTEGER,reason TEXT,created_at TEXT);
    CREATE TABLE reminder_logs(id INTEGER PRIMARY KEY,member_id INTEGER REFERENCES members,message TEXT,campaign_title TEXT,status TEXT,blocked_reason TEXT,channel TEXT,created_at TEXT);
    CREATE TRIGGER consent_required BEFORE INSERT ON reminder_logs WHEN NEW.status='sent' AND NOT EXISTS
      (SELECT 1 FROM members WHERE id=NEW.member_id AND status='active' AND marketing_consent=1)
      BEGIN SELECT RAISE(ABORT,'NO_CONSENT_OR_UNSUBSCRIBED'); END;
    CREATE INDEX order_member ON orders(member_id);
    CREATE INDEX item_order ON order_items(order_id);
    CREATE INDEX coupon_member ON coupons(member_id);
    PRAGMA user_version=1;`)
    seed(db)
  }).immediate()
  return db
}
