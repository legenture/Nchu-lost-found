const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');

const dataDir = process.env.DB_DIR || __dirname;
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

const db = new Database(process.env.DB_PATH || path.join(dataDir, 'data.sqlite'));
db.pragma('journal_mode = WAL');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_no TEXT UNIQUE,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  password TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user',
  avatar TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'found',
  title TEXT NOT NULL,
  description TEXT,
  place TEXT,
  lost_time TEXT,
  color TEXT,
  subtype TEXT,
  images TEXT,
  card_no TEXT,
  card_no_masked TEXT,
  id_name TEXT,
  contact TEXT,
  publisher_id INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  extra TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS claims (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  message TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_items_type ON items(type);
CREATE INDEX IF NOT EXISTS idx_items_publisher ON items(publisher_id);
CREATE INDEX IF NOT EXISTS idx_items_kind ON items(kind);
CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status);

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  content TEXT,
  item_id INTEGER,
  ref_id INTEGER,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_messages_user ON messages(user_id, is_read);

CREATE TABLE IF NOT EXISTS favorites (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  item_id INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(user_id, item_id)
);
CREATE INDEX IF NOT EXISTS idx_favorites_user ON favorites(user_id);

CREATE TABLE IF NOT EXISTS chat_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL,
  from_user_id INTEGER NOT NULL,
  to_user_id INTEGER NOT NULL,
  content TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_chat_thread ON chat_messages(item_id, from_user_id, to_user_id);
CREATE INDEX IF NOT EXISTS idx_chat_to ON chat_messages(to_user_id, is_read);
`);

/* 兼容旧数据库：缺列时自动补列 */
function ensureColumn(table, column, ddl) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
    return true;
  }
  return false;
}
ensureColumn('items', 'kind', "kind TEXT NOT NULL DEFAULT 'found'");
ensureColumn('claims', 'status', "status TEXT NOT NULL DEFAULT 'pending'");
ensureColumn('items', 'view_count', 'view_count INTEGER NOT NULL DEFAULT 0');
ensureColumn('items', 'archived', 'archived INTEGER NOT NULL DEFAULT 0');
ensureColumn('items', 'expires_at', 'expires_at TEXT');
ensureColumn('items', 'campus', 'campus TEXT');
ensureColumn('users', 'campus', 'campus TEXT');
const showPhoneAdded = ensureColumn('users', 'show_phone', 'show_phone INTEGER NOT NULL DEFAULT 0');
if (showPhoneAdded) {
  // 首次上线该设置时，给演示账号开启手机号公开，便于体验"紧急联系"场景
  db.prepare("UPDATE users SET show_phone = 1 WHERE student_no = '20230002'").run();
}

const iso = (minutesAgo) => new Date(Date.now() - minutesAgo * 60000).toISOString();
const maskCard = (no) => '**** **** ' + String(no).replace(/\s/g, '').slice(-4);

function seed() {
  const count = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  if (count > 0) return;

  const insertUser = db.prepare(
    'INSERT INTO users (student_no, name, phone, password, role, avatar, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  const hash = (p) => bcrypt.hashSync(p, 10);

  insertUser.run('admin', '管理员', '13800000000', hash('admin123'), 'admin', null, iso(60 * 24 * 90));
  insertUser.run('20230001', '李思远', '13812345678', hash('123456'), 'user', null, iso(60 * 24 * 60));
  insertUser.run('20230002', '王雨桐', '13900001111', hash('123456'), 'user', null, iso(60 * 24 * 45));
  insertUser.run('20230003', '陈嘉豪', '13700002222', hash('123456'), 'user', null, iso(60 * 24 * 30));

  const uid = (no) => db.prepare('SELECT id, name, phone FROM users WHERE student_no = ?').get(no);
  const u1 = uid('20230001');
  const u2 = uid('20230002');
  const u3 = uid('20230003');

  const insertItem = db.prepare(`
    INSERT INTO items
    (type, kind, title, description, place, lost_time, color, subtype, images, card_no, card_no_masked,
     id_name, contact, publisher_id, status, extra, created_at)
    VALUES (@type, @kind, @title, @description, @place, @lost_time, @color, @subtype, @images, @card_no,
     @card_no_masked, @id_name, @contact, @publisher_id, @status, @extra, @created_at)
  `);

  const rows = [
    {
      type: '水卡', title: '水卡', description: '在图书馆三楼自习区捡到一张水卡。',
      place: '图书馆', lost_time: iso(120), color: null, subtype: null, images: '[]',
      card_no: '2023110234', card_no_masked: maskCard('2023110234'), id_name: null,
      contact: u2.phone, publisher_id: u2.id, status: 'open',
      extra: '{}', created_at: iso(100)
    },
    {
      type: '水卡', title: '水卡', description: '食堂二楼餐桌上捡到，卡面有贴纸。',
      place: '食堂', lost_time: iso(60 * 20), color: null, subtype: null, images: '[]',
      card_no: '2023209988', card_no_masked: maskCard('2023209988'), id_name: null,
      contact: u3.phone, publisher_id: u3.id, status: 'open',
      extra: '{}', created_at: iso(60 * 19)
    },
    {
      type: '身份证&社保卡', title: '身份证', description: '在体育馆看台捡到一张身份证，请失主核对信息后联系。',
      place: '体育馆', lost_time: iso(60 * 30), color: null, subtype: '身份证', images: '[]',
      card_no: null, card_no_masked: null, id_name: '张伟',
      contact: u3.phone, publisher_id: u3.id, status: 'open',
      extra: '{}', created_at: iso(60 * 29)
    },
    {
      type: '电子产品', title: '黑色手机', description: 'iPhone 15，黑色硅胶壳，锁屏壁纸是一只橘猫。',
      place: '教学楼A', lost_time: iso(60 * 6), color: '黑', subtype: '手机', images: '[]',
      card_no: null, card_no_masked: null, id_name: null,
      contact: u1.phone, publisher_id: u1.id, status: 'open',
      extra: '{}', created_at: iso(60 * 5)
    },
    {
      type: '电子产品', title: '白色无线耳机', description: 'AirPods 充电盒有轻微划痕，在体育馆东门附近捡到。',
      place: '体育馆', lost_time: iso(60 * 24 * 2), color: '白', subtype: '耳机', images: '[]',
      card_no: null, card_no_masked: null, id_name: null,
      contact: u2.phone, publisher_id: u2.id, status: 'open',
      extra: '{}', created_at: iso(60 * 24 * 2 - 30)
    },
    {
      type: '雨伞', title: '深蓝色折叠伞', description: '八骨折叠伞，自动开合，伞柄有一圈磨痕。',
      place: '食堂', lost_time: iso(60 * 10), color: '蓝', subtype: '折叠伞', images: '[]',
      card_no: null, card_no_masked: null, id_name: null,
      contact: u3.phone, publisher_id: u3.id, status: 'open',
      extra: JSON.stringify({ mode: '自动' }), created_at: iso(60 * 8)
    },
    {
      type: '雨伞', title: '黑色长柄伞', description: '长柄雨伞，木质伞柄，伞面纯黑。',
      place: '图书馆', lost_time: iso(60 * 24 * 5), color: '黑', subtype: '长柄伞', images: '[]',
      card_no: null, card_no_masked: null, id_name: null,
      contact: u1.phone, publisher_id: u1.id, status: 'claimed',
      extra: JSON.stringify({ mode: '手动' }), created_at: iso(60 * 24 * 5)
    },
    {
      type: '衣服', title: '灰色连帽卫衣', description: '左胸有一个小刺绣logo，口袋里有一张电影票。',
      place: '操场', lost_time: iso(60 * 24 * 3), color: '灰', subtype: '卫衣', images: '[]',
      card_no: null, card_no_masked: null, id_name: null,
      contact: u2.phone, publisher_id: u2.id, status: 'open',
      extra: JSON.stringify({ size: 'M' }), created_at: iso(60 * 24 * 3)
    },
    {
      type: '书', title: '高等数学教材', description: '同济第七版上册，扉页写了班级和姓名首字母。',
      place: '教学楼B', lost_time: iso(60 * 24 * 8), color: '蓝', subtype: '教材', images: '[]',
      card_no: null, card_no_masked: null, id_name: null,
      contact: u3.phone, publisher_id: u3.id, status: 'open',
      extra: '{}', created_at: iso(60 * 24 * 8)
    },
    {
      type: '钥匙', title: '一串钥匙（3把）', description: '三把钥匙加一个黄色小熊挂件，挂着宿舍门禁扣。',
      place: '宿舍区', lost_time: iso(60 * 24 * 1), color: '黄', subtype: null, images: '[]',
      card_no: null, card_no_masked: null, id_name: null,
      contact: u1.phone, publisher_id: u1.id, status: 'open',
      extra: JSON.stringify({ count: '多把', pendant: '有挂件', pendantColor: '黄' }), created_at: iso(60 * 23)
    },
    {
      type: '快递', title: '顺丰快递包裹', description: '中等大小纸箱，收件人姓氏为陈，未拆封。',
      place: '快递站', lost_time: iso(60 * 24 * 4), color: null, subtype: '顺丰', images: '[]',
      card_no: null, card_no_masked: null, id_name: null,
      contact: u2.phone, publisher_id: u2.id, status: 'open',
      extra: JSON.stringify({ size: '中' }), created_at: iso(60 * 24 * 4)
    },
    {
      type: '外卖', title: '麦当劳外卖袋', description: '一份双层吉士汉堡套餐，放在食堂外卖架上。',
      place: '食堂', lost_time: iso(60 * 3), color: null, subtype: '麦当劳', images: '[]',
      card_no: null, card_no_masked: null, id_name: null,
      contact: u3.phone, publisher_id: u3.id, status: 'claimed',
      extra: JSON.stringify({ meal: '汉堡' }), created_at: iso(60 * 2)
    },
    {
      type: '帽子', title: '黑色棒球帽', description: '纯色棒球帽，帽檐内侧有手写名字缩写。',
      place: '操场', lost_time: iso(60 * 24 * 12), color: '黑', subtype: '棒球帽', images: '[]',
      card_no: null, card_no_masked: null, id_name: null,
      contact: u1.phone, publisher_id: u1.id, status: 'open',
      extra: '{}', created_at: iso(60 * 24 * 12)
    },
    {
      type: '文具', title: '黑色中性笔', description: '一支按动中性笔，笔身有透明笔夹。',
      place: '教学楼A', lost_time: iso(60 * 24 * 6), color: '黑', subtype: '笔', images: '[]',
      card_no: null, card_no_masked: null, id_name: null,
      contact: u2.phone, publisher_id: u2.id, status: 'open',
      extra: '{}', created_at: iso(60 * 24 * 6)
    },
    {
      type: '趣玩', title: '粉色毛绒挂件', description: '手掌大小的粉色兔子挂件，挂在书包上掉落的。',
      place: '图书馆', lost_time: iso(60 * 24 * 15), color: '粉', subtype: '挂件', images: '[]',
      card_no: null, card_no_masked: null, id_name: null,
      contact: u3.phone, publisher_id: u3.id, status: 'open',
      extra: '{}', created_at: iso(60 * 24 * 15)
    },
    {
      type: '其他', title: '透明运动水杯', description: '500ml 透明水杯，杯盖为浅蓝色。',
      place: '体育馆', lost_time: iso(60 * 24 * 20), color: '透明', subtype: null, images: '[]',
      card_no: null, card_no_masked: null, id_name: null,
      contact: u1.phone, publisher_id: u1.id, status: 'open',
      extra: '{}', created_at: iso(60 * 24 * 20)
    },
    {
      type: '电子产品', kind: 'lost', title: '丢失白色 AirPods Pro',
      description: '白色充电盒，盒盖内侧用记号笔写了名字首字母 LSY，昨天下午在图书馆四楼自习区遗失。',
      place: '图书馆', lost_time: iso(60 * 26), color: '白', subtype: '耳机', images: '[]',
      card_no: null, card_no_masked: null, id_name: null,
      contact: u1.phone, publisher_id: u1.id, status: 'open',
      extra: '{}', created_at: iso(60 * 25)
    },
    {
      type: '雨伞', kind: 'lost', title: '丢失浅紫色折叠伞',
      description: '伞面浅紫，白色伞柄，伞柄处系着一条细绳，可能落在食堂一楼靠窗的位置。',
      place: '食堂', lost_time: iso(60 * 30), color: '紫', subtype: '折叠伞', images: '[]',
      card_no: null, card_no_masked: null, id_name: null,
      contact: u2.phone, publisher_id: u2.id, status: 'open',
      extra: JSON.stringify({ mode: '手动' }), created_at: iso(60 * 29)
    },
    {
      type: '钥匙', kind: 'lost', title: '丢失宿舍钥匙（2把）',
      description: '两把钥匙，带一个蓝色圆形挂件，应该在操场看台附近丢失。',
      place: '操场', lost_time: iso(60 * 20), color: '蓝', subtype: null, images: '[]',
      card_no: null, card_no_masked: null, id_name: null,
      contact: u3.phone, publisher_id: u3.id, status: 'open',
      extra: JSON.stringify({ count: '多把', pendant: '有挂件', pendantColor: '蓝' }), created_at: iso(60 * 19)
    }
  ];

  const tx = db.transaction((list) => list.forEach((r) => insertItem.run({ kind: 'found', ...r })));
  tx(rows);
}

seed();

/* 给已有数据库补演示数据：浏览量、消息、收藏（幂等，仅首次） */
function ensureSeedExtras() {
  const msgCount = db.prepare('SELECT COUNT(*) AS c FROM messages').get().c;
  if (msgCount > 0) return;

  const uid = (no) => db.prepare('SELECT id FROM users WHERE student_no = ?').get(no);
  const u1 = uid('20230001');
  const u2 = uid('20230002');
  const u3 = uid('20230003');
  if (!u1 || !u2 || !u3) return;

  const itemCount = db.prepare('SELECT COUNT(*) AS c FROM items').get().c;
  if (itemCount === 0) return;

  // 给前 12 条帖子补随机浏览量
  const items = db.prepare('SELECT id FROM items ORDER BY id LIMIT 12').all();
  const bumpView = db.prepare('UPDATE items SET view_count = ? WHERE id = ?');
  items.forEach((it, i) => bumpView.run(3 + ((i * 7) % 40), it.id));

  const insertMsg = db.prepare(
    'INSERT INTO messages (user_id, type, title, content, item_id, ref_id, is_read, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );
  insertMsg.run(
    u1.id, 'claim_received', '有人申请认领你的帖子',
    '「黑色手机」收到一条新的认领申请，快去看看吧。', 4, null, 0, iso(60 * 2)
  );
  insertMsg.run(
    u2.id, 'claim_accepted', '你的认领申请已通过',
    '发布者已同意你认领「白色无线耳机」，请尽快联系取件。', 5, null, 0, iso(60 * 5)
  );
  insertMsg.run(
    u3.id, 'report_resolved', '你举报的帖子已处理',
    '你举报的帖子已由管理员处理，感谢反馈。', null, null, 1, iso(60 * 24)
  );
  insertMsg.run(
    u1.id, 'match_found', '可能有人捡到了你丢的东西',
    '你发布的寻物「丢失白色 AirPods Pro」匹配到一条招领信息，去看看是不是你的。', 5, null, 0, iso(30)
  );

  // u1 收藏 item 4 和 item 6
  const fav = db.prepare('INSERT OR IGNORE INTO favorites (user_id, item_id, created_at) VALUES (?, ?, ?)');
  fav.run(u1.id, 4, iso(60));
  fav.run(u1.id, 6, iso(60));
}

ensureSeedExtras();

// 手机/耳机从电子产品拆分为独立类型，迁移存量帖子（幂等）
db.prepare("UPDATE items SET type = '手机' WHERE type = '电子产品' AND subtype = '手机'").run();
db.prepare("UPDATE items SET type = '耳机' WHERE type = '电子产品' AND subtype = '耳机'").run();

module.exports = { db };
