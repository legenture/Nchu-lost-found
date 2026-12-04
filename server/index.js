const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const fs = require('fs');
const path = require('path');
const { db } = require('./db');

const app = express();
const PORT = process.env.PORT || 3001;
const SECRET = process.env.JWT_SECRET || 'campus-lost-found-secret-2026';

const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

app.use(cors());
app.use(express.json({ limit: '40mb' }));
app.use('/uploads', express.static(UPLOAD_DIR));

/* ----------------------------- helpers ----------------------------- */
const maskCard = (no) => '**** **** ' + String(no).replace(/\s/g, '').slice(-4);

function maskName(name) {
  if (!name) return '';
  const chars = String(name).split('');
  if (chars.length <= 1) return '*';
  if (chars.length === 2) return chars[0] + '*';
  return chars[0] + '*'.repeat(chars.length - 2) + chars[chars.length - 1];
}

function maskPhone(phone) {
  if (!phone) return '';
  const s = String(phone);
  if (s.length < 7) return s;
  return s.slice(0, 3) + '****' + s.slice(-4);
}

function cleanStr(value, max) {
  return String(value == null ? '' : value).trim().slice(0, max);
}

function insertMessage(userId, type, title, content, itemId, refId) {
  db.prepare(
    'INSERT INTO messages (user_id, type, title, content, item_id, ref_id, is_read, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)'
  ).run(userId, type, title, content, itemId || null, refId || null, new Date().toISOString());
}

/* 智能匹配：找相反 kind、同类型，颜色或地点至少一个相同，30 天内的帖子 */
function matchItems(kind, type, color, place, excludeId, limit = 5) {
  const opposite = kind === 'lost' ? 'found' : 'lost';
  const clauses = [
    'items.kind = ?',
    'items.type = ?',
    "items.status = 'open'",
    'items.archived = 0',
    'items.id != ?',
    'COALESCE(items.lost_time, items.created_at) >= ?'
  ];
  const params = [
    opposite,
    type,
    excludeId,
    new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString()
  ];
  if (color && place) {
    clauses.push('(items.color = ? OR items.place = ?)');
    params.push(color, place);
  } else if (color) {
    clauses.push('items.color = ?');
    params.push(color);
  } else if (place) {
    clauses.push('items.place = ?');
    params.push(place);
  }
  const where = clauses.join(' AND ');
  const rows = db
    .prepare(`${ITEM_SELECT} WHERE ${where} ORDER BY datetime(items.created_at) DESC LIMIT ?`)
    .all(...params, limit);
  return rows.map((r) => presentItem(r));
}

function sign(user) {
  return jwt.sign(
    { id: user.id, role: user.role, name: user.name, student_no: user.student_no },
    SECRET,
    { expiresIn: '7d' }
  );
}

function publicUser(u) {
  return {
    id: u.id,
    student_no: u.student_no,
    name: u.name,
    phone: u.phone,
    phone_masked: maskPhone(u.phone),
    role: u.role,
    avatar: u.avatar,
    campus: u.campus || null,
    show_phone: !!u.show_phone,
    created_at: u.created_at
  };
}

function parseJSON(text, fallback) {
  try {
    const v = JSON.parse(text);
    return v == null ? fallback : v;
  } catch {
    return fallback;
  }
}

function presentItem(row, opts = {}) {
  const isAdmin = !!opts.admin;
  const item = {
    id: row.id,
    type: row.type,
    kind: row.kind === 'lost' ? 'lost' : 'found',
    title: row.title,
    description: row.description,
    place: row.place,
    lost_time: row.lost_time,
    color: row.color,
    subtype: row.subtype,
    images: parseJSON(row.images, []),
    card_no_masked: row.card_no_masked,
    id_name_masked: maskName(row.id_name),
    publisher_id: row.publisher_id,
    publisher_name: row.publisher_name || null,
    status: row.status,
    created_at: row.created_at,
    extra: parseJSON(row.extra, {}),
    view_count: row.view_count || 0,
    archived: !!row.archived,
    expires_at: row.expires_at || null,
    campus: row.campus || null
  };
  if (isAdmin) {
    item.card_no = row.card_no;
    item.id_name = row.id_name;
    item.contact = row.contact;
  }
  if (opts.owner) {
    item.card_no = row.card_no;
    item.id_name = row.id_name;
    item.contact = row.contact;
  }
  return item;
}

function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: '请先登录' });
  try {
    const payload = jwt.verify(token, SECRET);
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(payload.id);
    if (!user) return res.status(401).json({ message: '登录已失效' });
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ message: '登录已失效' });
  }
}

function adminOnly(req, res, next) {
  if (req.user.role !== 'admin') return res.status(403).json({ message: '需要管理员权限' });
  next();
}

/* -------------------------- 登录失败限流 -------------------------- */
const MAX_FAILS = 5;
const LOCK_MS = 5 * 60 * 1000;
const loginAttempts = new Map();

function loginKey(req) {
  const b = req.body || {};
  return `${req.ip}|${String(b.account || b.phone || '').trim().toLowerCase()}`;
}

function checkLock(req, res) {
  const rec = loginAttempts.get(loginKey(req));
  const now = Date.now();
  if (rec && rec.lockUntil > now) {
    const minutes = Math.ceil((rec.lockUntil - now) / 60000);
    res.status(429).json({ message: `尝试次数过多，请 ${minutes} 分钟后再试` });
    return false;
  }
  return true;
}

function recordFail(req) {
  const key = loginKey(req);
  const now = Date.now();
  const rec = loginAttempts.get(key) || { count: 0, lockUntil: 0 };
  rec.count += 1;
  if (rec.count >= MAX_FAILS) {
    rec.count = 0;
    rec.lockUntil = now + LOCK_MS;
  }
  loginAttempts.set(key, rec);
  if (loginAttempts.size > 500) {
    loginAttempts.forEach((value, k) => {
      if (!value.lockUntil || value.lockUntil < now) loginAttempts.delete(k);
    });
  }
}

function clearFail(req) {
  loginAttempts.delete(loginKey(req));
}

const ITEM_SELECT = `
  SELECT items.*, users.name AS publisher_name
  FROM items LEFT JOIN users ON users.id = items.publisher_id
`;

/* ------------------------------ auth ------------------------------- */
app.post('/api/auth/register', (req, res) => {
  const b = req.body || {};
  const student_no = cleanStr(b.student_no, 20);
  const name = cleanStr(b.name, 12);
  const phone = cleanStr(b.phone, 11);
  const password = String(b.password || '');
  if (!student_no || !name || !phone || !password) {
    return res.status(400).json({ message: '请填写完整信息' });
  }
  if (password.length > 64) return res.status(400).json({ message: '密码过长' });

  const exists = db.prepare('SELECT id FROM users WHERE student_no = ?').get(student_no);
  if (exists) return res.status(409).json({ message: '该学号已注册' });

  const info = db
    .prepare(
      'INSERT INTO users (student_no, name, phone, password, role, avatar, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
    .run(student_no, name, phone, bcrypt.hashSync(password, 10), 'user', null, new Date().toISOString());

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
  res.json({ token: sign(user), user: publicUser(user) });
});

app.post('/api/auth/login', (req, res) => {
  const { account, password } = req.body || {};
  if (!account || !password) return res.status(400).json({ message: '请输入账号和密码' });
  if (!checkLock(req, res)) return;
  const user = db
    .prepare('SELECT * FROM users WHERE student_no = ? OR phone = ?')
    .get(String(account).trim(), String(account).trim());
  if (!user || !bcrypt.compareSync(String(password), user.password)) {
    recordFail(req);
    return res.status(400).json({ message: '账号或密码不正确' });
  }
  clearFail(req);
  res.json({ token: sign(user), user: publicUser(user) });
});

app.post('/api/auth/admin-login', (req, res) => {
  const { phone, password } = req.body || {};
  if (!phone || !password) return res.status(400).json({ message: '请输入手机号和密码' });
  if (!checkLock(req, res)) return;
  const user = db.prepare('SELECT * FROM users WHERE phone = ?').get(String(phone).trim());
  if (!user || !bcrypt.compareSync(String(password), user.password)) {
    recordFail(req);
    return res.status(400).json({ message: '手机号或密码不正确' });
  }
  if (user.role !== 'admin') return res.status(403).json({ message: '该账号不是管理员' });
  clearFail(req);
  res.json({ token: sign(user), user: publicUser(user) });
});

app.get('/api/auth/me', auth, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

app.patch('/api/auth/me', auth, (req, res) => {
  const b = req.body || {};
  const name = cleanStr(b.name, 12) || req.user.name;
  const phone = cleanStr(b.phone, 11) || req.user.phone;
  const avatar = b.avatar === undefined ? req.user.avatar : b.avatar;
  const campus = b.campus === undefined ? req.user.campus || null : cleanStr(b.campus, 20) || null;
  const showPhone = b.show_phone === undefined ? req.user.show_phone : b.show_phone ? 1 : 0;
  if (!name || !phone) return res.status(400).json({ message: '姓名和手机号不能为空' });
  db.prepare(
    'UPDATE users SET name = ?, phone = ?, avatar = ?, campus = ?, show_phone = ? WHERE id = ?'
  ).run(name, phone, avatar || null, campus, showPhone ? 1 : 0, req.user.id);
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  res.json({ user: publicUser(user) });
});

/* ------------------------------ items ------------------------------ */
app.get('/api/items', auth, (req, res) => {
  const { type, q, color, place, time, subtype, status, kind, exclude_id, sort, campus } = req.query;
  const clauses = [];
  const params = [];
  if (req.query.include_archived !== '1') {
    clauses.push('items.archived = 0');
  }
  if (campus && campus !== '全部') {
    clauses.push('items.campus = ?');
    params.push(campus);
  }
  if (type) {
    clauses.push('items.type = ?');
    params.push(type);
  }
  if (kind === 'found' || kind === 'lost') {
    clauses.push('items.kind = ?');
    params.push(kind);
  }
  if (status) {
    clauses.push('items.status = ?');
    params.push(status);
  }
  if (q) {
    clauses.push('(items.title LIKE ? OR items.description LIKE ?)');
    params.push(`%${q}%`, `%${q}%`);
  }
  if (color && color !== '全部') {
    clauses.push('items.color = ?');
    params.push(color);
  }
  if (place && place !== '全部') {
    clauses.push('items.place = ?');
    params.push(place);
  }
  if (subtype && subtype !== '全部') {
    clauses.push('items.subtype = ?');
    params.push(subtype);
  }
  if (exclude_id) {
    clauses.push('items.id != ?');
    params.push(Number(exclude_id));
  }
  if (time && time !== '全部') {
    const days = { 今天: 1, 近3天: 3, 近一周: 7, 近一月: 30 }[time];
    if (days) {
      clauses.push('COALESCE(items.lost_time, items.created_at) >= ?');
      params.push(new Date(Date.now() - days * 24 * 3600 * 1000).toISOString());
    }
  }
  Object.keys(req.query).forEach((key) => {
    if (!key.startsWith('attr_')) return;
    const value = req.query[key];
    if (!value || value === '全部') return;
    const attr = key.slice(5);
    clauses.push('json_extract(items.extra, ?) = ?');
    params.push(`$.${attr}`, value);
  });

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const total = db.prepare(`SELECT COUNT(*) AS c FROM items ${where}`).get(...params).c;

  const limit = req.query.limit ? Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 0)) : 0;
  const offset = req.query.offset ? Math.max(0, parseInt(req.query.offset, 10) || 0) : 0;

  const orderBy =
    sort === 'hot'
      ? 'ORDER BY items.view_count DESC, datetime(items.created_at) DESC'
      : 'ORDER BY datetime(items.created_at) DESC';
  let sql = `${ITEM_SELECT} ${where} ${orderBy}`;
  const listParams = [...params];
  if (limit) {
    sql += ' LIMIT ? OFFSET ?';
    listParams.push(limit, offset);
  }
  const rows = db.prepare(sql).all(...listParams);
  res.json({ items: rows.map((r) => presentItem(r)), total });
});

app.get('/api/items/search/card', auth, (req, res) => {
  const cardNo = String(req.query.card_no || '').replace(/\s/g, '');
  if (!cardNo) return res.json({ items: [] });
  const rows = db
    .prepare(
      `${ITEM_SELECT} WHERE items.type = ? AND items.kind = 'found' AND items.card_no = ?
       ORDER BY datetime(items.created_at) DESC`
    )
    .all('水卡', cardNo);
  res.json({ items: rows.map((r) => presentItem(r)) });
});

app.get('/api/items/search/name', auth, (req, res) => {
  const name = String(req.query.name || '').trim();
  if (!name) return res.json({ items: [] });
  const rows = db
    .prepare(
      `${ITEM_SELECT} WHERE items.type = ? AND items.kind = 'found' AND items.id_name = ?
       ORDER BY datetime(items.created_at) DESC`
    )
    .all('身份证&社保卡', name);
  res.json({ items: rows.map((r) => presentItem(r)) });
});

app.get('/api/items/:id', auth, (req, res) => {
  const row = db.prepare(`${ITEM_SELECT} WHERE items.id = ?`).get(req.params.id);
  if (!row) return res.status(404).json({ message: '帖子不存在' });
  const owner = row.publisher_id === req.user.id || req.user.role === 'admin';
  if (!owner) {
    db.prepare('UPDATE items SET view_count = view_count + 1 WHERE id = ?').run(row.id);
  }
  const item = presentItem(row, { owner });
  item.view_count = (row.view_count || 0) + (owner ? 0 : 1);
  item.is_owner = row.publisher_id === req.user.id;
  item.claims_count = db
    .prepare('SELECT COUNT(*) AS c FROM claims WHERE item_id = ?')
    .get(row.id).c;
  const fav = db
    .prepare('SELECT id FROM favorites WHERE user_id = ? AND item_id = ?')
    .get(req.user.id, row.id);
  item.is_favorited = !!fav;
  if (!owner) {
    const mine = db
      .prepare(
        'SELECT id, status, message FROM claims WHERE item_id = ? AND user_id = ? ORDER BY id DESC LIMIT 1'
      )
      .get(row.id, req.user.id);
    item.my_claim = mine || null;
    const pub = db
      .prepare('SELECT id, name, avatar, campus, phone, show_phone FROM users WHERE id = ?')
      .get(row.publisher_id);
    if (pub) {
      item.publisher = {
        id: pub.id,
        name: pub.name,
        avatar: pub.avatar,
        campus: pub.campus || null,
        show_phone: !!pub.show_phone
      };
      item.publisher_phone = pub.show_phone ? pub.phone : null;
    }
  }
  res.json({ item });
});

app.post('/api/items', auth, (req, res) => {
  const b = req.body || {};
  const type = cleanStr(b.type, 20);
  if (!type) return res.status(400).json({ message: '请选择类型' });
  const kind = b.kind === 'lost' ? 'lost' : 'found';
  if (kind === 'lost' && (type === '水卡' || type === '身份证&社保卡')) {
    return res.status(400).json({ message: '寻物不支持该类型' });
  }

  let title = cleanStr(b.title, 30);
  let cardNo = null;
  let idName = null;

  if (type === '水卡') {
    cardNo = String(b.card_no || '').replace(/\s/g, '').slice(0, 32);
    if (!cardNo) return res.status(400).json({ message: '请输入完整水卡卡号' });
    title = '水卡';
  } else if (type === '身份证&社保卡') {
    idName = cleanStr(b.id_name, 12);
    if (!idName) return res.status(400).json({ message: '请输入身份证上的姓名' });
    title = title || '身份证&社保卡';
  } else {
    if (!title) return res.status(400).json({ message: '请填写物品名称' });
    if (!String(b.description || '').trim()) return res.status(400).json({ message: '请填写物品描述' });
  }

  const description = cleanStr(b.description, 200);
  const images = Array.isArray(b.images) ? b.images.slice(0, 3) : [];
  const campus = cleanStr(b.campus, 20) || null;
  const expiresAt = b.expires_at || new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();

  const info = db
    .prepare(
      `INSERT INTO items
       (type, kind, title, description, place, lost_time, color, subtype, images, card_no, card_no_masked,
        id_name, contact, publisher_id, status, extra, campus, expires_at, view_count, archived, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?, ?, 0, 0, ?)`
    )
    .run(
      type,
      kind,
      title,
      description,
      cleanStr(b.place, 20) || null,
      b.lost_time || new Date().toISOString(),
      cleanStr(b.color, 8) || null,
      cleanStr(b.subtype, 20) || null,
      JSON.stringify(images),
      cardNo,
      cardNo ? maskCard(cardNo) : null,
      idName,
      cleanStr(b.contact, 30) || req.user.phone,
      req.user.id,
      JSON.stringify(b.extra && typeof b.extra === 'object' ? b.extra : {}),
      campus,
      expiresAt,
      new Date().toISOString()
    );

  const newId = info.lastInsertRowid;
  const matches = matchItems(kind, type, cleanStr(b.color, 8), cleanStr(b.place, 20), newId, 5);
  if (matches.length > 0) {
    insertMessage(
      req.user.id,
      'match_found',
      kind === 'lost' ? '可能有人捡到了你丢的东西' : '你捡到的东西可能有人在找',
      `为「${title}」匹配到 ${matches.length} 条${kind === 'lost' ? '招领' : '寻物'}信息，去看看吧。`,
      newId
    );
  }
  const row = db.prepare(`${ITEM_SELECT} WHERE items.id = ?`).get(newId);
  res.json({ item: presentItem(row, { owner: true }), matches });
});

app.patch('/api/items/:id', auth, (req, res) => {
  const row = db.prepare('SELECT * FROM items WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ message: '帖子不存在' });
  if (row.publisher_id !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ message: '无权修改该帖子' });
  }
  const b = req.body || {};
  const isSpecial = row.type === '水卡' || row.type === '身份证&社保卡';

  let title = cleanStr(b.title, 30) || row.title;
  let cardNo = row.card_no;
  let idName = row.id_name;
  if (row.type === '水卡') {
    if (b.card_no) cardNo = String(b.card_no).replace(/\s/g, '').slice(0, 32);
    if (!cardNo) return res.status(400).json({ message: '请输入完整水卡卡号' });
    title = '水卡';
  } else if (row.type === '身份证&社保卡') {
    if (b.id_name) idName = cleanStr(b.id_name, 12);
    if (!idName) return res.status(400).json({ message: '请输入身份证上的姓名' });
    title = title || '身份证&社保卡';
  } else {
    if (!title) return res.status(400).json({ message: '请填写物品名称' });
  }
  const description = b.description === undefined ? row.description : cleanStr(b.description, 200);
  if (!isSpecial && !String(description || '').trim()) {
    return res.status(400).json({ message: '请填写物品描述' });
  }

  const images =
    b.images === undefined
      ? parseJSON(row.images, [])
      : Array.isArray(b.images)
        ? b.images.slice(0, 3)
        : [];

  db.prepare(
    `UPDATE items SET title = ?, description = ?, place = ?, lost_time = ?, color = ?, subtype = ?,
      images = ?, card_no = ?, card_no_masked = ?, id_name = ?, contact = ?, extra = ?
     WHERE id = ?`
  ).run(
    title,
    description,
    b.place === undefined ? row.place : cleanStr(b.place, 20) || null,
    b.lost_time || row.lost_time,
    b.color === undefined ? row.color : cleanStr(b.color, 8) || null,
    b.subtype === undefined ? row.subtype : cleanStr(b.subtype, 20) || null,
    JSON.stringify(images),
    cardNo,
    cardNo ? maskCard(cardNo) : null,
    idName,
    b.contact === undefined ? row.contact : cleanStr(b.contact, 30) || req.user.phone,
    b.extra && typeof b.extra === 'object' ? JSON.stringify(b.extra) : row.extra,
    row.id
  );

  const updated = db.prepare(`${ITEM_SELECT} WHERE items.id = ?`).get(row.id);
  res.json({ item: presentItem(updated, { owner: true }) });
});

app.delete('/api/items/:id', auth, (req, res) => {
  const row = db.prepare('SELECT * FROM items WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ message: '帖子不存在' });
  if (row.publisher_id !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ message: '无权删除该帖子' });
  }
  db.prepare('DELETE FROM claims WHERE item_id = ?').run(row.id);
  db.prepare('DELETE FROM reports WHERE item_id = ?').run(row.id);
  db.prepare('DELETE FROM items WHERE id = ?').run(row.id);
  res.json({ ok: true });
});

app.patch('/api/items/:id/status', auth, (req, res) => {
  const row = db.prepare('SELECT * FROM items WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ message: '帖子不存在' });
  if (row.publisher_id !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ message: '无权修改该帖子' });
  }
  const status = req.body && req.body.status;
  if (!['open', 'claimed'].includes(status)) return res.status(400).json({ message: '状态不合法' });
  db.prepare('UPDATE items SET status = ? WHERE id = ?').run(status, row.id);
  res.json({ ok: true, status });
});

/* 联系 TA / 提交认领申请 */
app.post('/api/items/:id/claim', auth, (req, res) => {
  const row = db.prepare('SELECT * FROM items WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ message: '帖子不存在' });
  if (row.publisher_id === req.user.id) {
    return res.status(400).json({ message: '这是你自己发布的帖子' });
  }
  const publisher = db.prepare('SELECT * FROM users WHERE id = ?').get(row.publisher_id);
  const message = cleanStr(req.body && req.body.message, 200);

  const existing = db
    .prepare('SELECT * FROM claims WHERE item_id = ? AND user_id = ? ORDER BY id DESC LIMIT 1')
    .get(row.id, req.user.id);

  let claim;
  if (existing) {
    if (message && message !== existing.message) {
      db.prepare('UPDATE claims SET message = ? WHERE id = ?').run(message, existing.id);
    }
    claim = db.prepare('SELECT * FROM claims WHERE id = ?').get(existing.id);
  } else {
    const info = db
      .prepare(
        'INSERT INTO claims (item_id, user_id, message, status, created_at) VALUES (?, ?, ?, ?, ?)'
      )
      .run(row.id, req.user.id, message, 'pending', new Date().toISOString());
    claim = db.prepare('SELECT * FROM claims WHERE id = ?').get(info.lastInsertRowid);
    insertMessage(
      row.publisher_id,
      'claim_received',
      '有人申请认领你的帖子',
      `${req.user.name} 申请认领「${row.title}」${message ? '，留言：' + message : ''}，快去处理吧。`,
      row.id
    );
  }

  res.json({
    publisher: {
      id: publisher ? publisher.id : null,
      name: publisher ? publisher.name : '发布者',
      show_phone: !!(publisher && publisher.show_phone),
      phone: publisher && publisher.show_phone ? publisher.phone : null
    },
    claim: { id: claim.id, status: claim.status, message: claim.message },
    item: { id: row.id, title: row.title, type: row.type, kind: row.kind }
  });
});

/* 发布者查看收到的申请 */
app.get('/api/items/:id/claims', auth, (req, res) => {
  const row = db.prepare('SELECT * FROM items WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ message: '帖子不存在' });
  if (row.publisher_id !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ message: '无权查看该申请列表' });
  }
  const rows = db
    .prepare(
      `SELECT claims.*, users.name AS applicant_name, users.phone AS applicant_phone,
              users.show_phone AS applicant_show_phone, users.student_no AS applicant_no
       FROM claims LEFT JOIN users ON users.id = claims.user_id
       WHERE claims.item_id = ? ORDER BY datetime(claims.created_at) DESC`
    )
    .all(row.id);
  res.json({
    claims: rows.map((r) => ({
      ...r,
      applicant_show_phone: !!r.applicant_show_phone,
      applicant_phone: r.applicant_show_phone ? r.applicant_phone : maskPhone(r.applicant_phone)
    }))
  });
});

app.patch('/api/claims/:id', auth, (req, res) => {
  const claim = db.prepare('SELECT * FROM claims WHERE id = ?').get(req.params.id);
  if (!claim) return res.status(404).json({ message: '申请不存在' });
  const item = db.prepare('SELECT * FROM items WHERE id = ?').get(claim.item_id);
  if (!item) return res.status(404).json({ message: '帖子不存在' });
  if (item.publisher_id !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ message: '无权处理该申请' });
  }
  const status = req.body && req.body.status;
  if (!['accepted', 'rejected'].includes(status)) {
    return res.status(400).json({ message: '状态不合法' });
  }
  db.prepare('UPDATE claims SET status = ? WHERE id = ?').run(status, claim.id);
  if (status === 'accepted') {
    db.prepare('UPDATE items SET status = ? WHERE id = ?').run('claimed', item.id);
    db.prepare(
      "UPDATE claims SET status = 'rejected' WHERE item_id = ? AND id != ? AND status = 'pending'"
    ).run(item.id, claim.id);
    insertMessage(
      claim.user_id,
      'claim_accepted',
      '你的认领申请已通过',
      `发布者已同意你认领「${item.title}」，请尽快联系 TA 取件。`,
      item.id
    );
  } else {
    insertMessage(
      claim.user_id,
      'claim_rejected',
      '你的认领申请被拒绝',
      `很遗憾，「${item.title}」的认领申请未通过。`,
      item.id
    );
  }
  res.json({ ok: true, status, item_status: status === 'accepted' ? 'claimed' : item.status });
});

/* ------------------------------ 站内聊天 ------------------------------ */
/* 解析会话的双方：发布者与申请人（需存在认领申请） */
function resolveChatPeer(itemId, me, requestedWith) {
  const item = db.prepare('SELECT * FROM items WHERE id = ?').get(itemId);
  if (!item) return { error: { status: 404, message: '帖子不存在' } };
  const isOwner = item.publisher_id === me.id;
  const peerId = isOwner ? Number(requestedWith) : item.publisher_id;
  if (!peerId) return { error: { status: 400, message: '缺少聊天对象' } };
  if (peerId === me.id) return { error: { status: 400, message: '不能和自己聊天' } };
  const applicantId = isOwner ? peerId : me.id;
  const claim = db
    .prepare('SELECT id FROM claims WHERE item_id = ? AND user_id = ? ORDER BY id DESC LIMIT 1')
    .get(item.id, applicantId);
  if (!claim && me.role !== 'admin') {
    return { error: { status: 403, message: '请先发起认领申请，再与对方聊天' } };
  }
  const peer = db.prepare('SELECT * FROM users WHERE id = ?').get(peerId);
  if (!peer) return { error: { status: 404, message: '用户不存在' } };
  return { item, peer, isOwner };
}

app.get('/api/items/:id/chat', auth, (req, res) => {
  const { error, item, peer } = resolveChatPeer(req.params.id, req.user, req.query.with);
  if (error) return res.status(error.status).json({ message: error.message });

  const rows = db
    .prepare(
      `SELECT id, from_user_id, content, created_at FROM chat_messages
       WHERE item_id = ? AND ((from_user_id = ? AND to_user_id = ?) OR (from_user_id = ? AND to_user_id = ?))
       ORDER BY id ASC`
    )
    .all(item.id, req.user.id, peer.id, peer.id, req.user.id);

  db.prepare(
    'UPDATE chat_messages SET is_read = 1 WHERE item_id = ? AND from_user_id = ? AND to_user_id = ? AND is_read = 0'
  ).run(item.id, peer.id, req.user.id);
  db.prepare(
    "UPDATE messages SET is_read = 1 WHERE user_id = ? AND type = 'chat' AND item_id = ? AND ref_id = ?"
  ).run(req.user.id, item.id, peer.id);

  res.json({
    messages: rows,
    counterpart: {
      id: peer.id,
      name: peer.name,
      avatar: peer.avatar,
      show_phone: !!peer.show_phone,
      phone: peer.show_phone ? peer.phone : null
    },
    item: { id: item.id, title: item.title, type: item.type, kind: item.kind, status: item.status }
  });
});

app.post('/api/items/:id/chat', auth, (req, res) => {
  const { error, item, peer } = resolveChatPeer(req.params.id, req.user, req.body && req.body.with);
  if (error) return res.status(error.status).json({ message: error.message });
  const content = cleanStr(req.body && req.body.content, 500);
  if (!content) return res.status(400).json({ message: '请输入消息内容' });

  const info = db
    .prepare(
      'INSERT INTO chat_messages (item_id, from_user_id, to_user_id, content, is_read, created_at) VALUES (?, ?, ?, ?, 0, ?)'
    )
    .run(item.id, req.user.id, peer.id, content, new Date().toISOString());

  const pending = db
    .prepare(
      "SELECT id FROM messages WHERE user_id = ? AND type = 'chat' AND item_id = ? AND ref_id = ? AND is_read = 0"
    )
    .get(peer.id, item.id, req.user.id);
  if (!pending) {
    insertMessage(
      peer.id,
      'chat',
      `收到一条来自${req.user.name}的消息`,
      `关于「${item.title}」：${content.slice(0, 60)}`,
      item.id,
      req.user.id
    );
  }

  res.json({ ok: true, id: info.lastInsertRowid });
});

app.get('/api/chat/conversations', auth, (req, res) => {
  const uid = req.user.id;
  const rows = db
    .prepare(
      `SELECT item_id,
              CASE WHEN from_user_id = ? THEN to_user_id ELSE from_user_id END AS peer_id,
              MAX(id) AS last_id,
              SUM(CASE WHEN to_user_id = ? AND is_read = 0 THEN 1 ELSE 0 END) AS unread
       FROM chat_messages
       WHERE from_user_id = ? OR to_user_id = ?
       GROUP BY item_id, peer_id
       ORDER BY last_id DESC`
    )
    .all(uid, uid, uid, uid);

  const list = rows.map((r) => {
    const last = db
      .prepare('SELECT content, from_user_id, created_at FROM chat_messages WHERE id = ?')
      .get(r.last_id);
    const peer = db.prepare('SELECT id, name, avatar FROM users WHERE id = ?').get(r.peer_id);
    const item = db.prepare('SELECT id, title, type FROM items WHERE id = ?').get(r.item_id);
    return {
      item_id: r.item_id,
      item_title: item ? item.title : '帖子已删除',
      item_type: item ? item.type : null,
      peer: peer ? { id: peer.id, name: peer.name, avatar: peer.avatar } : null,
      last_content: last ? last.content : '',
      from_me: last ? last.from_user_id === uid : false,
      created_at: last ? last.created_at : null,
      unread: r.unread || 0
    };
  });
  res.json({ conversations: list });
});

/* 举报 */
app.post('/api/items/:id/report', auth, (req, res) => {
  const row = db.prepare('SELECT * FROM items WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ message: '帖子不存在' });
  if (row.publisher_id === req.user.id) {
    return res.status(400).json({ message: '不能举报自己发布的帖子' });
  }
  const reason = cleanStr(req.body && req.body.reason, 100);
  if (!reason) return res.status(400).json({ message: '请选择举报原因' });
  const dup = db
    .prepare("SELECT id FROM reports WHERE item_id = ? AND user_id = ? AND status = 'pending'")
    .get(row.id, req.user.id);
  if (dup) return res.status(409).json({ message: '你已举报过该帖子，管理员会尽快处理' });
  db.prepare('INSERT INTO reports (item_id, user_id, reason, status, created_at) VALUES (?, ?, ?, ?, ?)').run(
    row.id,
    req.user.id,
    reason,
    'pending',
    new Date().toISOString()
  );
  res.json({ ok: true });
});

/* ------------------------------- mine ------------------------------ */
app.get('/api/me', auth, (req, res) => {
  const posts = db.prepare('SELECT COUNT(*) AS c FROM items WHERE publisher_id = ?').get(req.user.id).c;
  const open = db
    .prepare("SELECT COUNT(*) AS c FROM items WHERE publisher_id = ? AND status = 'open'")
    .get(req.user.id).c;
  const claimed = db
    .prepare("SELECT COUNT(*) AS c FROM items WHERE publisher_id = ? AND status = 'claimed'")
    .get(req.user.id).c;
  const pendingApplications = db
    .prepare(
      "SELECT COUNT(*) AS c FROM claims JOIN items ON items.id = claims.item_id WHERE items.publisher_id = ? AND claims.status = 'pending'"
    )
    .get(req.user.id).c;
  const myPending = db
    .prepare("SELECT COUNT(*) AS c FROM claims WHERE user_id = ? AND status = 'pending'")
    .get(req.user.id).c;
  const unreadMessages = db
    .prepare('SELECT COUNT(*) AS c FROM messages WHERE user_id = ? AND is_read = 0')
    .get(req.user.id).c;
  res.json({
    user: publicUser(req.user),
    stats: {
      posts,
      open,
      claimed,
      pending_applications: pendingApplications,
      my_pending_claims: myPending,
      unread_messages: unreadMessages
    }
  });
});

app.get('/api/me/posts', auth, (req, res) => {
  const archived = req.query.archived;
  let sql = `${ITEM_SELECT} WHERE items.publisher_id = ?`;
  const params = [req.user.id];
  if (archived === '1') {
    sql += ' AND items.archived = 1';
  } else if (archived === '0') {
    sql += ' AND items.archived = 0';
  }
  sql += ' ORDER BY datetime(items.created_at) DESC';
  const rows = db.prepare(sql).all(...params);
  res.json({ items: rows.map((r) => presentItem(r, { owner: true })) });
});

app.get('/api/me/claims', auth, (req, res) => {
  const rows = db
    .prepare(
      `SELECT claims.*, items.title AS item_title, items.type AS item_type, items.kind AS item_kind,
              items.status AS item_status, items.place AS item_place
       FROM claims LEFT JOIN items ON items.id = claims.item_id
       WHERE claims.user_id = ? ORDER BY datetime(claims.created_at) DESC`
    )
    .all(req.user.id);
  res.json({ claims: rows });
});

app.get('/api/me/applications', auth, (req, res) => {
  const rows = db
    .prepare(
      `SELECT claims.*, items.title AS item_title, items.type AS item_type, items.kind AS item_kind,
              items.status AS item_status,
              users.name AS applicant_name, users.phone AS applicant_phone,
              users.show_phone AS applicant_show_phone,
              users.student_no AS applicant_no
       FROM claims
       JOIN items ON items.id = claims.item_id
       LEFT JOIN users ON users.id = claims.user_id
       WHERE items.publisher_id = ? ORDER BY datetime(claims.created_at) DESC`
    )
    .all(req.user.id);
  res.json({
    claims: rows.map((r) => ({
      ...r,
      applicant_show_phone: !!r.applicant_show_phone,
      applicant_phone: r.applicant_show_phone ? r.applicant_phone : maskPhone(r.applicant_phone)
    }))
  });
});

/* ------------------------------- admin ----------------------------- */
app.get('/api/admin/stats', auth, adminOnly, (req, res) => {
  const total = db.prepare('SELECT COUNT(*) AS c FROM items').get().c;
  const open = db.prepare("SELECT COUNT(*) AS c FROM items WHERE status = 'open'").get().c;
  const claimed = db.prepare("SELECT COUNT(*) AS c FROM items WHERE status = 'claimed'").get().c;
  const users = db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'user'").get().c;
  const pendingReportCount = db
    .prepare("SELECT COUNT(*) AS c FROM reports WHERE status = 'pending'")
    .get().c;
  res.json({ stats: { total, open, claimed, users, pending_reports: pendingReportCount } });
});

app.get('/api/admin/items', auth, adminOnly, (req, res) => {
  const rows = db.prepare(`${ITEM_SELECT} ORDER BY datetime(items.created_at) DESC`).all();
  res.json({ items: rows.map((r) => presentItem(r, { admin: true })) });
});

app.get('/api/admin/items/:id', auth, adminOnly, (req, res) => {
  const row = db.prepare(`${ITEM_SELECT} WHERE items.id = ?`).get(req.params.id);
  if (!row) return res.status(404).json({ message: '帖子不存在' });
  res.json({ item: presentItem(row, { admin: true }) });
});

app.get('/api/admin/reports', auth, adminOnly, (req, res) => {
  const rows = db
    .prepare(
      `SELECT reports.*, items.title AS item_title, items.type AS item_type, items.kind AS item_kind,
              items.status AS item_status,
              users.name AS reporter_name, users.student_no AS reporter_no
       FROM reports
       LEFT JOIN items ON items.id = reports.item_id
       LEFT JOIN users ON users.id = reports.user_id
       ORDER BY CASE reports.status WHEN 'pending' THEN 0 ELSE 1 END, datetime(reports.created_at) DESC`
    )
    .all();
  res.json({ reports: rows });
});

app.patch('/api/admin/reports/:id', auth, adminOnly, (req, res) => {
  const report = db.prepare('SELECT * FROM reports WHERE id = ?').get(req.params.id);
  if (!report) return res.status(404).json({ message: '举报不存在' });
  const status = req.body && req.body.status;
  if (!['resolved', 'dismissed'].includes(status)) {
    return res.status(400).json({ message: '状态不合法' });
  }
  db.prepare('UPDATE reports SET status = ? WHERE id = ?').run(status, report.id);
  if (status === 'resolved') {
    insertMessage(
      report.user_id,
      'report_resolved',
      '你举报的帖子已处理',
      '你提交的举报已由管理员处理，感谢反馈。',
      report.item_id
    );
  }
  res.json({ ok: true, status });
});

app.get('/api/admin/users', auth, adminOnly, (req, res) => {
  const rows = db
    .prepare(
      `SELECT users.*, (SELECT COUNT(*) FROM items WHERE publisher_id = users.id) AS post_count
       FROM users ORDER BY datetime(created_at) DESC`
    )
    .all();
  res.json({
    users: rows.map((u) => ({ ...publicUser(u), post_count: u.post_count }))
  });
});

app.delete('/api/admin/users/:id', auth, adminOnly, (req, res) => {
  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!target) return res.status(404).json({ message: '用户不存在' });
  if (target.role === 'admin') return res.status(400).json({ message: '不能删除管理员账号' });
  db.prepare('DELETE FROM claims WHERE user_id = ?').run(target.id);
  db.prepare('DELETE FROM claims WHERE item_id IN (SELECT id FROM items WHERE publisher_id = ?)').run(
    target.id
  );
  db.prepare('DELETE FROM reports WHERE user_id = ?').run(target.id);
  db.prepare('DELETE FROM reports WHERE item_id IN (SELECT id FROM items WHERE publisher_id = ?)').run(
    target.id
  );
  db.prepare('DELETE FROM items WHERE publisher_id = ?').run(target.id);
  db.prepare('DELETE FROM users WHERE id = ?').run(target.id);
  res.json({ ok: true });
});

/* ----------------------------- messages ---------------------------- */
app.get('/api/messages', auth, (req, res) => {
  const limit = Math.min(parseInt(req.query.limit, 10) || 20, 50);
  const offset = parseInt(req.query.offset, 10) || 0;
  const rows = db
    .prepare(
      'SELECT * FROM messages WHERE user_id = ? ORDER BY datetime(created_at) DESC LIMIT ? OFFSET ?'
    )
    .all(req.user.id, limit, offset);
  const total = db.prepare('SELECT COUNT(*) AS c FROM messages WHERE user_id = ?').get(req.user.id).c;
  res.json({ messages: rows, total });
});

app.get('/api/messages/unread-count', auth, (req, res) => {
  const c = db
    .prepare('SELECT COUNT(*) AS c FROM messages WHERE user_id = ? AND is_read = 0')
    .get(req.user.id).c;
  res.json({ count: c });
});

app.patch('/api/messages/read-all', auth, (req, res) => {
  db.prepare('UPDATE messages SET is_read = 1 WHERE user_id = ? AND is_read = 0').run(req.user.id);
  res.json({ ok: true });
});

app.patch('/api/messages/:id/read', auth, (req, res) => {
  const msg = db.prepare('SELECT * FROM messages WHERE id = ?').get(req.params.id);
  if (!msg || msg.user_id !== req.user.id) return res.status(404).json({ message: '消息不存在' });
  db.prepare('UPDATE messages SET is_read = 1 WHERE id = ?').run(msg.id);
  res.json({ ok: true });
});

/* --------------------------- match / 推荐 -------------------------- */
app.get('/api/items/:id/match', auth, (req, res) => {
  const row = db.prepare('SELECT * FROM items WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ message: '帖子不存在' });
  const matches = matchItems(row.kind, row.type, row.color, row.place, row.id, 6);
  res.json({ matches });
});

// 当前用户所有进行中帖子的智能匹配聚合（首页展示）
app.get('/api/me/matches', auth, (req, res) => {
  const mine = db
    .prepare(
      "SELECT id, kind, type, color, place, title FROM items WHERE publisher_id = ? AND status = 'open' AND archived = 0 ORDER BY datetime(created_at) DESC LIMIT 10"
    )
    .all(req.user.id);
  const seen = new Set();
  const matches = [];
  for (const my of mine) {
    const found = matchItems(my.kind, my.type, my.color, my.place, my.id, 3);
    for (const m of found) {
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      matches.push({ ...m, matched_item_id: my.id, matched_item_title: my.title, matched_item_kind: my.kind });
      if (matches.length >= 6) break;
    }
    if (matches.length >= 6) break;
  }
  res.json({ matches });
});

/* ----------------------------- favorites --------------------------- */
app.post('/api/items/:id/favorite', auth, (req, res) => {
  const row = db.prepare('SELECT * FROM items WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ message: '帖子不存在' });
  db.prepare('INSERT OR IGNORE INTO favorites (user_id, item_id, created_at) VALUES (?, ?, ?)').run(
    req.user.id,
    row.id,
    new Date().toISOString()
  );
  res.json({ ok: true, favorited: true });
});

app.delete('/api/items/:id/favorite', auth, (req, res) => {
  db.prepare('DELETE FROM favorites WHERE user_id = ? AND item_id = ?').run(req.user.id, req.params.id);
  res.json({ ok: true, favorited: false });
});

app.get('/api/me/favorites', auth, (req, res) => {
  const rows = db
    .prepare(
      `${ITEM_SELECT} JOIN favorites ON favorites.item_id = items.id
       WHERE favorites.user_id = ? ORDER BY datetime(favorites.created_at) DESC`
    )
    .all(req.user.id);
  res.json({ items: rows.map((r) => presentItem(r)) });
});

/* ------------------------ lifecycle 生命周期 ----------------------- */
app.patch('/api/items/:id/lifecycle', auth, (req, res) => {
  const row = db.prepare('SELECT * FROM items WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ message: '帖子不存在' });
  if (row.publisher_id !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ message: '无权操作该帖子' });
  }
  const action = req.body && req.body.action;
  if (!['found', 'returned', 'archive', 'unarchive'].includes(action)) {
    return res.status(400).json({ message: '操作不合法' });
  }
  if (action === 'found') {
    // 寻物帖：已找到
    db.prepare('UPDATE items SET status = ?, archived = 1 WHERE id = ?').run('claimed', row.id);
  } else if (action === 'returned') {
    // 招领帖：已归还
    db.prepare('UPDATE items SET status = ?, archived = 1 WHERE id = ?').run('claimed', row.id);
  } else if (action === 'archive') {
    db.prepare('UPDATE items SET archived = 1 WHERE id = ?').run(row.id);
  } else {
    db.prepare('UPDATE items SET archived = 0 WHERE id = ?').run(row.id);
  }
  res.json({ ok: true, action });
});

/* ------------------------------ upload ----------------------------- */
function saveBase64Image(b64) {
  const match = String(b64 || '').match(/^data:image\/(\w+);base64,(.+)$/);
  if (!match) throw new Error('图片格式不支持');
  const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
  const data = Buffer.from(match[2], 'base64');
  if (data.length > 8 * 1024 * 1024) throw new Error('图片过大');
  const name = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, name), data);
  return `/uploads/${name}`;
}

app.post('/api/upload', auth, (req, res) => {
  try {
    const url = saveBase64Image(req.body && req.body.image);
    res.json({ url });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

app.post('/api/auth/avatar', auth, (req, res) => {
  try {
    const url = saveBase64Image(req.body && req.body.image);
    db.prepare('UPDATE users SET avatar = ? WHERE id = ?').run(url, req.user.id);
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    res.json({ user: publicUser(user), avatar: url });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

/* ---------------------------- password ---------------------------- */
app.post('/api/auth/password', auth, (req, res) => {
  const { oldPassword, newPassword } = req.body || {};
  if (!oldPassword || !newPassword) return res.status(400).json({ message: '请填写原密码和新密码' });
  if (String(newPassword).length < 6) return res.status(400).json({ message: '新密码至少 6 位' });
  if (!bcrypt.compareSync(String(oldPassword), req.user.password)) {
    return res.status(400).json({ message: '原密码不正确' });
  }
  db.prepare('UPDATE users SET password = ? WHERE id = ?').run(
    bcrypt.hashSync(String(newPassword), 10),
    req.user.id
  );
  res.json({ ok: true });
});

/* --------------------------- trending ----------------------------- */
app.get('/api/trending', auth, (req, res) => {
  const hot = db
    .prepare(
      `${ITEM_SELECT} WHERE items.archived = 0 ORDER BY items.view_count DESC, datetime(items.created_at) DESC LIMIT 6`
    )
    .all()
    .map((r) => presentItem(r));
  const colors = db
    .prepare(
      "SELECT color AS name, COUNT(*) AS count FROM items WHERE color IS NOT NULL AND color != '' GROUP BY color ORDER BY count DESC LIMIT 8"
    )
    .all();
  res.json({ hot, keywords: colors });
});

/* ----------------------------- export ----------------------------- */
app.get('/api/admin/export', auth, adminOnly, (req, res) => {
  const scope = req.query.scope || 'items';
  const escape = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
  let lines = [];
  if (scope === 'users') {
    lines.push(['学号', '姓名', '手机号', '角色', '发布数', '注册时间'].join(','));
    const rows = db
      .prepare(
        `SELECT users.*, (SELECT COUNT(*) FROM items WHERE publisher_id = users.id) AS post_count
         FROM users ORDER BY datetime(created_at) DESC`
      )
      .all();
    rows.forEach((u) =>
      lines.push(
        [u.student_no, u.name, u.phone, u.role, u.post_count, u.created_at].map(escape).join(',')
      )
    );
  } else {
    lines.push(['ID', '类型', '招领/寻物', '标题', '地点', '颜色', '状态', '浏览量', '发布者', '发布时间'].join(','));
    const rows = db
      .prepare(
        `${ITEM_SELECT} ORDER BY datetime(items.created_at) DESC`
      )
      .all();
    rows.forEach((r) =>
      lines.push(
        [r.id, r.type, r.kind, r.title, r.place, r.color, r.status, r.view_count, r.publisher_name, r.created_at]
          .map(escape)
          .join(',')
      )
    );
  }
  res.type('text/csv').setHeader('Content-Disposition', `attachment; filename=${scope}.csv`);
  res.send('\uFEFF' + lines.join('\n'));
});

/* 自动归档：过期的 open 帖子标记为 archived */
function archiveExpired() {
  const now = new Date().toISOString();
  db.prepare(
    "UPDATE items SET archived = 1 WHERE status = 'open' AND archived = 0 AND expires_at IS NOT NULL AND expires_at < ?"
  ).run(now);
}
archiveExpired();
setInterval(archiveExpired, 60 * 60 * 1000);

/* 健康检查 + 根路径提示，避免用户误访问后端端口看到 Cannot GET */
app.get('/health', (req, res) => res.json({ ok: true, uptime: process.uptime() }));

/* 生产环境：若已构建前端，则由同一端口托管静态页面（单服务部署） */
const CLIENT_DIST = path.join(__dirname, '..', 'client', 'dist');
const hasClient = fs.existsSync(path.join(CLIENT_DIST, 'index.html'));

if (!hasClient) app.get('/', (req, res) => {
  res.type('html').send(
    `<!doctype html><meta charset="utf-8"><title>校园失物招领 · API</title>
     <style>
       body{font-family:-apple-system,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;
            max-width:520px;margin:10vh auto;padding:32px;color:#17181A;background:#F6F7F9;line-height:1.7}
       .card{background:#fff;border-radius:14px;padding:28px;box-shadow:0 2px 10px rgba(23,24,26,.05)}
       h1{margin:0 0 8px;font-size:20px;font-weight:600}
       p{margin:6px 0;color:#8A8F99;font-size:14px}
       a{color:#3B6EF6;text-decoration:none}
       code{background:#F6F7F9;padding:2px 6px;border-radius:4px;font-size:13px}
       .api{margin-top:14px;padding:14px;background:#F6F7F9;border-radius:10px;font-size:13px;color:#17181A}
     </style>
     <div class="card">
       <h1>👋 这里是后端 API</h1>
       <p>你打开了后端端口 <code>:${PORT}</code>。前端页面请访问 <a href="http://localhost:5173">http://localhost:5173</a>。</p>
       <div class="api">
         <div>✅ 健康检查：<code>GET /health</code></div>
         <div>🔌 所有接口以 <code>/api/</code> 开头</div>
         <div>🌐 前端：Vite http://localhost:5173</div>
       </div>
     </div>`
  );
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ message: '服务器开小差了' });
});

if (hasClient) {
  app.use(express.static(CLIENT_DIST, { index: false, maxAge: '1h' }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) return next();
    res.sendFile(path.join(CLIENT_DIST, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`[server] http://localhost:${PORT}`);
});
