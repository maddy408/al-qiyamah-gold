// src/index.js
import { DurableObject } from "cloudflare:workers";

// src/lib.js
var HttpError = class extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
};
var fail = (message, status = 400) => {
  throw new HttpError(message, status);
};
var ok = (data = {}) => Response.json({ success: true, ...data }, { headers: { "Cache-Control": "no-store" } });
var PURITIES = ["24K", "22K", "20K", "18K"];
var ist = (ms = Date.now()) => new Date(ms + 330 * 6e4).toISOString().slice(0, 19).replace("T", " ");
var today = () => ist().slice(0, 10);
var isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && (/* @__PURE__ */ new Date(s + "T00:00:00Z")).toISOString().slice(0, 10) === s;
function monthsAgo(date, n) {
  const [y, m, d] = date.split("-").map(Number), last = new Date(Date.UTC(y, m - n, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 - n, Math.min(d, last))).toISOString().slice(0, 10);
}
var clean = (v) => v == null ? "" : String(v).replace(/<[^>]*>/g, "").trim();
var orNull = (v) => clean(v) || null;
var truthy = (v) => !(v == null || v === false || v === 0 || v === "" || v === "0" || Array.isArray(v) && !v.length);
var int = (v) => {
  const n = parseInt(v, 10);
  return Number.isSafeInteger(n) ? n : 0;
};
var optInt = (v) => int(v) || null;
var maskId = (v) => v ? "X".repeat(Math.max(0, v.length - 4) || v.length) + (v.length > 4 ? v.slice(-4) : "") : v;
function round(x, d) {
  const n = Number(Math.abs(Number(x)).toPrecision(15));
  if (!Number.isFinite(n)) return NaN;
  if (n < 1e-6) return 0;
  return Math.sign(Number(x)) * Number(Math.round(Number(n + "e" + d)) + "e-" + d);
}
var DEC = { rate_per_gram: 2, amount: 2, calculated_total: 2, final_amount: 2, estimated_amount: 2, total_amount: 2, gross_weight: 3, stone_weight: 3, net_weight: 3, total_gross_weight: 3, total_stone_weight: 3, total_net_weight: 3, grams: 3 };
function row(r) {
  if (r) {
    for (const k in r) if (k in DEC && r[k] != null) r[k] = Number(r[k]).toFixed(DEC[k]);
  }
  return r;
}
var rows = (l) => {
  l.forEach(row);
  return l;
};
var ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
var TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
var two = (n) => n < 20 ? ONES[n] : (TENS[Math.floor(n / 10)] + " " + ONES[n % 10]).trim();
function rupees(n) {
  const crore = Math.floor(n / 1e7), lakh = Math.floor(n % 1e7 / 1e5), th = Math.floor(n % 1e5 / 1e3), h = Math.floor(n % 1e3 / 100), r = n % 100;
  const out = [];
  if (crore) out.push((crore > 99 ? rupees(crore) : two(crore)) + " Crore");
  if (lakh) out.push(two(lakh) + " Lakh");
  if (th) out.push(two(th) + " Thousand");
  if (h) out.push(ONES[h] + " Hundred");
  if (r) out.push((out.length ? "and " : "") + two(r));
  return out.join(" ");
}
function toWords(amount) {
  const p = Math.round(round(amount, 2) * 100), r = Math.floor(p / 100), paise = p % 100;
  return (rupees(r) || "Zero") + " Rupees" + (paise ? " and " + two(paise) + " Paise" : "") + " Only";
}
function formatINR(amount) {
  const [i, d] = round(amount, 2).toFixed(2).split(".");
  return "₹" + (i.length > 3 ? i.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," : "") + i.slice(-3) + "." + d;
}
function csv(lines, name, bom = false) {
  const cell = (v) => {
    let s = v == null ? "" : String(v);
    if (/^[=+\-@]/.test(s) && !/^[+-]?[\d.]+$/.test(s)) s = "'" + s;
    return /[",\s]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  return new Response((bom ? "\uFEFF" : "") + lines.map((l) => l.map(cell).join(",") + "\n").join(""), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "no-store" } });
}
var auditStmt = (c, userId, action, type, id = null, details = null) => c.db.prepare("INSERT INTO audit_log (user_id, action, entity_type, entity_id, details, ip_address, created_at) VALUES (?1,?2,?3,?4,?5,?6,?7)").bind(userId, action, type, id == null ? null : String(id), details && Object.keys(details).length ? JSON.stringify(details) : null, c.ip, ist());

// src/auth.js
var enc = new TextEncoder();
var HOURS = 8;
var MAX_FAILS = 5;
var LOCK_MIN = 15;
var ROUNDS = 6;
var hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
var unhex = (s) => Uint8Array.from(s.match(/../g) || [], (x) => parseInt(x, 16));
var randomHex = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
var tokenHash = async (t) => hex(await crypto.subtle.digest("SHA-256", enc.encode(t)));
async function derive(password, salt, rounds) {
  let k = enc.encode(password);
  for (let i = 0; i < rounds; i++) {
    const key = await crypto.subtle.importKey("raw", k, "PBKDF2", false, ["deriveBits"]);
    k = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", iterations: 1e5, salt: new Uint8Array([...salt, i]) }, key, 256));
  }
  return hex(k);
}
async function hashPassword(p) {
  const salt = randomHex(16);
  return `pbkdf2$${ROUNDS}$${salt}$${await derive(p, unhex(salt), ROUNDS)}`;
}
var same = (a, b) => {
  let d = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1));
  return d === 0;
};
async function checkPassword(p, stored) {
  const [k, r, salt, h] = String(stored || `pbkdf2$${ROUNDS}$${"00".repeat(16)}$x`).split("$");
  const got = await derive(p, unhex(salt), +r || ROUNDS);
  return k === "pbkdf2" && !!stored && same(got, h);
}
var publicUser = (u) => ({ id: u.id, name: u.name, username: u.username, role: u.role, branch_id: u.branch_id });
var bearer = (c) => (c.request.headers.get("Authorization") || "").match(/^Bearer\s+(.+)$/i)?.[1].trim();
async function requireUser(c) {
  const token = bearer(c);
  if (!token) fail("Unauthorized", 401);
  const id = await tokenHash(token);
  const r = await c.db.prepare("SELECT s.last_activity, u.id, u.name, u.username, u.role, u.branch_id, u.is_active FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?1").bind(id).first();
  if (!r || !r.is_active) fail("Unauthorized", 401);
  if (r.last_activity + HOURS * 36e5 < Date.now()) {
    await c.db.prepare("DELETE FROM sessions WHERE id = ?1").bind(id).run();
    fail("Session expired", 401);
  }
  if (Date.now() - r.last_activity > 6e4) await c.db.prepare("UPDATE sessions SET last_activity = ?2 WHERE id = ?1").bind(id, Date.now()).run();
  c.sessionId = id;
  return publicUser(r);
}
async function requireAdmin(c) {
  const u = await requireUser(c);
  if (u.role !== "admin") fail("Forbidden: admin only", 403);
  return u;
}
async function login(c) {
  const username = clean(c.input.username), password = String(c.input.password ?? "");
  if (!username || !password) fail("Username and password are required", 422);
  const since = Date.now() - LOCK_MIN * 6e4;
  const [f, q] = await c.db.batch([
    c.db.prepare("SELECT COUNT(*) AS n FROM login_attempts WHERE username = ?1 AND ip_address = ?2 AND attempted_at > ?3").bind(username.toLowerCase(), c.ip, since),
    c.db.prepare("SELECT * FROM users WHERE username = ?1 COLLATE NOCASE").bind(username)
  ]);
  if (f.results[0].n >= MAX_FAILS) fail(`Too many failed attempts. Try again in ${LOCK_MIN} minutes.`, 429);
  let user = q.results[0], valid = false;
  const first = user && user.role === "admin" && !user.password_hash;
  if (first) {
    const init = c.env.ADMIN_INITIAL_PASSWORD || c.env.ADMIN_PASSWORD;
    if (!init || init.length < 12) fail("Admin is not set up yet. Add the ADMIN_PASSWORD secret (12 or more characters) in Cloudflare.", 503);
    valid = same(await tokenHash(password), await tokenHash(init));
    if (valid) await c.db.prepare("UPDATE users SET password_hash = ?2 WHERE id = ?1 AND password_hash = ''").bind(user.id, await hashPassword(password)).run();
  } else valid = await checkPassword(password, user?.password_hash) && !!user?.is_active;
  if (!valid || !user.is_active) {
    await c.db.batch([c.db.prepare("DELETE FROM login_attempts WHERE attempted_at <= ?1").bind(since), c.db.prepare("INSERT INTO login_attempts (username, ip_address, attempted_at) VALUES (?1,?2,?3)").bind(username.toLowerCase(), c.ip, Date.now())]);
    fail("Invalid username or password", 401);
  }
  const token = randomHex(32);
  await c.db.batch([
    c.db.prepare("DELETE FROM sessions WHERE last_activity < ?1").bind(Date.now() - HOURS * 36e5),
    c.db.prepare("INSERT INTO sessions (id, user_id, ip_address, user_agent, last_activity, created_at) VALUES (?1,?2,?3,?4,?5,?6)").bind(await tokenHash(token), user.id, c.ip, (c.request.headers.get("User-Agent") || "").slice(0, 255), Date.now(), ist()),
    c.db.prepare("UPDATE users SET last_login_at = ?2 WHERE id = ?1").bind(user.id, ist()),
    auditStmt(c, user.id, "login", "user", user.id)
  ]);
  return ok({ token, session_lifetime_min: HOURS * 60, user: publicUser(user) });
}
async function logout(c) {
  const u = await requireUser(c);
  await c.db.batch([c.db.prepare("DELETE FROM sessions WHERE id = ?1").bind(c.sessionId), auditStmt(c, u.id, "logout", "user", u.id)]);
  return ok();
}
var me = async (c) => ok({ user: await requireUser(c), session_lifetime_min: HOURS * 60 });
async function changePassword(c) {
  const u = await requireUser(c), next = String(c.input.new_password ?? "");
  if (next.length < 8) fail("New password must be at least 8 characters", 422);
  const r = await c.db.prepare("SELECT password_hash FROM users WHERE id = ?1").bind(u.id).first();
  if (!await checkPassword(String(c.input.current_password ?? ""), r.password_hash)) fail("Current password is incorrect", 401);
  await c.db.batch([
    c.db.prepare("UPDATE users SET password_hash = ?2, updated_at = ?3 WHERE id = ?1").bind(u.id, await hashPassword(next), ist()),
    c.db.prepare("DELETE FROM sessions WHERE user_id = ?1 AND id <> ?2").bind(u.id, c.sessionId),
    auditStmt(c, u.id, "change_password", "user", u.id)
  ]);
  return ok();
}

// src/files.js
var MAX = 5 * 1024 * 1024;
var EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };
function sniff(b) {
  const s = String.fromCharCode(...b.subarray(0, 12));
  if (b[0] === 255 && b[1] === 216 && b[2] === 255) return "image/jpeg";
  if (s.startsWith("PNG\r\n\n")) return "image/png";
  if (s.startsWith("RIFF") && s.slice(8, 12) === "WEBP") return "image/webp";
  return s.startsWith("%PDF-") ? "application/pdf" : "";
}
async function put(c, bytes, dir, imageOnly) {
  if (!bytes.length) fail("Upload failed", 422);
  if (bytes.length > MAX) fail("File too large (max 5MB)", 422);
  const type = sniff(bytes);
  if (!EXT[type] || imageOnly && type === "application/pdf") fail("Unsupported file type", 422);
  const path = `${dir}/${ist().slice(0, 7).replace("-", "/")}/${randomHex(16)}.${EXT[type]}`;
  await c.env.PHOTOS.put(path, bytes, { metadata: { type } });
  return path;
}
async function store(c, field, dir, dataUrl) {
  const f = c.files[field];
  if (f && f.size > MAX) fail("File too large (max 5MB)", 422);
  if (f && f.size) return put(c, new Uint8Array(await f.arrayBuffer()), dir, false);
  if (!dataUrl) return null;
  const m = String(dataUrl).match(/^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!m) fail("Unsupported image data format", 422);
  if (m[1].length > MAX * 1.4) fail("File too large (max 5MB)", 422);
  let bin;
  try {
    bin = atob(m[1]);
  } catch {
    fail("Invalid image data", 422);
  }
  return put(c, Uint8Array.from(bin, (x) => x.charCodeAt(0)), dir, true);
}
async function serve(c, path) {
  await requireUser(c);
  if (!/^[a-z_]+\/\d{4}\/\d{2}\/[0-9a-f]{32}\.(jpg|png|webp|pdf)$/.test(path)) fail("Invalid path", 400);
  const { value, metadata } = await c.env.PHOTOS.getWithMetadata(path, "stream");
  if (!value) fail("File not found", 404);
  return new Response(value, { headers: { "Content-Type": metadata?.type || "application/octet-stream", "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" } });
}

// src/customers.js
var FIELDS = ["name", "occupation", "dob", "address", "mobile", "email", "id_proof_type", "id_proof_number", "address_proof_type", "address_proof_number"];
var NEXT_AQG = "UPDATE customer_counters SET last_number = last_number + 1 WHERE id = 1";
var NEW_CUSTOMER = `INSERT INTO customers (aqg_no, ${FIELDS.join(", ")}, photo_path, home_branch_id, created_by, created_at, updated_at) SELECT COALESCE(?15, 'AQG' || printf('%06d', last_number)), ?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?14 FROM customer_counters WHERE id = 1`;
var customerValues = (d) => FIELDS.map((k) => d[k]);
function validate(i) {
  const name = clean(i.name), mobile = clean(i.mobile), dob = truthy(i.dob) ? String(i.dob).slice(0, 10) : null;
  if (!name) fail("Customer name is required", 422);
  if (!/^[0-9]{10}$/.test(mobile)) fail("Mobile number must be 10 digits", 422);
  if (dob && !isDate(dob)) fail("Date of birth is not a valid date", 422);
  return { aqg_no: orNull(i.aqg_no), name, mobile, dob, ...Object.fromEntries(FIELDS.filter((k) => !["name", "mobile", "dob"].includes(k)).map((k) => [k, orNull(i[k])])) };
}
function photoStmts(c, customer, type, path, billUuid, userId) {
  if (!path) return [];
  const cust = typeof customer === "number" ? "?1" : "(SELECT customer_id FROM bills WHERE uuid = ?1)";
  return [
    c.db.prepare(`UPDATE customers SET ${type}_photo_path = ?2 WHERE id = ${cust}`).bind(customer, path),
    c.db.prepare(`INSERT INTO customer_photos (customer_id, bill_id, photo_type, photo_path, created_by, created_at) VALUES (${cust}, (SELECT id FROM bills WHERE uuid = ?2), ?3, ?4, ?5, ?6)`).bind(customer, billUuid, type, path, userId, ist())
  ];
}
var find = async (c, id) => await c.db.prepare("SELECT * FROM customers WHERE id = ?1").bind(id).first() || fail("Customer not found", 404);
async function noDuplicate(c, mobile, except = 0) {
  const d = await c.db.prepare("SELECT aqg_no FROM customers WHERE mobile = ?1 AND id <> ?2 LIMIT 1").bind(mobile, except).first();
  if (d) fail(`A customer with this mobile number already exists (${d.aqg_no})`, 409);
}
async function list(c) {
  await requireUser(c);
  const q = (c.query.get("q") || "").trim(), page = Math.max(1, int(c.query.get("page")) || 1), per = Math.min(1e4, Math.max(1, int(c.query.get("per_page")) || 25));
  const W = "WHERE (?1 = '' OR instr(lower(c.name), lower(?1)) OR instr(c.mobile, ?1) OR instr(lower(c.aqg_no), lower(?1)))";
  const [n, r] = await c.db.batch([
    c.db.prepare(`SELECT COUNT(*) AS n FROM customers c ${W}`).bind(q),
    c.db.prepare(`SELECT c.*, b.name AS home_branch_name FROM customers c LEFT JOIN branches b ON b.id = c.home_branch_id ${W} ORDER BY c.created_at DESC, c.id DESC LIMIT ?2 OFFSET ?3`).bind(q, per, (page - 1) * per)
  ]);
  for (const x of r.results) {
    x.id_proof_number = maskId(x.id_proof_number);
    x.address_proof_number = maskId(x.address_proof_number);
  }
  return ok({ customers: r.results, total: n.results[0].n, page, per_page: per });
}
async function lookup(c, mobile) {
  await requireUser(c);
  return ok({ customer: await c.db.prepare("SELECT * FROM customers WHERE mobile = ?1 ORDER BY created_at DESC, id DESC LIMIT 1").bind(mobile).first() });
}
async function get(c, id) {
  await requireUser(c);
  const customer = await find(c, id);
  return ok({ customer, photos: (await c.db.prepare("SELECT id, bill_id, photo_type, photo_path, created_at FROM customer_photos WHERE customer_id = ?1 ORDER BY created_at DESC, id DESC").bind(id).all()).results });
}
async function history(c, id) {
  await requireUser(c);
  const { results } = await c.db.prepare("SELECT bi.id, bi.uuid, bi.bill_no, bi.branch_id, b.name AS branch_name, bi.bill_date, bi.final_amount, bi.status FROM bills bi LEFT JOIN branches b ON b.id = bi.branch_id WHERE bi.customer_id = ?1 ORDER BY bi.bill_date DESC, bi.id DESC").bind(id).all();
  results.forEach((r) => {
    r.final_amount = Number(r.final_amount).toFixed(2);
  });
  return ok({ bills: results });
}
async function create(c) {
  const u = await requireUser(c), d = validate(c.input);
  await noDuplicate(c, d.mobile);
  if (d.aqg_no && await c.db.prepare("SELECT 1 FROM customers WHERE aqg_no = ?1").bind(d.aqg_no).first()) fail("This AQG number is already used", 409);
  const photo = await store(c, "photo", "photos"), cp = await store(c, "customer_photo", "photos"), jp = await store(c, "jewellery_photo", "photos");
  const res = await c.db.batch([
    ...d.aqg_no ? [] : [c.db.prepare(NEXT_AQG)],
    c.db.prepare(NEW_CUSTOMER + " RETURNING id, aqg_no").bind(...customerValues(d), photo, u.branch_id ?? optInt(c.input.branch_id), u.id, ist(), d.aqg_no)
  ]);
  const { id, aqg_no } = res.at(-1).results[0];
  await c.db.batch([...photoStmts(c, id, "customer", cp, null, u.id), ...photoStmts(c, id, "jewellery", jp, null, u.id), auditStmt(c, u.id, "create", "customer", id, { aqg_no })]);
  return ok({ id, aqg_no });
}
async function update(c, id) {
  const u = await requireUser(c), old = await find(c, id);
  const d = validate(Object.fromEntries(FIELDS.map((k) => [k, k in c.input ? c.input[k] : old[k]])));
  for (const k of ["id_proof_number", "address_proof_number"]) if (old[k] && d[k] === maskId(old[k])) d[k] = old[k];
  await noDuplicate(c, d.mobile, id);
  const photo = await store(c, "photo", "photos"), cp = await store(c, "customer_photo", "photos"), jp = await store(c, "jewellery_photo", "photos");
  await c.db.batch([
    c.db.prepare(`UPDATE customers SET ${FIELDS.map((k, i) => `${k} = ?${i + 1}`).join(", ")}, photo_path = COALESCE(?11, photo_path), updated_at = ?12 WHERE id = ?13`).bind(...customerValues(d), photo, ist(), id),
    ...photoStmts(c, id, "customer", cp, null, u.id),
    ...photoStmts(c, id, "jewellery", jp, null, u.id),
    auditStmt(c, u.id, "update", "customer", id)
  ]);
  return ok();
}
async function uploadPhotos(c, id) {
  const u = await requireUser(c);
  await find(c, id);
  const cp = await store(c, "customer_photo", "photos"), jp = await store(c, "jewellery_photo", "photos");
  const up = { ...cp && { customer_photo_path: cp }, ...jp && { jewellery_photo_path: jp } };
  if (!cp && !jp) fail("Please select at least one photo to upload", 422);
  await c.db.batch([...photoStmts(c, id, "customer", cp, null, u.id), ...photoStmts(c, id, "jewellery", jp, null, u.id), auditStmt(c, u.id, "update_photos", "customer", id, up)]);
  return ok(up);
}
async function remove(c, id) {
  const u = await requireUser(c), x = await find(c, id);
  if (await c.db.prepare("SELECT 1 FROM bills WHERE customer_id = ?1 LIMIT 1").bind(id).first()) fail("Cannot delete customer with existing bills", 409);
  await c.db.batch([c.db.prepare("DELETE FROM customer_photos WHERE customer_id = ?1").bind(id), c.db.prepare("DELETE FROM customers WHERE id = ?1").bind(id), auditStmt(c, u.id, "delete", "customer", id, { aqg_no: x.aqg_no, name: x.name })]);
  return ok();
}
async function exportCsv(c) {
  await requireUser(c);
  const K = ["aqg_no", "name", "mobile", "email", "occupation", "dob", "address", "id_proof_type", "id_proof_number", "address_proof_type", "address_proof_number", "created_at"];
  const { results } = await c.db.prepare(`SELECT ${K.join(", ")} FROM customers ORDER BY created_at DESC, id DESC`).all();
  return csv([["AQG No", "Name", "Mobile", "Email", "Occupation", "DOB", "Address", "ID Proof Type", "ID Proof Number", "Address Proof Type", "Address Proof Number", "Created At"], ...results.map((r) => K.map((k) => r[k]))], `customers_${today()}.csv`, true);
}
async function importRows(c) {
  const u = await requireUser(c), list3 = c.input.rows;
  if (!Array.isArray(list3) || !list3.length) fail("No customer rows provided for import", 422);
  if (list3.length > 3e3) fail("Please import at most 3000 customers at a time", 422);
  const errors = [], good = [], seen = /* @__PURE__ */ new Set();
  let skipped = 0;
  list3.forEach((r, i) => {
    const name = clean(r?.name), mobile = String(r?.mobile ?? "").replace(/\D+/g, ""), dob = truthy(r?.dob) ? String(r.dob).slice(0, 10) : null;
    if (!name || !/^[0-9]{10}$/.test(mobile)) return errors.push(`Row ${i + 1}: Name and valid 10-digit mobile are required`);
    if (dob && !isDate(dob)) return errors.push(`Row ${i + 1}: DOB must be YYYY-MM-DD`);
    if (seen.has(mobile)) return skipped++;
    seen.add(mobile);
    good.push({ ...Object.fromEntries(FIELDS.map((k) => [k, orNull(r[k])])), name, mobile, dob });
  });
  const have = new Set((await c.db.prepare("SELECT mobile FROM customers WHERE mobile IN (SELECT value FROM json_each(?1))").bind(JSON.stringify([...seen])).all()).results.map((r) => r.mobile));
  const add = good.filter((g) => !have.has(g.mobile));
  skipped += good.length - add.length;
  const st = [];
  for (let i = 0; i < add.length; i += 500) {
    const part = add.slice(i, i + 500);
    st.push(c.db.prepare("UPDATE customer_counters SET last_number = last_number + ?1 WHERE id = 1").bind(part.length));
    st.push(c.db.prepare(`INSERT INTO customers (aqg_no, ${FIELDS.join(", ")}, home_branch_id, created_by, created_at, updated_at) SELECT 'AQG' || printf('%06d', cc.last_number - ?2 + j.key + 1), ${FIELDS.map((k) => `json_extract(j.value, '$.${k}')`).join(", ")}, ?3, ?4, ?5, ?5 FROM json_each(?1) j, customer_counters cc WHERE cc.id = 1 ORDER BY j.key`).bind(JSON.stringify(part), part.length, u.branch_id, u.id, ist()));
  }
  st.push(auditStmt(c, u.id, "import", "customer", 0, { created: add.length, skipped }));
  await c.db.batch(st);
  return ok({ created: add.length, skipped, errors });
}

// src/bills.js
var MAX_MONEY = 999999999999e-2;
var MAX_WEIGHT = 9999999999e-3;
var numeric = (v) => typeof v === "number" ? Number.isFinite(v) : /^\s*[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?\s*$/i.test(String(v));
function processItems(items) {
  if (!Array.isArray(items) || !items.length) fail("At least one item is required", 422);
  const out = items.map((it, i) => {
    const bad = (m) => fail(`Row ${i + 1}: ${m}`, 422);
    if (!PURITIES.includes(it?.purity)) bad("invalid purity");
    const gross = round(parseFloat(it.gross_weight) || 0, 3), stone = round(parseFloat(it.stone_weight) || 0, 3), rate2 = round(parseFloat(it.rate_per_gram) || 0, 2);
    if (gross <= 0) bad("gross weight must be greater than 0");
    if (stone < 0) bad("stone weight cannot be negative");
    if (stone > gross) bad("stone weight cannot exceed gross weight");
    if (rate2 <= 0) bad("rate per gram is required");
    const net = round(gross - stone, 3);
    let amount = round(net * rate2, 2);
    if (it.amount != null && it.amount !== "") {
      if (!numeric(it.amount)) bad("amount must be a valid number");
      if (Number(it.amount) < 0) bad("amount cannot be negative");
      amount = round(it.amount, 2);
    }
    if (gross > MAX_WEIGHT || rate2 > 9999999999e-2 || amount > MAX_MONEY) bad("number is too large");
    return { description: clean(it.description) || "Gold item", purity: it.purity, hallmark: truthy(it.hallmark) ? 1 : 0, gross_weight: gross, stone_weight: stone, net_weight: net, rate_per_gram: rate2, amount };
  });
  const sum = (k, d) => round(out.reduce((a, x) => a + x[k], 0), d);
  return { items: out, gross: sum("gross_weight", 3), stone: sum("stone_weight", 3), net: sum("net_weight", 3), calc: sum("amount", 2) };
}
function finalAmount(input, calc) {
  if (input.final_amount == null || input.final_amount === "") return calc;
  if (!numeric(input.final_amount)) fail("final_amount must be a valid number", 422);
  if (Number(input.final_amount) < 0) fail("final_amount cannot be negative", 422);
  const v = round(input.final_amount, 2);
  return v > MAX_MONEY ? fail("final_amount is too large", 422) : v;
}
var itemsStmt = (c, uuid, items) => c.db.prepare(`INSERT INTO bill_items (bill_id, sort_order, description, purity, hallmark, gross_weight, stone_weight, net_weight, rate_per_gram, amount)
	SELECT (SELECT id FROM bills WHERE uuid = ?1), j.key, ${["description", "purity", "hallmark", "gross_weight", "stone_weight", "net_weight", "rate_per_gram", "amount"].map((k) => `json_extract(j.value, '$.${k}')`).join(", ")} FROM json_each(?2) j`).bind(uuid, JSON.stringify(items));
async function createOne(c, input, u) {
  const branch2 = u.role === "admin" ? optInt(input.branch_id) : u.branch_id;
  if (!branch2) fail("branch_id is required", 422);
  const uuid = input.uuid ? String(input.uuid).toLowerCase() : crypto.randomUUID();
  if (!/^[0-9a-f-]{36}$/.test(uuid)) fail("uuid is not valid", 422);
  const wanted = optInt(input.customer_id), mobile = clean(input.customer?.mobile);
  const saved = () => c.db.prepare("SELECT id, bill_no FROM bills WHERE uuid = ?1").bind(uuid).first();
  const [dup, br, cust] = await c.db.batch([
    c.db.prepare("SELECT id, bill_no FROM bills WHERE uuid = ?1").bind(uuid),
    c.db.prepare("SELECT id FROM branches WHERE id = ?1").bind(branch2),
    wanted ? c.db.prepare("SELECT id FROM customers WHERE id = ?1").bind(wanted) : c.db.prepare("SELECT id FROM customers WHERE mobile = ?1 ORDER BY created_at DESC, id DESC LIMIT 1").bind(mobile)
  ]);
  if (dup.results[0]) return { ...dup.results[0], uuid, duplicate: true };
  if (!br.results[0]) fail("Branch not found", 422);
  const t = processItems(input.items), final = finalAmount(input, t.calc), edited = Math.abs(final - t.calc) > 4e-3 ? 1 : 0;
  const date = truthy(input.bill_date) ? String(input.bill_date).slice(0, 10) : today();
  if (!isDate(date)) fail("bill_date is not a valid date", 422);
  let customerId = cust.results[0]?.id ?? null, fresh = null;
  if (wanted && !customerId) fail("Customer not found", 422);
  if (!wanted && !/^[0-9]{10}$/.test(mobile)) fail("Customer mobile number must be 10 digits", 422);
  if (!customerId) fresh = validate({ ...input.customer, mobile });
  const off = input.offline_created_at ? Date.parse(input.offline_created_at) : NaN, now = ist();
  const photo = fresh ? await store(c, "photo", "photos") : null, billPhoto = await store(c, "bill_photo", "proofs");
  const cp = await store(c, "customer_photo", "bill_customers", input.customer_photo_data), jp = await store(c, "jewellery_photo", "bill_jewellery", input.jewellery_photo_data);
  const no = clean(input.bill_no) || null, st = [];
  if (fresh) st.push(c.db.prepare(NEXT_AQG), c.db.prepare(NEW_CUSTOMER).bind(...customerValues(fresh), photo, branch2, u.id, now, null));
  if (!no) st.push(c.db.prepare("INSERT INTO bill_counters (branch_id, last_number) VALUES (?1, 1) ON CONFLICT(branch_id) DO UPDATE SET last_number = last_number + 1").bind(branch2));
  const V = {
    uuid,
    branch_id: branch2,
    bill_date: date,
    ...Object.fromEntries(["id_proof_type", "id_proof_number", "address_proof_type", "address_proof_number", "nominee_name", "nominee_relation", "nominee_phone", "nominee_address"].map((k) => [k, orNull(input[k])])),
    photo_path: billPhoto,
    customer_photo_path: cp,
    jewellery_photo_path: jp,
    total_gross_weight: t.gross,
    total_stone_weight: t.stone,
    total_net_weight: t.net,
    calculated_total: t.calc,
    final_amount: final,
    amount_edited: edited,
    amount_edited_by: edited ? u.id : null,
    amount_edited_at: edited ? now : null,
    amount_words: toWords(final),
    created_by: u.id,
    device_id: orNull(input.device_id),
    created_offline: truthy(input.created_offline) ? 1 : 0,
    offline_created_at: Number.isNaN(off) ? null : ist(off),
    synced_at: now,
    created_at: now,
    updated_at: now
  };
  const K = Object.keys(V), n = K.length;
  st.push(c.db.prepare(`INSERT INTO bills (${K.join(", ")}, customer_id, bill_no) SELECT ${K.map((_, i) => "?" + (i + 1)).join(", ")},
		COALESCE(?${n + 1}, (SELECT id FROM customers WHERE mobile = ?${n + 2} ORDER BY created_at DESC, id DESC LIMIT 1)),
		COALESCE(?${n + 3}, (SELECT b.code || '-' || ?${n + 4} || '-' || printf('%05d', bc.last_number) FROM branches b JOIN bill_counters bc ON bc.branch_id = b.id WHERE b.id = ?${K.indexOf("branch_id") + 1}))`).bind(...Object.values(V), customerId, mobile, no, now.slice(2, 4)));
  st.push(itemsStmt(c, uuid, t.items), ...photoStmts(c, uuid, "customer", cp, uuid, u.id), ...photoStmts(c, uuid, "jewellery", jp, uuid, u.id));
  if (edited) st.push(c.db.prepare("INSERT INTO bill_amount_audit (bill_id, old_amount, new_amount, changed_by, changed_at) SELECT id, ?2, ?3, ?4, ?5 FROM bills WHERE uuid = ?1").bind(uuid, t.calc, final, u.id, now));
  st.push(c.db.prepare("INSERT INTO audit_log (user_id, action, entity_type, entity_id, details, ip_address, created_at) SELECT ?2, 'create', 'bill', CAST(id AS TEXT), json_object('bill_no', bill_no, 'final_amount', final_amount), ?3, ?4 FROM bills WHERE uuid = ?1").bind(uuid, u.id, c.ip, now));
  st.push(c.db.prepare("SELECT id, bill_no FROM bills WHERE uuid = ?1").bind(uuid));
  try {
    return { ...(await c.db.batch(st)).at(-1).results[0], uuid, duplicate: false };
  } catch (e) {
    const twin = await saved();
    if (twin) return { ...twin, uuid, duplicate: true };
    if (/UNIQUE.*bill_no|bills\.branch_id/i.test(String(e))) fail("This bill number is already used in this branch", 422);
    throw e;
  }
}
async function create2(c) {
  const u = await requireUser(c);
  return ok(await createOne(c, c.input, u));
}
async function push(c) {
  const u = await requireUser(c), bills = c.input.bills, results = [];
  if (!Array.isArray(bills) || !bills.length) fail("bills array is required", 422);
  let calls = 0;
  for (const b of bills) {
    const uuid = b?.uuid ?? null;
    calls += 2 + (b?.customer_photo_data ? 1 : 0) + (b?.jewellery_photo_data ? 1 : 0);
    if (calls > 40) {
      results.push({ uuid, ok: false, error: "Waiting for the next sync round. Please sync again." });
      continue;
    }
    try {
      results.push({ ok: true, ...await createOne(c, b || {}, u), uuid });
    } catch (e) {
      if (!(e instanceof HttpError)) console.error("sync bill failed", uuid, String(e));
      results.push({ uuid, ok: false, error: e instanceof HttpError ? e.message : "Server error while saving this bill" });
    }
  }
  return ok({ results });
}
var LIST_FROM = "FROM bills bi JOIN customers c ON c.id = bi.customer_id JOIN branches b ON b.id = bi.branch_id";
async function list2(c) {
  await requireUser(c);
  const g = (k) => c.query.get(k) || "", W = [], P = [], add = (s, v) => {
    P.push(v);
    W.push(s.replaceAll("#", "?" + P.length));
  };
  if (int(g("branch_id"))) add("bi.branch_id = #", int(g("branch_id")));
  if (g("from")) add("bi.bill_date >= #", g("from"));
  if (g("to")) add("bi.bill_date <= #", g("to"));
  if (g("status")) add("bi.status = #", g("status"));
  if (g("q")) add("(instr(lower(c.name), lower(#)) OR instr(c.mobile, #) OR instr(lower(bi.bill_no), lower(#)))", g("q"));
  const where = W.length ? "WHERE " + W.join(" AND ") : "", page = Math.max(1, int(g("page")) || 1), per = Math.min(200, Math.max(1, int(g("per_page")) || 25));
  const [n, r] = await c.db.batch([
    c.db.prepare(`SELECT COUNT(*) AS n ${LIST_FROM} ${where}`).bind(...P),
    c.db.prepare(`SELECT bi.id, bi.uuid, bi.bill_no, bi.branch_id, b.name AS branch_name, bi.bill_date, c.id AS customer_id, c.name AS customer_name, c.mobile AS customer_mobile, c.aqg_no, bi.total_net_weight, bi.calculated_total, bi.final_amount, bi.amount_edited, bi.status ${LIST_FROM} ${where} ORDER BY bi.bill_date DESC, bi.id DESC LIMIT ${per} OFFSET ${(page - 1) * per}`).bind(...P)
  ]);
  return ok({ bills: rows(r.results), total: n.results[0].n, page, per_page: per });
}
async function get2(c, key) {
  const u = await requireUser(c);
  const bill = await c.db.prepare(`SELECT bi.*, b.name AS branch_name, b.name_ta AS branch_name_ta, b.phone AS branch_phone, b.address AS branch_address, b.default_print_size,
		c.aqg_no, c.name AS customer_name, c.occupation, c.dob, c.occupation AS customer_occupation, c.dob AS customer_dob, c.address AS customer_address, c.mobile AS customer_mobile, c.email AS customer_email
		${LIST_FROM} WHERE ${/^\d+$/.test(key) ? "bi.id" : "bi.uuid"} = ?1`).bind(/^\d+$/.test(key) ? int(key) : key.toLowerCase()).first();
  if (!bill) fail("Bill not found", 404);
  if (u.role !== "admin") {
    bill.id_proof_number = maskId(bill.id_proof_number);
    bill.address_proof_number = maskId(bill.address_proof_number);
  }
  bill.final_amount_words = toWords(bill.final_amount);
  bill.final_amount_formatted = formatINR(bill.final_amount);
  bill.items = rows((await c.db.prepare("SELECT * FROM bill_items WHERE bill_id = ?1 ORDER BY sort_order").bind(bill.id).all()).results);
  return ok({ bill: row(bill) });
}
async function editable(c, id, u, allowCancelled = false) {
  const b = await c.db.prepare("SELECT * FROM bills WHERE id = ?1").bind(id).first();
  if (!b) fail("Bill not found", 404);
  if (u.role !== "admin" && b.branch_id !== u.branch_id) fail("Forbidden", 403);
  if (!allowCancelled && b.status === "cancelled") fail("Cannot edit a cancelled bill", 422);
  return b;
}
var amountAudit = (c, id, from, to, u) => c.db.prepare("INSERT INTO bill_amount_audit (bill_id, old_amount, new_amount, changed_by, changed_at) VALUES (?1,?2,?3,?4,?5)").bind(id, from, to, u.id, ist());
async function updateAmount(c, id) {
  const u = await requireUser(c), b = await editable(c, id, u), v = finalAmount({ final_amount: c.input.final_amount ?? 0 }, 0);
  if (v <= 0) fail("final_amount must be greater than 0", 422);
  await c.db.batch([
    c.db.prepare("UPDATE bills SET final_amount = ?2, amount_edited = 1, amount_edited_by = ?3, amount_edited_at = ?4, amount_words = ?5, updated_at = ?4 WHERE id = ?1").bind(id, v, u.id, ist(), toWords(v)),
    amountAudit(c, id, b.final_amount, v, u),
    auditStmt(c, u.id, "update_amount", "bill", id, { old: b.final_amount, new: v })
  ]);
  return ok();
}
async function updatePhotos(c, id) {
  const u = await requireUser(c), b = await editable(c, id, u), i = c.input;
  const cp = await store(c, "customer_photo", "bill_customers", i.customer_photo_data), jp = await store(c, "jewellery_photo", "bill_jewellery", i.jewellery_photo_data);
  const a = cp || (truthy(i.remove_customer_photo) ? null : b.customer_photo_path), j = jp || (truthy(i.remove_jewellery_photo) ? null : b.jewellery_photo_path);
  await c.db.batch([
    c.db.prepare("UPDATE bills SET customer_photo_path = ?2, jewellery_photo_path = ?3, updated_at = ?4 WHERE id = ?1").bind(id, a, j, ist()),
    ...photoStmts(c, b.customer_id, "customer", cp, b.uuid, u.id),
    ...photoStmts(c, b.customer_id, "jewellery", jp, b.uuid, u.id),
    auditStmt(c, u.id, "update_photos", "bill", id)
  ]);
  return ok({ customer_photo_path: a, jewellery_photo_path: j });
}
async function update2(c, id) {
  const u = await requireUser(c), b = await editable(c, id, u), i = c.input;
  const t = processItems(i.items), final = finalAmount(i, t.calc), edited = Math.abs(final - t.calc) > 4e-3 ? 1 : 0, now = ist();
  const date = truthy(i.bill_date) ? String(i.bill_date).slice(0, 10) : b.bill_date;
  if (!isDate(date)) fail("bill_date is not a valid date", 422);
  const keep = (k) => {
    const v = orNull(i[k]);
    return v && b[k] && v === maskId(b[k]) ? b[k] : v;
  };
  const name = clean(i.customer_name), mobile = clean(i.customer_mobile), dob = truthy(i.customer_dob) && isDate(String(i.customer_dob).slice(0, 10)) ? String(i.customer_dob).slice(0, 10) : null;
  if (mobile && !/^[0-9]{10}$/.test(mobile)) fail("Customer mobile number must be 10 digits", 422);
  if (mobile) {
    const o = await c.db.prepare("SELECT aqg_no FROM customers WHERE mobile = ?1 AND id <> ?2 AND NOT EXISTS (SELECT 1 FROM customers WHERE id = ?2 AND mobile = ?1)").bind(mobile, b.customer_id).first();
    if (o) fail(`This mobile number belongs to another customer (${o.aqg_no})`, 409);
  }
  const B = {
    bill_date: date,
    id_proof_type: orNull(i.id_proof_type),
    id_proof_number: keep("id_proof_number"),
    address_proof_type: orNull(i.address_proof_type),
    address_proof_number: keep("address_proof_number"),
    nominee_name: orNull(i.nominee_name),
    nominee_relation: orNull(i.nominee_relation),
    nominee_phone: orNull(i.nominee_phone),
    nominee_address: orNull(i.nominee_address),
    total_gross_weight: t.gross,
    total_stone_weight: t.stone,
    total_net_weight: t.net,
    calculated_total: t.calc,
    final_amount: final,
    amount_edited: edited,
    amount_edited_by: edited ? u.id : null,
    amount_edited_at: edited ? now : null,
    amount_words: toWords(final),
    updated_at: now
  };
  const K = Object.keys(B);
  const st = [
    c.db.prepare(`UPDATE bills SET ${K.map((k, n) => `${k} = ?${n + 1}`).join(", ")} WHERE id = ?${K.length + 1}`).bind(...Object.values(B), id),
    // Blank boxes never wipe what is already saved about the customer.
    c.db.prepare("UPDATE customers SET name = COALESCE(?2, name), mobile = COALESCE(?3, mobile), occupation = COALESCE(?4, occupation), dob = COALESCE(?5, dob), address = COALESCE(?6, address), email = COALESCE(?7, email), updated_at = ?8 WHERE id = ?1").bind(b.customer_id, name || null, mobile || null, orNull(i.customer_occupation), dob, orNull(i.customer_address), orNull(i.customer_email), now),
    c.db.prepare("DELETE FROM bill_items WHERE bill_id = ?1").bind(id),
    itemsStmt(c, b.uuid, t.items)
  ];
  if (final !== b.final_amount) st.push(amountAudit(c, id, b.final_amount, final, u));
  st.push(auditStmt(c, u.id, "update", "bill", id, { old_amount: b.final_amount, final_amount: final }));
  await c.db.batch(st);
  return ok({ id });
}
async function remove2(c, id) {
  const u = await requireUser(c), b = await editable(c, id, u, true);
  await c.db.batch(["bill_items WHERE bill_id", "customer_photos WHERE bill_id", "bill_amount_audit WHERE bill_id", "bills WHERE id"].map((s) => c.db.prepare(`DELETE FROM ${s} = ?1`).bind(id)).concat(auditStmt(c, u.id, "delete", "bill", id, { bill_no: b.bill_no, final_amount: b.final_amount })));
  return ok();
}
async function cancel(c, id) {
  const u = await requireAdmin(c), reason = clean(c.input.reason);
  if (!reason) fail("A cancellation reason is required", 422);
  await editable(c, id, u);
  await c.db.batch([c.db.prepare("UPDATE bills SET status = 'cancelled', cancel_reason = ?2, cancelled_by = ?3, cancelled_at = ?4, updated_at = ?4 WHERE id = ?1").bind(id, reason, u.id, ist()), auditStmt(c, u.id, "cancel", "bill", id, { reason })]);
  return ok();
}
async function pull(c) {
  await requireUser(c);
  const b = int(c.query.get("branch_id")), W = b ? "WHERE bi.branch_id = ?1" : "WHERE ?1 = ?1", pick = `SELECT bi.id FROM bills bi ${W} ORDER BY bi.bill_date DESC, bi.id DESC LIMIT 500`;
  const [cu, bi, it, br, se] = (await c.db.batch([
    c.db.prepare("SELECT c.id, c.aqg_no, c.name, c.mobile, c.email, c.address, c.occupation, c.dob, c.id_proof_type, c.id_proof_number, c.address_proof_type, c.address_proof_number, c.home_branch_id, b.name AS home_branch_name FROM customers c LEFT JOIN branches b ON b.id = c.home_branch_id ORDER BY c.created_at DESC, c.id DESC LIMIT 1000"),
    c.db.prepare(`SELECT bi.id, bi.uuid, bi.bill_no, bi.branch_id, br.name AS branch_name, br.phone AS branch_phone, br.address AS branch_address, br.default_print_size, bi.customer_id, c.name AS customer_name, c.mobile AS customer_mobile, c.aqg_no, c.occupation, c.dob, c.address AS customer_address, c.email AS customer_email,
			bi.bill_date, bi.id_proof_type, bi.id_proof_number, bi.address_proof_type, bi.address_proof_number, bi.photo_path, bi.customer_photo_path, bi.jewellery_photo_path, bi.nominee_name, bi.nominee_relation, bi.nominee_phone, bi.nominee_address, bi.total_gross_weight, bi.total_stone_weight, bi.total_net_weight, bi.calculated_total, bi.final_amount, bi.amount_edited, bi.amount_words, bi.status, bi.cancel_reason, bi.cancelled_at, bi.created_offline, bi.offline_created_at
			FROM bills bi LEFT JOIN branches br ON br.id = bi.branch_id LEFT JOIN customers c ON c.id = bi.customer_id ${W} ORDER BY bi.bill_date DESC, bi.id DESC LIMIT 500`).bind(b),
    c.db.prepare(`SELECT id, bill_id, sort_order, description, purity, hallmark, gross_weight, stone_weight, net_weight, rate_per_gram, amount FROM bill_items WHERE bill_id IN (${pick}) ORDER BY sort_order, id`).bind(b),
    c.db.prepare("SELECT id, code, name, name_ta, phone, address, is_main, is_active, default_print_size FROM branches ORDER BY is_main DESC, name"),
    c.db.prepare("SELECT setting_key, setting_value FROM settings WHERE branch_id = 0")
  ])).map((r) => r.results);
  const by = Map.groupBy(rows(it), (x) => x.bill_id);
  for (const x of bi) {
    x.items = by.get(x.id) || [];
    x.final_amount_formatted = formatINR(x.final_amount);
    x.final_amount_words = x.amount_words || toWords(x.final_amount);
    row(x);
  }
  return ok({ customers: cu, bills: bi, branches: br, settings: Object.fromEntries(se.map((s) => [s.setting_key, s.setting_value])), synced_at: ist().replace(" ", "T") + "+05:30" });
}

// src/reports.js
function range(c) {
  const t = today(), from = c.query.get("from") || t.slice(0, 8) + "01", to = c.query.get("to") || t;
  if (!isDate(from) || !isDate(to)) fail("from and to must be dates (YYYY-MM-DD)", 422);
  return [from, to];
}
var months = (c, d) => Math.max(1, Math.min(24, int(c.query.get("months") ?? d) || 1));
var branch = (c) => int(c.query.get("branch_id"));
var PERIOD = "bi.bill_date BETWEEN ?1 AND ?2 AND (?3 = 0 OR bi.branch_id = ?3)";
var ACTIVE = `${PERIOD} AND bi.status = 'active'`;
var sums = (...k) => k.map(([col, as]) => `COALESCE(SUM(${col}), 0) AS ${as}`).join(", ");
var ALL = [["bi.final_amount", "total_amount"], ["bi.total_gross_weight", "gross_weight"], ["bi.total_stone_weight", "stone_weight"], ["bi.total_net_weight", "net_weight"]];
var TOTALS = `SELECT COUNT(*) AS bill_count, ${sums(...ALL)} FROM bills bi WHERE ${ACTIVE}`;
var PURITY = `SELECT it.purity, COUNT(*) AS item_count, ${sums(["it.gross_weight", "gross_weight"], ["it.stone_weight", "stone_weight"], ["it.net_weight", "net_weight"], ["it.amount", "amount"])} FROM bill_items it JOIN bills bi ON bi.id = it.bill_id WHERE ${ACTIVE} GROUP BY it.purity ORDER BY SUM(it.net_weight) DESC`;
async function summary(c) {
  await requireUser(c);
  const [from, to] = range(c), b = branch(c);
  const [t, p] = await c.db.batch([c.db.prepare(TOTALS).bind(from, to, b), c.db.prepare(PURITY).bind(from, to, b)]);
  return ok({ from, to, totals: row(t.results[0]), by_purity: rows(p.results) });
}
async function monthly(c) {
  await requireUser(c);
  const { results } = await c.db.prepare(`SELECT substr(bi.bill_date, 1, 7) AS month, COUNT(*) AS bill_count, ${sums(ALL[0], ALL[3])} FROM bills bi WHERE bi.status = 'active' AND bi.bill_date >= ?1 AND (?2 = 0 OR bi.branch_id = ?2) GROUP BY month ORDER BY month`).bind(monthsAgo(today(), months(c, 12)), branch(c)).all();
  return ok({ rows: rows(results) });
}
async function branchComparison(c) {
  await requireUser(c);
  const [from, to] = range(c);
  const { results } = await c.db.prepare(`SELECT b.id AS branch_id, b.name AS branch_name, COUNT(bi.id) AS bill_count, ${sums(ALL[0], ALL[3])} FROM branches b LEFT JOIN bills bi ON bi.branch_id = b.id AND bi.status = 'active' AND bi.bill_date BETWEEN ?1 AND ?2 GROUP BY b.id ORDER BY b.is_main DESC, b.name`).bind(from, to).all();
  return ok({ rows: rows(results) });
}
async function cancelledAndEdited(c) {
  await requireUser(c);
  const [from, to] = range(c), b = branch(c);
  const [x, e] = await c.db.batch([
    c.db.prepare(`SELECT bi.id, bi.bill_no, bi.bill_date, bi.final_amount, bi.cancel_reason, bi.cancelled_at, u.name AS cancelled_by FROM bills bi LEFT JOIN users u ON u.id = bi.cancelled_by WHERE bi.status = 'cancelled' AND ${PERIOD} ORDER BY bi.cancelled_at DESC`).bind(from, to, b),
    c.db.prepare(`SELECT bi.id, bi.bill_no, bi.bill_date, bi.calculated_total, bi.final_amount, bi.amount_edited_at, u.name AS edited_by FROM bills bi LEFT JOIN users u ON u.id = bi.amount_edited_by WHERE bi.amount_edited = 1 AND ${PERIOD} ORDER BY bi.amount_edited_at DESC`).bind(from, to, b)
  ]);
  return ok({ cancelled: rows(x.results), edited: rows(e.results) });
}
async function customerBills(c) {
  await requireUser(c);
  const g = (k) => (c.query.get(k) || "").trim(), dated = g("from") && g("to");
  const { results } = await c.db.prepare(`SELECT bi.id, bi.bill_no, bi.bill_date, bi.total_gross_weight, bi.total_stone_weight, bi.total_net_weight, bi.final_amount, bi.status, b.name AS branch_name, c.id AS customer_id, c.aqg_no, c.name AS customer_name, c.mobile AS customer_mobile
		FROM bills bi LEFT JOIN branches b ON b.id = bi.branch_id LEFT JOIN customers c ON c.id = bi.customer_id
		WHERE bi.status = 'active' AND (?1 = 0 OR bi.branch_id = ?1) AND (?2 = 0 OR bi.customer_id = ?2) AND (?3 = '' OR instr(lower(c.name), lower(?3)) OR instr(c.mobile, ?3) OR instr(lower(c.aqg_no), lower(?3))) AND (?4 = '' OR bi.bill_date BETWEEN ?4 AND ?5)
		ORDER BY bi.bill_date DESC, bi.id DESC LIMIT 200`).bind(branch(c), int(g("customer_id")), g("q"), dated ? g("from") : "", dated ? g("to") : "").all();
  const sum = (k, d) => round(results.reduce((a, r) => a + r[k], 0), d);
  const totals = { count: results.length, total_amount: sum("final_amount", 2), total_net_weight: sum("total_net_weight", 3) };
  return ok({ bills: rows(results), totals });
}
async function exportCsv2(c) {
  await requireUser(c);
  const [from, to] = range(c);
  const { results } = await c.db.prepare(`SELECT bi.bill_no, bi.bill_date, b.name AS branch, c.name AS customer, c.mobile, bi.total_gross_weight, bi.total_stone_weight, bi.total_net_weight, bi.calculated_total, bi.final_amount, bi.status FROM bills bi JOIN branches b ON b.id = bi.branch_id JOIN customers c ON c.id = bi.customer_id WHERE ${PERIOD} ORDER BY bi.bill_date, bi.id`).bind(from, to, branch(c)).all();
  return csv([["Bill No", "Date", "Branch", "Customer", "Mobile", "Gross Wt", "Stone Wt", "Net Wt", "Calculated", "Final Amount", "Status"], ...rows(results).map((r) => Object.values(r))], `bills_${from}_to_${to}.csv`, true);
}
async function dashboard(c) {
  await requireAdmin(c);
  const [from, to] = range(c), b = branch(c), t = today(), D = c.db;
  const [tot, cust, day, perf, mon, pur, rec] = (await D.batch([
    D.prepare(TOTALS).bind(from, to, b),
    D.prepare("SELECT COUNT(*) AS n FROM customers c WHERE ?1 = 0 OR c.home_branch_id = ?1 OR EXISTS (SELECT 1 FROM bills x WHERE x.customer_id = c.id AND x.branch_id = ?1 AND x.status = 'active')").bind(b),
    D.prepare(`SELECT COUNT(*) AS bill_count, ${sums(ALL[0], ALL[3])} FROM bills bi WHERE ${ACTIVE}`).bind(t, t, b),
    D.prepare(`SELECT b.id AS branch_id, b.code AS branch_code, b.name AS branch_name, b.is_main, COUNT(bi.id) AS bill_count, ${sums(...ALL)}, COUNT(DISTINCT bi.customer_id) AS customer_count FROM branches b LEFT JOIN bills bi ON bi.branch_id = b.id AND bi.status = 'active' AND bi.bill_date BETWEEN ?1 AND ?2 WHERE b.is_active = 1 GROUP BY b.id ORDER BY b.is_main DESC, b.name`).bind(from, to),
    D.prepare(`SELECT substr(bi.bill_date, 1, 7) AS month, bi.branch_id, b.name AS branch_name, COUNT(*) AS bill_count, ${sums(ALL[0], ALL[3])} FROM bills bi JOIN branches b ON b.id = bi.branch_id WHERE bi.status = 'active' AND bi.bill_date >= ?1 AND (?2 = 0 OR bi.branch_id = ?2) GROUP BY month, bi.branch_id ORDER BY month, bi.branch_id`).bind(monthsAgo(t.slice(0, 8) + "01", months(c, 6) - 1), b),
    D.prepare(PURITY).bind(from, to, b),
    D.prepare("SELECT bi.id, bi.bill_no, bi.branch_id, b.name AS branch_name, c.id AS customer_id, c.name AS customer_name, bi.bill_date, bi.created_at, bi.total_net_weight, bi.final_amount, bi.status FROM bills bi JOIN branches b ON b.id = bi.branch_id JOIN customers c ON c.id = bi.customer_id WHERE bi.status = 'active' AND (?1 = 0 OR bi.branch_id = ?1) ORDER BY bi.bill_date DESC, bi.id DESC LIMIT 5").bind(b)
  ])).map((r) => r.results);
  const mine = perf.filter((p) => !b || p.branch_id === b), best = (k) => mine.reduce((m, p) => p[k] > 0 && (!m || p[k] > m[k]) ? p : m, null)?.branch_name ?? null;
  const insights = { top_branch: best("total_amount"), most_active_branch: best("bill_count"), best_purity: pur[0] ? pur[0].purity + " Gold" : null };
  return ok({ from, to, period_totals: { ...row(tot[0]), customer_count: cust[0].n }, today_totals: row(day[0]), branch_performance: rows(perf), monthly_by_branch: rows(mon), by_purity: rows(pur), insights, recent_bills: rows(rec) });
}

// src/admin.js
var SIZES = ["A4", "A5", "THERMAL_80", "THERMAL_58"];
var text = (v) => v == null ? null : String(v);
var size = (v) => v == null || v === "" ? "A4" : SIZES.includes(v) ? v : fail("default_print_size is not valid", 422);
async function branches(c) {
  await requireUser(c);
  return ok({ branches: (await c.db.prepare("SELECT * FROM branches ORDER BY is_main DESC, name").all()).results });
}
async function createBranch(c) {
  const u = await requireAdmin(c), i = c.input, code = clean(i.code).toUpperCase(), name = clean(i.name);
  if (!code || !name) fail("code and name are required", 422);
  if (await c.db.prepare("SELECT 1 FROM branches WHERE code = ?1").bind(code).first()) fail("This branch code already exists", 409);
  const { id } = await c.db.prepare("INSERT INTO branches (code, name, name_ta, address, phone, is_main, default_print_size, created_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8) RETURNING id").bind(code, name, text(i.name_ta), text(i.address), text(i.phone), truthy(i.is_main) ? 1 : 0, size(i.default_print_size), ist()).first();
  await c.db.batch([c.db.prepare("INSERT OR IGNORE INTO bill_counters (branch_id, last_number) VALUES (?1, 0)").bind(id), auditStmt(c, u.id, "create", "branch", id, i)]);
  return ok({ id });
}
async function updateBranch(c, id) {
  const u = await requireAdmin(c), i = c.input, name = clean(i.name);
  if (!name) fail("name is required", 422);
  if (!await c.db.prepare("SELECT 1 FROM branches WHERE id = ?1").bind(id).first()) fail("Branch not found", 404);
  await c.db.batch([c.db.prepare("UPDATE branches SET name=?1, name_ta=?2, address=?3, phone=?4, is_main=?5, default_print_size=?6, is_active=?7 WHERE id=?8").bind(name, text(i.name_ta), text(i.address), text(i.phone), truthy(i.is_main) ? 1 : 0, size(i.default_print_size), "is_active" in i ? truthy(i.is_active) ? 1 : 0 : 1, id), auditStmt(c, u.id, "update", "branch", id, i)]);
  return ok();
}
async function users(c) {
  await requireAdmin(c);
  return ok({ users: (await c.db.prepare("SELECT u.id, u.name, u.username, u.role, u.branch_id, b.name AS branch_name, u.is_active, u.last_login_at FROM users u LEFT JOIN branches b ON b.id = u.branch_id ORDER BY u.role, u.name").all()).results });
}
async function createUser(c) {
  const a = await requireAdmin(c), i = c.input, name = clean(i.name), username = clean(i.username), password = String(i.password ?? ""), role = i.role || "manager", branch2 = optInt(i.branch_id);
  if (!name || !username || password.length < 8) fail("name, username and a password (8+ chars) are required", 422);
  if (!["admin", "manager"].includes(role)) fail("role must be admin or manager", 422);
  if (role === "manager" && !branch2) fail("branch_id is required for a manager account", 422);
  if (await c.db.prepare("SELECT 1 FROM users WHERE username = ?1 COLLATE NOCASE").bind(username).first()) fail("Username already exists", 409);
  const { id } = await c.db.prepare("INSERT INTO users (branch_id, name, username, password_hash, role, created_at, updated_at) VALUES (?1,?2,?3,?4,?5,?6,?6) RETURNING id").bind(role === "admin" ? null : branch2, name, username, await hashPassword(password), role, ist()).first();
  await auditStmt(c, a.id, "create", "user", id, { username, role }).run();
  return ok({ id });
}
async function updateUser(c, id) {
  const a = await requireAdmin(c), i = c.input, set = [], P = [], put2 = (k, v) => {
    P.push(v);
    set.push(`${k} = ?${P.length}`);
  };
  if ("name" in i) put2("name", clean(i.name) || fail("name is required", 422));
  if ("branch_id" in i) put2("branch_id", optInt(i.branch_id));
  if ("is_active" in i) {
    if (id === a.id && !truthy(i.is_active)) fail("You cannot switch off your own account", 422);
    put2("is_active", truthy(i.is_active) ? 1 : 0);
  }
  const pw = truthy(i.password) ? String(i.password) : "";
  if (pw) {
    if (pw.length < 8) fail("Password must be at least 8 characters", 422);
    put2("password_hash", await hashPassword(pw));
  }
  if (!set.length) fail("Nothing to update", 422);
  if (!await c.db.prepare("SELECT 1 FROM users WHERE id = ?1").bind(id).first()) fail("User not found", 404);
  const { password, ...log } = i;
  await c.db.batch([c.db.prepare(`UPDATE users SET ${set.join(", ")}, updated_at = ?${P.length + 1} WHERE id = ?${P.length + 2}`).bind(...P, ist(), id), ...pw ? [c.db.prepare("DELETE FROM sessions WHERE user_id = ?1 AND id <> ?2").bind(id, c.sessionId)] : [], auditStmt(c, a.id, "update", "user", id, log)]);
  return ok();
}
async function settings(c) {
  const u = await requireUser(c), b = c.query.has("branch_id") ? int(c.query.get("branch_id")) : u.branch_id || 0;
  const { results } = await c.db.prepare("SELECT setting_key, setting_value FROM settings WHERE branch_id IN (0, ?1) ORDER BY branch_id").bind(b).all();
  return ok({ settings: Object.fromEntries(results.map((r) => [r.setting_key, r.setting_value])) });
}
async function saveSetting(c) {
  const u = await requireUser(c), i = c.input, key = clean(i.key), scope = i.scope || "global";
  if (!key) fail("key is required", 422);
  let b = 0;
  if (scope === "global") {
    if (u.role !== "admin") fail("Forbidden: admin only", 403);
  } else {
    b = u.role === "admin" ? int(i.branch_id) : u.branch_id;
    if (!b) fail("branch_id is required for a branch-scoped setting", 422);
  }
  await c.db.batch([c.db.prepare("INSERT INTO settings (branch_id, setting_key, setting_value, updated_by, updated_at) VALUES (?1,?2,?3,?4,?5) ON CONFLICT(branch_id, setting_key) DO UPDATE SET setting_value = ?3, updated_by = ?4, updated_at = ?5").bind(b, key, String(i.value ?? ""), u.id, ist()), auditStmt(c, u.id, "update", "setting", key, { scope, branch_id: b || null })]);
  return ok();
}
async function auditLog(c) {
  await requireAdmin(c);
  const page = Math.max(1, int(c.query.get("page")) || 1), per = Math.min(200, Math.max(1, int(c.query.get("per_page")) || 50));
  return ok({ rows: (await c.db.prepare("SELECT a.*, u.name AS user_name FROM audit_log a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT ?1 OFFSET ?2").bind(per, (page - 1) * per).all()).results });
}
var publicBranches = async (c) => ok({ branches: (await c.db.prepare("SELECT code, name, name_ta, address, phone, is_main FROM branches WHERE is_active = 1 ORDER BY is_main DESC, name").all()).results });
var company = async (c) => ok({ info: Object.fromEntries((await c.db.prepare("SELECT setting_key, setting_value FROM settings WHERE branch_id = 0 AND setting_key IN ('company_name','company_name_ta','company_tagline','company_cin','company_phones','head_office_address')").all()).results.map((r) => [r.setting_key, r.setting_value])) });
var rate = async (c) => ok({ rates: rows((await c.db.prepare("SELECT purity, rate_per_gram, updated_at FROM gold_rates WHERE rate_date = (SELECT MAX(rate_date) FROM gold_rates WHERE rate_date <= ?1) ORDER BY purity DESC").bind(today()).all()).results) });
async function saveRate(c) {
  const u = await requireAdmin(c), p = c.input.purity, r = round(parseFloat(c.input.rate_per_gram) || 0, 2);
  if (!PURITIES.includes(p) || !(r > 0) || r > 9999999999e-2) fail("Valid purity and a positive rate_per_gram are required", 422);
  await c.db.prepare("INSERT INTO gold_rates (rate_date, purity, rate_per_gram, updated_by, updated_at) VALUES (?1,?2,?3,?4,?5) ON CONFLICT(rate_date, purity) DO UPDATE SET rate_per_gram = ?3, updated_by = ?4, updated_at = ?5").bind(today(), p, r, u.id, ist()).run();
  return ok();
}
async function enquiry(c) {
  const now = Date.now(), hour = now - 36e5;
  const l = await c.db.prepare("INSERT INTO enquiry_rate_limit (ip_address, attempts, window_started_at) VALUES (?1, 1, ?2) ON CONFLICT(ip_address) DO UPDATE SET attempts = CASE WHEN window_started_at < ?3 THEN 1 ELSE attempts + 1 END, window_started_at = CASE WHEN window_started_at < ?3 THEN ?2 ELSE window_started_at END RETURNING attempts").bind(c.ip, now, hour).first();
  if (l.attempts > 10) fail("Too many enquiries from this network. Please try again later.", 429);
  const mobile = clean(c.input.mobile), purity = c.input.purity, grams = round(parseFloat(c.input.grams) || 0, 3);
  if (!/^[0-9]{10}$/.test(mobile)) fail("Mobile number must be 10 digits", 422);
  if (!PURITIES.includes(purity)) fail("Invalid purity", 422);
  if (!(grams > 0) || grams > 1e5) fail("Grams must be greater than 0", 422);
  const r = (await c.db.prepare("SELECT rate_per_gram FROM gold_rates WHERE rate_date = ?1 AND purity = ?2").bind(today(), purity).first())?.rate_per_gram;
  if (!(r > 0)) fail(`Today's rate for ${purity} has not been published yet`, 422);
  const estimate = round(grams * r, 2);
  const { id } = await c.db.prepare("INSERT INTO enquiries (mobile, purity, grams, rate_per_gram, estimated_amount, ip_address, created_at) VALUES (?1,?2,?3,?4,?5,?6,?7) RETURNING id").bind(mobile, purity, grams, r, estimate, c.ip, ist()).first();
  const e = c.env;
  if (e.WHATSAPP_PHONE_NUMBER_ID && e.WHATSAPP_ACCESS_TOKEN && e.WHATSAPP_NOTIFY_TO) {
    const body = `New gold rate enquiry: ${mobile}, ${purity}, ${grams}g @ ₹${r}/g ≈ ₹${estimate}`;
    try {
      await fetch(`https://graph.facebook.com/v18.0/${e.WHATSAPP_PHONE_NUMBER_ID}/messages`, { method: "POST", signal: AbortSignal.timeout(5e3), headers: { Authorization: "Bearer " + e.WHATSAPP_ACCESS_TOKEN, "Content-Type": "application/json" }, body: JSON.stringify({ messaging_product: "whatsapp", to: e.WHATSAPP_NOTIFY_TO, type: "text", text: { body } }) });
    } catch (x) {
      console.error("whatsapp notify failed", String(x));
    }
  }
  return ok({ id, estimated_amount: estimate });
}
async function enquiries(c) {
  await requireAdmin(c);
  return ok({ enquiries: rows((await c.db.prepare("SELECT * FROM enquiries ORDER BY created_at DESC, id DESC LIMIT 500").all()).results) });
}

// src/api.js
var N = Number;
var R = [
  ["POST", /^\/auth\/login$/, login],
  ["POST", /^\/auth\/logout$/, logout],
  ["GET", /^\/auth\/me$/, me],
  ["POST", /^\/auth\/change-password$/, changePassword],
  ["GET", /^\/branches$/, branches],
  ["POST", /^\/branches$/, createBranch],
  ["PUT", /^\/branches\/(\d+)$/, updateBranch, N],
  ["GET", /^\/users$/, users],
  ["POST", /^\/users$/, createUser],
  ["PUT", /^\/users\/(\d+)$/, updateUser, N],
  ["GET", /^\/customers$/, list],
  ["GET", /^\/customers\/export\.csv$/, exportCsv],
  ["POST", /^\/customers\/import$/, importRows],
  ["GET", /^\/customers\/lookup\/([0-9]{10})$/, lookup],
  ["GET", /^\/customers\/(\d+)\/history$/, history, N],
  ["POST", /^\/customers\/(\d+)\/photos$/, uploadPhotos, N],
  ["GET", /^\/customers\/(\d+)$/, get, N],
  ["POST", /^\/customers$/, create],
  ["PUT", /^\/customers\/(\d+)$/, update, N],
  ["DELETE", /^\/customers\/(\d+)$/, remove, N],
  ["POST", /^\/bills$/, create2],
  ["GET", /^\/bills$/, list2],
  ["GET", /^\/bills\/([a-zA-Z0-9-]+)$/, get2],
  ["PUT", /^\/bills\/(\d+)$/, update2, N],
  ["PUT", /^\/bills\/(\d+)\/amount$/, updateAmount, N],
  ["POST", /^\/bills\/(\d+)\/photos$/, updatePhotos, N],
  ["POST", /^\/bills\/(\d+)\/cancel$/, cancel, N],
  ["DELETE", /^\/bills\/(\d+)$/, remove2, N],
  ["POST", /^\/sync\/push$/, push],
  ["GET", /^\/sync\/pull$/, pull],
  ["GET", /^\/reports\/summary$/, summary],
  ["GET", /^\/reports\/head-office-dashboard$/, dashboard],
  ["GET", /^\/reports\/monthly$/, monthly],
  ["GET", /^\/reports\/branch-comparison$/, branchComparison],
  ["GET", /^\/reports\/cancelled-edited$/, cancelledAndEdited],
  ["GET", /^\/reports\/customer-bills$/, customerBills],
  ["GET", /^\/reports\/export\.csv$/, exportCsv2],
  ["GET", /^\/settings$/, settings],
  ["POST", /^\/settings$/, saveSetting],
  ["GET", /^\/settings\/audit-log$/, auditLog],
  ["GET", /^\/public\/branches$/, publicBranches],
  ["GET", /^\/public\/company$/, company],
  ["GET", /^\/public\/rate$/, rate],
  ["POST", /^\/public\/rate$/, saveRate],
  ["POST", /^\/public\/enquiry$/, enquiry],
  ["GET", /^\/public\/enquiries$/, enquiries],
  ["GET", /^\/files\/(.+)$/, serve]
];
async function parse(request) {
  const type = request.headers.get("Content-Type") || "", files = {};
  if (type.includes("application/json")) {
    const j = JSON.parse(await request.text() || "{}");
    return [j && typeof j === "object" && !Array.isArray(j) ? j : {}, files];
  }
  if (!type.includes("form")) return [{}, files];
  const input = {};
  for (const [k, v] of await request.formData()) if (typeof v === "string") input[k] = v;
  else files[k] = v;
  if (input._json) Object.assign(input, JSON.parse(input._json));
  return [input, files];
}
var err = (message, status) => Response.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
async function handleApi(request, env) {
  const url = new URL(request.url), path = url.pathname.replace(/^\/api/, "").replace(/\/+$/, "");
  try {
    for (const [m, re, fn, cast] of R) {
      const hit = m === request.method && path.match(re);
      if (!hit) continue;
      const c = { request, env, db: env.DB, query: url.searchParams, ip: request.headers.get("CF-Connecting-IP") || "0.0.0.0", input: {}, files: {} };
      if (m !== "GET") {
        try {
          [c.input, c.files] = await parse(request);
        } catch {
          return err("The request could not be read", 400);
        }
      }
      return await fn(c, ...hit[1] === void 0 ? [] : [cast ? cast(hit[1]) : hit[1]]);
    }
    return err("Not found", 404);
  } catch (e) {
    if (e instanceof HttpError) return err(e.message, e.status);
    console.error("api error", request.method, path, String(e?.stack || e));
    return err("Server error", 500);
  }
}

// src/index.js
var LIMIT = 30 * 1024 * 1024;
var Api = class extends DurableObject {
  fetch(request) {
    return handleApi(request, this.env);
  }
};
var index_default = {
  async fetch(request, env) {
    if (Number(request.headers.get("Content-Length") || 0) > LIMIT) return Response.json({ error: "Upload is too large" }, { status: 413 });
    const res = await env.API.get(env.API.idFromName("main"), { locationHint: "apac" }).fetch(request);
    const out = new Response(res.body, res);
    out.headers.set("X-Robots-Tag", "noindex, nofollow");
    out.headers.set("X-Content-Type-Options", "nosniff");
    return out;
  }
};
export {
  Api,
  index_default as default
};
