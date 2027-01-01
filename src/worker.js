// AnderX vpn-bot 4.0.0. Cloudflare Workers + D1.
// متغیرهای لازم: BOT_TOKEN, WEBHOOK_SECRET, ADMIN_IDS, WEBAPP_URL
// برای پنل وب (/admin): Secret با نام ADMIN_PASSWORD (حداقل ۸ کاراکتر)
// اختیاری: PAY_INFO (پیش‌فرض اطلاعات پرداخت)، ALLOWED_ORIGINS (آدرس‌های اضافه برای CORS، با کاما)
// بایندینگ D1 با نام: DB
// (اختیاری) Cron Trigger برای پاک‌سازی سفارش‌های منقضی: هر ساعت
// جدید در v4: انبار لینک + تحویل خودکار، پرداخت با کیف پول، کد تخفیف، سرویس‌های من (لیست + جزئیات + جستجو)


import MINI_APP_HTML from "./miniapp.html";
import ADMIN_HTML from "./admin.html";

const APP_EXTRA_JS = `
async function loadWallet() {
  try {
    const d = await api("/api/wallet");
    SETTINGS = { balance: d.balance || 0, verified: !!d.verified, verify_status: d.verify_status || null, card_visible: !!d.card_visible, pay_info: d.pay_info || "", min_topup: d.min_topup || 10000, crypto: d.crypto || {} };
  } catch (e) { toast(e.message, true); }
  renderVerify();
}
function renderVerify() {
  const v = SETTINGS.verified;
  const st = SETTINGS.verify_status;
  const txt = v ? "احراز هویت شده" : st === "rejected" ? "احراز هویت رد شده" : st === "pending" ? "در انتظار بررسی" : "احراز هویت نشده";
  const col = v ? "var(--ok)" : "var(--warn)";
  ["#vBadge", "#wVerify"].forEach((sel) => { const el = $(sel); el.style.color = col; el.querySelector("span:last-child").textContent = txt; });
  $("#pVer").textContent = txt; $("#pVer").style.color = col;
  $("#pBal").textContent = toman(SETTINGS.balance);
  $("#wBal").textContent = toman(SETTINGS.balance);
  const card = $("#wCard"), note = $("#cardNote");
  const lk0 = $("#cardBox .lock"); if (lk0) lk0.remove();
  if (SETTINGS.card_visible && SETTINGS.pay_info) {
    card.textContent = SETTINGS.pay_info; card.style.filter = "none";
    note.textContent = "شماره‌ی کارت بالا را کپی و واریز کن، سپس رسید را در ربات بفرست.";
    $("#copyCard").classList.remove("hidden");
  } else if (SETTINGS.card_visible) {
    card.textContent = "هنوز تنظیم نشده"; note.textContent = "ادمین هنوز شماره کارت را ثبت نکرده است.";
    $("#copyCard").classList.add("hidden");
  } else {
    card.textContent = "•••• •••• •••• ••••"; card.style.filter = "blur(4px)";
    note.innerHTML = "";
    $("#copyCard").classList.add("hidden");
    const lk = document.createElement("div"); lk.className = "lock"; lk.style.marginTop = "10px";
    lk.textContent = "پرداخت با ارز دیجیتال بدون احراز هویت امکان‌پذیر است.";
    note.parentNode.insertBefore(lk, note.nextSibling);
  }
}
function payOverlay(title, nodes) {
  let old = document.getElementById("payOv"); if (old) old.remove();
  const ov = document.createElement("div");
  ov.id = "payOv";
  ov.setAttribute("style", "position:fixed;inset:0;z-index:50;background:#000a;display:flex;align-items:flex-end;justify-content:center");
  const box = document.createElement("div");
  box.setAttribute("style", "width:100%;max-width:520px;max-height:90vh;overflow:auto;background:#12162a;color:#f3f5ff;border-radius:18px 18px 0 0;padding:18px;font-size:14px;line-height:1.8");
  const top = document.createElement("div"); top.setAttribute("style", "display:flex;justify-content:space-between;align-items:center;margin-bottom:10px");
  const t = document.createElement("b"); t.textContent = title;
  const x = document.createElement("button"); x.textContent = "✕"; x.setAttribute("style", "background:none;border:0;color:#fff;font-size:18px");
  x.onclick = function () { ov.remove(); };
  top.append(t, x); box.append(top);
  nodes.forEach(function (n) { box.append(n); });
  ov.append(box); document.body.append(ov);
}
function payBtn(text, fn) {
  const b = document.createElement("button"); b.textContent = text;
  b.setAttribute("style", "display:block;width:100%;margin:8px 0;padding:12px;border:0;border-radius:12px;background:linear-gradient(135deg,#3d7bff,#8a4dff);color:#fff;font:inherit;font-weight:700");
  b.onclick = fn; return b;
}
function payNote(text) {
  const p = document.createElement("p"); p.textContent = text;
  p.setAttribute("style", "margin:6px 0;color:#9aa3cf;font-size:13px"); return p;
}
function payBox(text) {
  const d = document.createElement("div"); d.textContent = text;
  d.setAttribute("style", "direction:ltr;font-family:monospace;padding:12px;background:#0006;border-radius:10px;margin:8px 0;word-break:break-all"); return d;
}
async function submitOrder(pay) {
  if (!sheetPlan) return;
  const btn = pay === "wallet" ? $("#osWallet") : $("#osSubmit");
  const old = btn.textContent; btn.disabled = true; btn.textContent = "در حال ثبت…";
  try {
    const d = await api("/api/order", { method: "POST", body: JSON.stringify({ plan_id: sheetPlan.id, coupon: appliedCoupon || undefined, pay: pay === "wallet" ? "wallet" : undefined }) });
    closeSheets();
    if (d.paid) { toast(d.delivered ? "پرداخت شد و سرویس تحویل داده شد." : "پرداخت شد؛ لینک به‌زودی می‌آید."); loadWallet(); }
    else payChooser(d.code, d.price);
  } catch (e) { $("#osMsg").style.color = "var(--bad)"; $("#osMsg").textContent = e.message; }
  btn.disabled = false; btn.textContent = old;
}
function payChooser(oid, price) {
  payOverlay("پرداخت سفارش " + oid, [
    payNote("سفارش ثبت شد. مبلغ: " + price + ". روش پرداخت را انتخاب کن."),
    payBtn("💳 کارت به کارت", function () { payCard(oid, price); }),
    payBtn("🪙 ارز دیجیتال", function () { payCoins(oid, price); }),
    payBtn("📎 ارسال عکس رسید", function () { pickReceipt(oid); }),
  ]);
}
function payCard(oid, price) {
  const nodes = [];
  if (SETTINGS.card_visible && SETTINGS.pay_info) {
    nodes.push(payBox(SETTINGS.pay_info), payNote("مبلغ را واریز کن، سپس رسید را همین‌جا در ربات بفرست تا ادمین بررسی کند."));
  } else {
    nodes.push(payNote("شماره کارت برای حساب تو نمایش داده نمی‌شود. با ارز دیجیتال پرداخت کن یا با پشتیبانی تماس بگیر."));
  }
  nodes.push(payBtn("⬅️ بازگشت", function () { payChooser(oid, price); }));
  payOverlay("کارت به کارت", nodes);
}
function payCoins(oid, price) {
  const c = SETTINGS.crypto || {};
  const coins = [["trx", "ترون (TRX)"], ["usdt", "تتر (USDT)"], ["ton", "گرام (TON)"]].filter(function (x) { return c[x[0]]; });
  const nodes = coins.length ? [] : [payNote("هیچ ولت ارزی فعالی تنظیم نشده است.")];
  coins.forEach(function (x) { nodes.push(payBtn(x[1], function () { payQuote(oid, x[0], x[1], price); })); });
  nodes.push(payBtn("⬅️ بازگشت", function () { payChooser(oid, price); }));
  payOverlay("ارز دیجیتال", nodes);
}
async function payQuote(oid, coin, name, price) {
  payOverlay("پرداخت " + name, [payNote("در حال دریافت قیمت لحظه‌ای…")]);
  try {
    const q = await api("/api/order/quote", { method: "POST", body: JSON.stringify({ order_id: oid, coin: coin }) });
    const inp = document.createElement("textarea");
    inp.placeholder = "هش تراکنش (TXID) را اینجا بچسبان";
    inp.setAttribute("style", "width:100%;min-height:70px;margin:8px 0;padding:10px;border-radius:10px;border:1px solid #262d58;background:#090c1e;color:#fff;direction:ltr");
    const submitTx = payBtn("✅ ثبت TXID", async function () {
      const t = inp.value.trim();
      if (!t) return toast("TXID را وارد کن.", true);
      submitTx.disabled = true;
      try {
        await api("/api/order/txid", { method: "POST", body: JSON.stringify({ order_id: oid, txid: t }) });
        const ov = document.getElementById("payOv"); if (ov) ov.remove();
        toast("TXID ثبت شد و برای بررسی ارسال شد."); loadWallet();
      } catch (e) { toast(e.message, true); submitTx.disabled = false; }
    });
    payOverlay("پرداخت " + name, [
      payNote("مبلغ دقیق: " + q.amount + " " + coin.toUpperCase() + " (" + fa(15) + " دقیقه معتبر است)"),
      payBox(q.wallet),
      payBtn("📋 کپی آدرس", function () { copy(q.wallet, "آدرس کپی شد."); }),
      inp, submitTx,
      payBtn("⬅️ بازگشت", function () { payCoins(oid, price); }),
    ]);
  } catch (e) {
    payOverlay("خطا", [payNote(e.message), payBtn("⬅️ بازگشت", function () { payCoins(oid, price); })]);
  }
}
async function adminMiniLoad(id) {
  payOverlay("مدیریت کاربر " + id, [payNote("در حال دریافت…")]);
  try {
    const d = await api("/api/admin/user?id=" + encodeURIComponent(id));
    adminMiniRender(d);
  } catch (e) {
    payOverlay("خطا", [payNote(e.message), payBtn("⬅️ بازگشت", function () { adminMiniUsers(0, String(id)); })]);
  }
}
function adminMiniRender(d) {
  const u = d.user;
  const id = u.id;
  const st = u.verified ? "تأیید شده" : u.verify_status === "rejected" ? "رد شده" : u.verify_status === "pending" ? "در انتظار بررسی" : "ثبت نشده";
  const nodes = [
    payNote("👤 " + (u.name || "—") + (u.username ? " (@" + u.username + ")" : "")),
    payNote("آیدی: " + id),
    payNote("احراز هویت: " + st),
    payNote("نمایش کارت بدون احراز: " + (u.card_override ? "فعال" : "غیرفعال")),
    payNote("وضعیت: " + (u.banned ? "مسدود" : "فعال") + (u.deleted ? " (حذف‌شده)" : "")),
    payNote("موجودی: " + toman(u.balance)),
    payBtn(u.banned ? "✅ آزاد کردن" : "⛔ مسدود کردن", function () { adminMiniAct(id, u.banned ? "unban" : "ban"); }),
    payBtn(u.card_override ? "🙈 پنهان کردن کارت" : "💳 نمایش کارت", function () { adminMiniAct(id, u.card_override ? "chide" : "cshow"); }),
    payBtn("✅ تأیید احراز", function () { adminMiniAct(id, "vok"); }),
    payBtn("❌ رد احراز", function () { adminMiniAct(id, "vno"); }),
    payBtn("🔄 باز کردن احراز دوباره", function () { adminMiniAct(id, "vreset"); }),
  ];
  if (u.is_admin && d.super) {
    nodes.push(payBtn(u.can_users ? "👮 گرفتن دسترسی کنترل کاربران" : "👮 دادن دسترسی کنترل کاربران", function () { adminMiniAct(id, "perm", { value: u.can_users ? "off" : "on" }); }));
  }
  nodes.push(payNote("سرویس‌های این کاربر:"));
  (d.services || []).forEach(function (s) {
    nodes.push(payNote("• " + (s.plan_name || "سرویس") + " (" + s.status_text + ")"));
    nodes.push(payBtn("🗑 حذف این سرویس", function () { adminMiniAct(id, "dsvc", { order_id: s.order_id }); }));
  });
  const link = document.createElement("textarea");
  link.placeholder = "لینک سرویس (vless://…)";
  link.setAttribute("style", "width:100%;min-height:60px;margin:6px 0;padding:10px;border-radius:10px;border:1px solid #262d58;background:#090c1e;color:#fff;direction:ltr");
  const name = document.createElement("input");
  name.placeholder = "نام بسته (اختیاری)";
  name.setAttribute("style", "width:100%;padding:10px;border-radius:10px;border:1px solid #262d58;background:#090c1e;color:#fff;margin:6px 0");
  nodes.push(link, name, payBtn("➕ افزودن سرویس", function () { adminMiniAct(id, "addsvc", { link: link.value.trim(), name: name.value.trim() }); }));
  nodes.push(payBtn("🗑 حذف کاربر", function () { if (window.confirm("کاربر حذف شود؟ (مسدود و سرویس‌هایش مخفی می‌شود)")) adminMiniAct(id, "deluser"); }));
  nodes.push(payBtn("⬅️ لیست کاربران", function () { adminMiniUsers(0, ""); }));
  payOverlay("مدیریت کاربر " + id, nodes);
}
async function adminMiniAct(id, action, extra) {
  try {
    const body = Object.assign({ id: Number(id), action: action }, extra || {});
    const r = await api("/api/admin/user", { method: "POST", body: JSON.stringify(body) });
    if (!r.ok && r.text === "") throw new Error("خطا");
    toast(r.text || "انجام شد.");
    adminMiniRender(r);
  } catch (e) { toast(e.message, true); }
}
function adminSecBtn(label, allowed, kind, fn) {
  const colors = { normal: "linear-gradient(135deg,#3d7bff,#8a4dff)", verify: "linear-gradient(135deg,#1fbf8f,#0c8c6a)", super: "linear-gradient(135deg,#ffb020,#ff6a00)" };
  const b = document.createElement("button");
  b.textContent = allowed ? label : "🔒 " + label;
  b.setAttribute("style", "display:block;width:100%;margin:8px 0;padding:12px;border:0;border-radius:12px;color:#fff;font:inherit;font-weight:700;background:" + (allowed ? colors[kind] : "#262d58") + ";opacity:" + (allowed ? "1" : "0.6"));
  b.onclick = allowed ? fn : function () { toast("این بخش برای نقش شما باز نیست.", true); };
  return b;
}
function adminMiniHub() {
  payOverlay("🛡 بخش ادمین", [payNote("در حال دریافت…")]);
  api("/api/admin/hub").then(function (h) {
    const r = h.roles || {};
    payOverlay("🛡 بخش ادمین", [
      adminSecBtn("🎫 تیکت‌های پشتیبانی", r.tickets, "normal", adminMiniTickets),
      adminSecBtn("🧾 بررسی رسیدها", r.receipts, "normal", adminMiniReceipts),
      adminSecBtn("🔐 بررسی احراز هویت", r.verify, "verify", adminMiniVerify),
      adminSecBtn("👑 منوی کنترل یوزرها", r.users, "super", function () { adminMiniUsers(0, ""); }),
      adminSecBtn("👑 مدیریت نمایندگان", r.reps, "super", adminMiniReps),
    ]);
  }).catch(function (e) { payOverlay("خطا", [payNote(e.message)]); });
}
async function adminMiniUsers(page, q) {
  payOverlay("👑 کنترل یوزرها", [payNote("در حال دریافت…")]);
  try {
    const d = await api("/api/admin/users?page=" + page + "&q=" + encodeURIComponent(q || ""));
    const inp = document.createElement("input");
    inp.placeholder = "جست‌وجو: آیدی، نام یا نام کاربری";
    inp.value = q || "";
    inp.setAttribute("style", "width:100%;padding:10px;border-radius:10px;border:1px solid #262d58;background:#090c1e;color:#fff;margin:6px 0");
    const nodes = [inp, payBtn("🔍 جست‌وجو", function () { adminMiniUsers(0, inp.value.trim()); }), payNote(d.total + " کاربر")];
    d.items.forEach(function (u) { nodes.push(payBtn(adminUserLabel(u), function () { adminMiniLoad(u.id); })); });
    if (d.page > 0) nodes.push(payBtn("◀️ قبلی", function () { adminMiniUsers(d.page - 1, q); }));
    nodes.push(payNote("صفحه " + (d.page + 1) + " از " + d.pages));
    if (d.page + 1 < d.pages) nodes.push(payBtn("بعدی ▶️", function () { adminMiniUsers(d.page + 1, q); }));
    nodes.push(payBtn("⬅️ بخش ادمین", adminMiniHub));
    payOverlay("👑 کنترل یوزرها", nodes);
  } catch (e) { payOverlay("خطا", [payNote(e.message)]); }
}
function adminUserLabel(u) {
  return (u.name || "بدون نام") + (u.username ? " @" + u.username : "") + " · " + u.id + (u.banned ? " ⛔" : "") + (u.deleted ? " 🗑" : "");
}
async function adminMiniTickets() {
  payOverlay("🎫 تیکت‌ها", [payNote("در حال دریافت…")]);
  try {
    const d = await api("/api/admin/tickets");
    const nodes = d.items.length ? [] : [payNote("تیکت بازی وجود ندارد.")];
    d.items.forEach(function (t) { nodes.push(payBtn("#" + t.id + " · " + (t.name || "کاربر") + " · " + t.subject, function () { adminMiniTicket(t.id); })); });
    nodes.push(payBtn("⬅️ بخش ادمین", adminMiniHub));
    payOverlay("🎫 تیکت‌ها", nodes);
  } catch (e) { payOverlay("خطا", [payNote(e.message)]); }
}
async function adminMiniTicket(id) {
  payOverlay("تیکت #" + id, [payNote("در حال دریافت…")]);
  try {
    const d = await api("/api/admin/ticket?id=" + encodeURIComponent(id));
    const nodes = [payNote("کاربر: " + (d.ticket.name || "—") + " · " + d.ticket.user_id)];
    d.messages.forEach(function (m) { nodes.push(payNote((m.sender === "admin" ? "🛟 پشتیبانی: " : "👤 کاربر: ") + m.text)); });
    if (d.ticket.status !== "closed") {
      const ta = document.createElement("textarea");
      ta.placeholder = "پاسخ…";
      ta.setAttribute("style", "width:100%;min-height:70px;margin:8px 0;padding:10px;border-radius:10px;border:1px solid #262d58;background:#090c1e;color:#fff");
      nodes.push(ta, payBtn("✉️ ارسال پاسخ", async function () {
        const t = ta.value.trim();
        if (!t) return toast("متن پاسخ را بنویس.", true);
        try { await api("/api/admin/ticket", { method: "POST", body: JSON.stringify({ id: id, action: "reply", text: t }) }); toast("ارسال شد."); adminMiniTicket(id); }
        catch (e) { toast(e.message, true); }
      }), payBtn("✅ بستن تیکت", async function () {
        try { await api("/api/admin/ticket", { method: "POST", body: JSON.stringify({ id: id, action: "close" }) }); toast("بسته شد."); adminMiniTickets(); }
        catch (e) { toast(e.message, true); }
      }));
    }
    nodes.push(payBtn("⬅️ تیکت‌ها", adminMiniTickets));
    payOverlay("تیکت #" + id, nodes);
  } catch (e) { payOverlay("خطا", [payNote(e.message)]); }
}
async function adminMiniReceipts() {
  payOverlay("🧾 بررسی رسیدها", [payNote("در حال دریافت…")]);
  try {
    const d = await api("/api/admin/receipts");
    const nodes = d.items.length ? [] : [payNote("رسید در انتظار بررسی نیست.")];
    d.items.forEach(function (x) { nodes.push(payBtn(x.title + " · " + (x.name || "کاربر") + " · " + x.user_id, function () { adminMiniReceipt(x); })); });
    nodes.push(payBtn("⬅️ بخش ادمین", adminMiniHub));
    payOverlay("🧾 بررسی رسیدها", nodes);
  } catch (e) { payOverlay("خطا", [payNote(e.message)]); }
}
function adminMiniReceipt(x) {
  const img = document.createElement("img");
  img.alt = "رسید";
  img.setAttribute("style", "max-width:100%;border-radius:12px;margin:8px 0");
  const nodes = [
    payNote((x.kind === "o" ? "سفارش " : "شارژ ") + x.id + " · " + x.title),
    payNote("کاربر: " + (x.name || "—") + (x.username ? " @" + x.username : "") + " · " + x.user_id),
    payNote("💳 کارت ثبت‌شده: " + (x.card.pay_card || "ثبت نشده")),
    payNote("👤 صاحب کارت: " + (x.card.card_owner || "—")),
    img,
  ];
  const act = async function (action, link) {
    try {
      await api("/api/admin/receipt", { method: "POST", body: JSON.stringify({ kind: x.kind, id: x.id, action: action, link: link || "" }) });
      toast("انجام شد.");
      adminMiniReceipts();
    } catch (e) { toast(e.message, true); }
  };
  nodes.push(payBtn("✅ تأیید", function () { act("approve"); }), payBtn("❌ رد", function () { act("reject"); }));
  if (x.kind === "o") {
    const inp = document.createElement("textarea");
    inp.placeholder = "لینک ساب (vless://… یا https://…)";
    inp.setAttribute("style", "width:100%;min-height:60px;margin:8px 0;padding:10px;border-radius:10px;border:1px solid #262d58;background:#090c1e;color:#fff;direction:ltr");
    nodes.push(inp, payBtn("📨 تحویل با این لینک", function () { act("deliver", inp.value.trim()); }));
  }
  nodes.push(payBtn("⬅️ رسیدها", adminMiniReceipts));
  payOverlay("بررسی رسید", nodes);
  fetch(API + "/api/admin/receipt?kind=" + x.kind + "&id=" + encodeURIComponent(x.id), { headers: { Authorization: "tma " + initData } })
    .then(function (r) { if (!r.ok) throw new Error("عکس رسید در دسترس نیست."); return r.blob(); })
    .then(function (b) { img.src = URL.createObjectURL(b); })
    .catch(function (e) { img.replaceWith(payNote(e.message)); });
}
async function adminMiniVerify() {
  payOverlay("🔐 بررسی احراز هویت", [payNote("در حال دریافت…")]);
  try {
    const d = await api("/api/admin/verify");
    const nodes = d.items.length ? [] : [payNote("درخواست احراز در انتظار نیست.")];
    d.items.forEach(function (u) {
      nodes.push(payNote("👤 " + (u.name || "—") + (u.username ? " @" + u.username : "") + " · " + u.user_id));
      nodes.push(payNote("📱 +" + u.phone + " · 💳 " + u.pay_card + " · صاحب کارت: " + u.card_owner));
      nodes.push(payBtn("✅ تأیید", function () { adminMiniVerifyAct(u.user_id, "ok"); }));
      nodes.push(payBtn("❌ رد", function () { adminMiniVerifyAct(u.user_id, "no"); }));
    });
    nodes.push(payBtn("⬅️ بخش ادمین", adminMiniHub));
    payOverlay("🔐 بررسی احراز هویت", nodes);
  } catch (e) { payOverlay("خطا", [payNote(e.message)]); }
}
async function adminMiniVerifyAct(id, action) {
  try {
    await api("/api/admin/verify", { method: "POST", body: JSON.stringify({ id: id, action: action }) });
    toast("ثبت شد.");
    adminMiniVerify();
  } catch (e) { toast(e.message, true); }
}
function pickReceipt(oid) {
  const inp = document.createElement("input");
  inp.type = "file";
  inp.accept = "image/*";
  inp.onchange = async function () {
    const f = inp.files && inp.files[0];
    if (!f) return;
    const fd = new FormData();
    fd.append("file", f);
    fd.append("order_id", String(oid));
    toast("در حال ارسال رسید…");
    try {
      const r = await fetch(API + "/api/receipt", { method: "POST", headers: { Authorization: "tma " + initData }, body: fd }).then(function (x) { return x.json(); });
      if (!r.ok) throw new Error(r.error || "ارسال ناموفق بود.");
      const ov = document.getElementById("payOv"); if (ov) ov.remove();
      toast("رسید ثبت شد و برای بررسی ارسال شد.");
    } catch (e) { toast(e.message, true); }
  };
  inp.click();
}
function repInp(placeholder, value, type) {
  const inp = document.createElement("input");
  inp.placeholder = placeholder;
  if (value !== undefined && value !== null) inp.value = String(value);
  if (type) inp.type = type;
  inp.setAttribute("style", "width:100%;padding:10px;border-radius:10px;border:1px solid #262d58;background:#090c1e;color:#fff;margin:6px 0");
  return inp;
}
function repArea(placeholder) {
  const ta = document.createElement("textarea");
  ta.placeholder = placeholder;
  ta.setAttribute("style", "width:100%;min-height:70px;margin:8px 0;padding:10px;border-radius:10px;border:1px solid #262d58;background:#090c1e;color:#fff");
  return ta;
}
function repSel(options, value) {
  const sel = document.createElement("select");
  sel.setAttribute("style", "width:100%;padding:10px;border-radius:10px;border:1px solid #262d58;background:#090c1e;color:#fff;margin:6px 0");
  options.forEach(function (o) {
    const op = document.createElement("option");
    op.value = String(o[0]); op.textContent = o[1];
    if (String(o[0]) === String(value)) op.selected = true;
    sel.append(op);
  });
  return sel;
}
async function repOpen() {
  payOverlay("🤝 نمایندگی", [payNote("در حال دریافت…")]);
  try {
    const d = await api("/api/rep");
    if (d.is_rep) repPanelView(d); else repApplyView(d);
  } catch (e) { payOverlay("خطا", [payNote(e.message)]); }
}
function repApplyView(d) {
  const brand = repInp("نام برند (۳ تا ۴۰ حرف)");
  const contact = repInp("راه ارتباط: @آیدی، موبایل یا ایمیل");
  const sales = repInp("فروش تقریبی (مثلاً ماهی ۲۰ تا)");
  const note = repArea("توضیح (اختیاری)");
  const nodes = [];
  if (d.pending) nodes.push(payNote("⏳ درخواستت در انتظار بررسی مدیریت است؛ نتیجه در ربات خبر داده می‌شود."));
  nodes.push(
    payNote("با تأیید نمایندگی، تخفیف نمایندگی روی همه‌ی خریدهایت اعمال می‌شود و می‌توانی گروهی از کیف پول بخری."),
    brand, contact, sales, note,
    payBtn("🤝 ارسال درخواست نمایندگی", async function () {
      try {
        await api("/api/rep", { method: "POST", body: JSON.stringify({
          action: "apply", brand: brand.value.trim(), contact: contact.value.trim(),
          sales: sales.value.trim(), note: note.value.trim() }) });
        toast("درخواست ثبت شد و برای مدیریت ارسال شد.");
        repOpen();
      } catch (e) { toast(e.message, true); }
    })
  );
  payOverlay("🤝 درخواست نمایندگی", nodes);
}
function repUnit(plan, rep) {
  return Math.max(plan.price - Math.floor(plan.price * rep.discount / 100), Math.min(plan.price, 1000));
}
function repPanelView(d) {
  const rep = d.rep, st = rep.stats, tr = rep.trial || {};
  const cats = {};
  (d.catalog.categories || []).forEach(function (c) { cats[c.key] = c.name; });
  const plans = (d.catalog.plans || []).map(function (p) {
    const title = (cats[p.category] ? cats[p.category] + " · " : "") +
      (p.unlimited ? "نامحدود" : fa(p.gb) + " گیگ") + (p.days ? " · " + fa(p.days) + " روزه" : "");
    return [p.id, title + " · " + toman(repUnit(p, rep))];
  });
  const planSel = repSel(plans.length ? plans : [["", "بسته‌ای نیست"]], plans.length ? plans[0][0] : "");
  const qty = repInp("تعداد (حداکثر " + fa(rep.bulk_max) + ")", 1, "number");
  const nodes = [
    payNote("👑 " + (rep.brand || "نماینده") + " · تخفیف نمایندگی " + fa(rep.discount) + "٪ (جای کد تخفیف)"),
    payNote("💰 موجودی کیف پول: " + toman(d.balance)),
    payNote("🧾 خرید امروز: " + fa(rep.cap_used) + " از سقف " + fa(rep.daily_limit)),
    payNote("📊 فروش تحویل‌شده — امروز: " + fa(st.today.n) + " عدد · " + toman(st.today.sum) +
      " | این ماه: " + fa(st.month.n) + " عدد · " + toman(st.month.sum) +
      " | کل: " + fa(st.total.n) + " عدد · " + toman(st.total.sum) +
      " | سهم تو: " + fa(st.share) + "٪"),
    payNote("🛒 خرید گروهی از کیف پول:"),
    planSel, qty,
    payBtn("✅ خرید گروهی و تحویل", async function () {
      const q = Number(qty.value);
      if (!planSel.value || !q || q < 1) return toast("بسته و تعداد را انتخاب کن.", true);
      try {
        const r = await api("/api/rep", { method: "POST", body: JSON.stringify({
          action: "bulk", plan_id: Number(planSel.value), qty: q }) });
        const out = [payNote("✅ " + fa(r.orders.length) + " سرویس خریداری شد · مبلغ کل " + toman(r.total))];
        r.orders.forEach(function (o, i) {
          out.push(payNote(fa(i + 1) + ". کد " + o.id + (o.link ? "" : " · ⏳ در انتظار تحویل")));
          if (o.link) {
            out.push(payBox(o.link));
            out.push(payBtn("📋 کپی لینک " + fa(i + 1), function () { copy(o.link, "لینک کپی شد."); }));
          }
        });
        if (r.error) out.push(payNote("⚠️ ادامه‌ی خرید متوقف شد: " + r.error));
        out.push(payBtn("⬅️ پنل نمایندگی", repOpen));
        payOverlay("🛒 نتیجه خرید گروهی", out);
        if (typeof loadWallet === "function") loadWallet();
      } catch (e) { toast(e.message, true); }
    })
  ];
  if (tr.enabled && tr.limit) {
    const tq = repInp("تعداد تست (باقی‌مانده " + fa(tr.remaining) + " از " + fa(tr.limit) + ")", 1, "number");
    nodes.push(payNote("🎁 تست سهمیه‌ای:"), tq, payBtn("🎁 گرفتن تست", async function () {
      const q = Number(tq.value);
      if (!q || q < 1) return toast("تعداد تست را وارد کن.", true);
      try {
        const r = await api("/api/rep", { method: "POST", body: JSON.stringify({ action: "trial", qty: q }) });
        const out = [payNote("🎁 " + fa(r.links.length) + " تست آماده است (باقی‌مانده: " + fa(r.remaining) + ")")];
        r.links.forEach(function (l, i) {
          out.push(payBox(l));
          out.push(payBtn("📋 کپی تست " + fa(i + 1), function () { copy(l, "لینک کپی شد."); }));
        });
        if (r.error) out.push(payNote("⚠️ ادامه متوقف شد: " + r.error));
        out.push(payBtn("⬅️ پنل نمایندگی", repOpen));
        payOverlay("🎁 تست‌های نماینده", out);
      } catch (e) { toast(e.message, true); }
    }));
  }
  nodes.push(payBtn("🔄 بروزرسانی", repOpen));
  payOverlay("👑 پنل نمایندگی", nodes);
}
async function adminMiniReps() {
  payOverlay("👑 مدیریت نمایندگان", [payNote("در حال دریافت…")]);
  try {
    const d = await api("/api/admin/reps");
    const nodes = [payNote("🤝 درخواست در انتظار: " + fa(d.requests.length) + " · 👑 نماینده: " + fa(d.reps.length))];
    d.requests.forEach(function (r) {
      nodes.push(payNote("🤝 #" + r.id + " · " + r.brand + " · " + (r.full_name || "—") +
        (r.username ? " @" + r.username : "") + " · " + r.user_id));
      nodes.push(payNote("📞 " + r.contact + " · 📈 " + r.sales + (r.note ? " · 📝 " + r.note : "")));
      nodes.push(payBtn("✅ تأیید (۰٪ / سقف ۲۰ / گروهی ۱۰)", function () {
        adminMiniRepAct({ action: "decide", id: r.id, approve: true });
      }));
      nodes.push(payBtn("❌ رد درخواست", function () {
        adminMiniRepAct({ action: "decide", id: r.id, approve: false });
      }));
    });
    d.reps.forEach(function (r) {
      const disc = repInp("تخفیف ٪ (۰ تا ۹۰)", r.discount, "number");
      const daily = repInp("سقف خرید روزانه", r.daily_limit, "number");
      const bulk = repInp("سقف خرید گروهی", r.bulk_max, "number");
      const tOn = repSel([["0", "🎁 اجازه گرفتن تست: خاموش"], ["1", "🎁 اجازه گرفتن تست: روشن"]], r.trial_enabled ? "1" : "0");
      const tLim = repInp("تعداد تست مجاز", r.trial_limit, "number");
      const tPer = repSel([["forever", "دوره سهمیه تست: همیشگی"], ["daily", "دوره سهمیه تست: روزانه"], ["monthly", "دوره سهمیه تست: ماهانه"]], r.trial_period);
      nodes.push(payNote("👑 " + (r.brand || r.name || "نماینده") + " · " + r.user_id +
        (r.username ? " @" + r.username : "") + " · موجودی " + toman(r.balance || 0) +
        " · فروش کل " + fa(r.stats.total.n) + " عدد (سهم " + fa(r.stats.share) + "٪)" +
        (r.active ? "" : " · 🔴 غیرفعال")));
      nodes.push(disc, daily, bulk, payBtn("💾 ذخیره تنظیمات نماینده", function () {
        adminMiniRepAct({ action: "update", id: r.user_id,
          discount: disc.value, daily_limit: daily.value, bulk_max: bulk.value });
      }));
      nodes.push(tOn, tLim, tPer, payBtn("💾 ذخیره تست", function () {
        adminMiniRepAct({ action: "trialupdate", id: r.user_id,
          trial_enabled: tOn.value, trial_limit: tLim.value, trial_period: tPer.value });
      }));
      nodes.push(payBtn(r.active ? "🔴 غیرفعال کردن نماینده" : "🟢 فعال کردن نماینده", function () {
        adminMiniRepAct({ action: "update", id: r.user_id, active: r.active ? 0 : 1 });
      }));
      nodes.push(payBtn("🗑 حذف نماینده", function () {
        if (window.confirm("نماینده حذف شود؟ به او خبر داده می‌شود.")) {
          adminMiniRepAct({ action: "delete", id: r.user_id });
        }
      }));
    });
    const bc = repArea("متن پیام برای همه‌ی نمایندگان فعال…");
    nodes.push(payNote("📢 پیام به نمایندگان:"), bc, payBtn("📢 ارسال به نمایندگان", async function () {
      const t = bc.value.trim();
      if (!t) return toast("متن پیام را بنویس.", true);
      try {
        const r = await api("/api/admin/reps", { method: "POST", body: JSON.stringify({ action: "bcast", text: t }) });
        toast("ارسال شد: موفق " + fa(r.sent) + " · ناموفق " + fa(r.failed));
        adminMiniReps();
      } catch (e) { toast(e.message, true); }
    }));
    nodes.push(payBtn("⬅️ بخش ادمین", adminMiniHub));
    payOverlay("👑 مدیریت نمایندگان", nodes);
  } catch (e) {
    payOverlay("خطا", [payNote(e.message), payBtn("⬅️ بخش ادمین", adminMiniHub)]);
  }
}
async function adminMiniRepAct(body) {
  try {
    await api("/api/admin/reps", { method: "POST", body: JSON.stringify(body) });
    toast("انجام شد.");
    adminMiniReps();
  } catch (e) { toast(e.message, true); }
}
(function repTileInit() {
  function addTile(isRep) {
    if (document.getElementById("repTile")) return;
    const grid = document.querySelector("#p-home .grid");
    if (!grid) return;
    const t = document.createElement("button");
    t.id = "repTile";
    t.className = "tile glass";
    t.type = "button";
    t.innerHTML = '<svg class="ico" viewBox="0 0 24 24"><path d="M12 3l2.5 5.5L20 9l-4 4 1 6-5-2.8L7 19l1-6-4-4 5.5-.5z"/></svg>';
    const b = document.createElement("b");
    b.textContent = isRep ? "پنل نمایندگی" : "نمایندگی";
    const s = document.createElement("small");
    s.textContent = isRep ? "خرید گروهی و آمار" : "درخواست نمایندگی";
    t.append(b, s);
    t.onclick = function () { repOpen(); };
    grid.append(t);
  }
  api("/api/rep").then(function (d) { addTile(!!d.is_rep); })
    .catch(function () { addTile(false); });
})();

(function menuOffInit() {
  function apply() {
    fetch("/api/menuoff").then(function (r) { return r.json(); }).then(function (d) {
      const off = (d && d.off) || {};
      document.querySelectorAll("[data-tile]").forEach(function (el) { if (off[el.getAttribute("data-tile")]) el.style.display = "none"; });
      const rt = document.getElementById("repTile"); if (rt && off.rep) rt.style.display = "none";
    }).catch(function () {});
  }
  apply(); setTimeout(apply, 800); setTimeout(apply, 2000);
})();

(function adminTileInit() {
  function addTile() {
    if (document.getElementById("adminTile")) return;
    const plans = document.querySelector('#p-home .btn[data-go="shop"]');
    if (!plans || !plans.parentElement) return;
    // دکمه‌ی ادمین کنار «مشاهده‌ی پلن‌ها»؛ فقط برای ادمین‌ها ساخته می‌شود
    const wrap = document.createElement("div");
    wrap.setAttribute("style", "display:flex;gap:8px;flex-wrap:wrap;align-items:center");
    plans.parentElement.insertBefore(wrap, plans);
    wrap.append(plans);
    const t = document.createElement("button");
    t.id = "adminTile";
    t.className = "btn";
    t.type = "button";
    t.setAttribute("style", "display:inline-flex;align-items:center;gap:6px;border:1px solid #3d7bff;background:#0b0e24cc;color:#fff");
    t.innerHTML = '<svg class="ico" style="width:18px;height:18px" viewBox="0 0 24 24"><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="M12 8v4M12 16h.01"/></svg>ادمین';
    t.onclick = function () { adminMiniHub(); };
    wrap.append(t);
  }
  function check(tries) {
    api("/api/admin/hub").then(function (h) {
      if (h && h.ok) addTile();
    }).catch(function (e) {
      const msg = String((e && e.message) || "");
      if (!/unauthorized|forbidden|دسترسی/i.test(msg)) console.warn("admin hub:", msg);
      if (/Failed to fetch|NetworkError|Load failed/i.test(msg) && tries > 0) {
        setTimeout(function () { check(tries - 1); }, 1500);
      }
    });
  }
  check(2);
})();

`;

function appHtml() {
  const m = MINI_APP_HTML.match(/loadCatalog\(\);\r?\n\}\)\(\);/);
  let html;
  if (m) {
    html = MINI_APP_HTML.replace(m[0], () => "loadCatalog();\n" + APP_EXTRA_JS + "\n})();");
  } else {
    html = MINI_APP_HTML.replace("</body>", () => "<script>console.error(\"anderx: IIFE end marker not found; admin tile disabled\");</script>\n</body>");
  }
  return html.replaceAll("3.0.0", APP_VERSION).replaceAll("2.3.2", APP_VERSION);
}

const APP_VERSION = "4.0.0";
const JSON_H = { "Content-Type": "application/json; charset=utf-8" };
const SEC_H = { "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };

const officialChannelId = (env) => {
  const n = Number(env?.OFFICIAL_CHANNEL_ID);
  return Number.isSafeInteger(n) && n !== 0 ? n : null;
};
const officialChannelUsername = (env) => String(env?.OFFICIAL_CHANNEL_USERNAME || "").trim();
const officialChannelUrl = (env) => String(env?.OFFICIAL_CHANNEL_URL || "").trim();
const expectedBotId = (env) => {
  const n = Number(env?.EXPECTED_BOT_ID);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};
const auditGroupId = (env) => {
  const n = Number(env?.AUDIT_GROUP_ID);
  return Number.isSafeInteger(n) && n !== 0 ? n : null;
};
const auditTopicId = (env) => {
  const n = Number(env?.AUDIT_TOPIC_ID);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};

const APP_CODE_TTL_SEC = 300;
const APP_CODE_COOLDOWN_SEC = 120;
const APP_CODE_MAX_ATTEMPTS = 5;
const APP_CODE_AUDIT_HASHTAG = "#کد_برنامه";
const APP_CODE_AUDIT_MAX_RETRIES = 3;

const SEED_CATS = [
  ["vip", "VIP", "آیپی ثابت", "سرورهای اختصاصی با آیپی ثابت."],
  ["multi", "عادی", "مولتی‌لوکیشن", "چند لوکیشن با اتصال پایدار."],
];
const STATUS_FA = {
  awaiting_receipt: "منتظر ارسال رسید",
  pending: "در حال بررسی",
  approved: "پرداخت تأیید شد؛ منتظر لینک",
  rejected: "رد شد",
  delivered: "تحویل داده شد",
  cancelled: "لغو شد",
  expired: "منقضی شد",
};

const DEFAULTS = {
  ref_enabled: "1",
  ref_mode: "fixed",
  ref_value: "10000",
  ref_first_only: "0",
  order_expiry_h: "24",
  max_open: "3",
  min_topup: "10000",
  pay_info: "",
  support: "",
  trial_enabled: "1", // تست رایگان
  trial_info: "", // توضیح تست، مثلاً «۱ گیگ، ۱ روزه»
  trial_source: "stock", // منبع تست: stock = مخزن | panel:<id> = ساخت کاربر تستی در پنل
  trial_gb: "0.1", // حجم تست به گیگ (۰ = نامحدود، حداقل ۰.۱ = ۱۰۰ مگ)
  trial_days: "1", // مدت تست به روز (۰ = بدون محدودیت زمانی)
  trial_groups: "[]", // گروه‌های پنل برای کاربر تستی (JSON)
  wallet_trx: "", // آدرس ولت ترون (TRX/USDT-TRC20)
  wallet_usdt: "", // آدرس ولت تتر (USDT-TRC20 یا TRC20 مشترک)
  wallet_ton: "", // آدرس ولت گرام (TON)
  usd_irt: "0", // نرخ دلار به تومان (توسط ادمین)
};

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
    const cors = corsHeaders(request, env);
    const R = (obj, status = 200) =>
      new Response(JSON.stringify(obj), { status, headers: { ...JSON_H, ...SEC_H, ...cors } });

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...cors, ...SEC_H } });

    if (request.method === "POST" && path === "/internal/bc-continue") {
      if (!env.WEBHOOK_SECRET || !safeEqual(request.headers.get("x-bc-secret"), env.WEBHOOK_SECRET)) return new Response("Not Found", { status: 404 });
      let body; try { body = await request.json(); } catch { return new Response("Bad Request", { status: 400 }); }
      const bid = toInt(body?.id);
      if (!bid) return new Response("Bad Request", { status: 400 });
      ctx.waitUntil(bcContinue(env, bid).catch((e) => console.error("bc continue failed:", (e && e.stack) || e)));
      return new Response(JSON.stringify({ ok: true }), { status: 202, headers: JSON_H });
    }

    if (request.method === "GET" && path === "/") return new Response("AnderX vpn-bot is online!", { headers: SEC_H });

    if (request.method === "GET" && (path === "/app" || path === "/app/")) {
      return new Response(appHtml(), { headers: { "Content-Type": "text/html; charset=utf-8", ...SEC_H, "Cache-Control": "no-cache", "X-AnderX-Version": APP_VERSION, "Content-Security-Policy": "default-src 'self'; script-src 'self' 'unsafe-inline' https://telegram.org; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data:; connect-src 'self'; frame-ancestors https://web.telegram.org https://*.telegram.org; base-uri 'self'; form-action 'self'" } });
    }
    if (path === "/admin" || path.startsWith("/admin/")) {
      try { return await handleAdmin(request, env, url); }
      catch (e) {
        console.error("admin failed:", path, (e && e.stack) || e);
        return new Response(JSON.stringify({ ok: false, error: "خطای سرور: " + String((e && e.message) || e).slice(0, 200) }), { status: 500, headers: { ...JSON_H, ...SEC_H } });
      }
    }

    try {
      if (request.method === "GET" && path === "/api/menuoff") {
        await ensureSchema(env); await refreshMenuOff(env, true);
        return R({ ok: true, off: _miniOff });
      }
      if (request.method === "GET" && path === "/api/plans") return R((await publicCatalog(env)).plans);

      if (request.method === "GET" && path === "/api/catalog") return R(await publicCatalog(env));

      if (request.method === "GET" && path === "/api/referral") {
        const user = await userFromInitData(request.headers.get("Authorization"), env);
        if (!user) return R({ error: "unauthorized" }, 401);
        await ensureSchema(env);
        if (await limited(env, `api:ref:${user.id}`, 30, 60)) return R({ error: "rate_limited" }, 429);
        const { code, link } = await refLink(env, user);
        const [invited, bought, me, s] = await Promise.all([
          db(env, "SELECT COUNT(*) AS n FROM referrals WHERE referrer_id = ?", user.id).first(),
          db(env, "SELECT COUNT(*) AS n FROM ref_earnings WHERE referrer_id = ?", user.id).first(),
          db(env, "SELECT balance, earned FROM users WHERE user_id = ?", user.id).first(),
          getSettings(env),
        ]);
        return R({
          code, link,
          invited: invited.n,
          purchases: bought.n,
          balance: me?.balance || 0,
          earned: me?.earned || 0,
          reward: { enabled: s.ref_enabled === "1", mode: s.ref_mode, value: Number(s.ref_value), first_only: s.ref_first_only === "1", text: rewardText(s) },
        });
      }

      if (request.method === "POST" && path === "/api/topup") return topupFromMini(request, env);

      if (request.method === "GET" && path === "/api/services") {
        const user = await userFromInitData(request.headers.get("Authorization"), env);
        if (!user) return R({ error: "unauthorized" }, 401);
        await ensureSchema(env);
        if (await limited(env, `api:svc:${user.id}`, 30, 60)) return R({ error: "rate_limited" }, 429);
        const { results } = await env.DB.prepare(
          "SELECT order_id, plan_name, plan_details, price, status, created_at, delivered_at, subscription_link FROM orders WHERE user_id = ? AND hidden = 0 AND status IN ('awaiting_receipt','pending','approved','delivered') ORDER BY created_at DESC LIMIT 30"
        ).bind(user.id).all();
        return R(results.map((o) => ({
          id: o.order_id,
          name: o.plan_name,
          details: o.plan_details,
          price: o.price,
          status: o.status,
          status_text: STATUS_FA[o.status] || o.status,
          created_at: o.created_at,
          delivered_at: o.delivered_at,
          link: o.status === "delivered" ? o.subscription_link : null,
        })));
      }

      if (request.method === "POST" && path === "/api/service/delete") {
        const user = await userFromInitData(request.headers.get("Authorization"), env);
        if (!user) return R({ ok: false, error: "unauthorized" }, 401);
        await ensureSchema(env);
        if (await limited(env, `api:svcdel:${user.id}`, 20, 60)) return R({ ok: false, error: "تعداد درخواست‌ها زیاد است. کمی صبر کن." }, 429);
        const raw = await request.text();
        if (raw.length > 500) return R({ ok: false, error: "درخواست نامعتبر است." }, 413);
        let body;
        try { body = JSON.parse(raw); } catch { return R({ ok: false, error: "درخواست نامعتبر است." }, 400); }
        const id = body && body.id ? String(body.id) : "";
        if (!id) return R({ ok: false, error: "درخواست نامعتبر است." }, 400);
        const res = await db(env, "UPDATE orders SET hidden = 1 WHERE order_id = ? AND user_id = ? AND status = 'delivered'", id, user.id).run();
        if (!res.meta || !res.meta.changes) return R({ ok: false, error: "سرویس پیدا نشد." }, 404);
        return R({ ok: true });
      }

      if (request.method === "POST" && path === "/api/service/delete-all") {
        const user = await userFromInitData(request.headers.get("Authorization"), env);
        if (!user) return R({ ok: false, error: "unauthorized" }, 401);
        await ensureSchema(env);
        if (await limited(env, `api:svcdelall:${user.id}`, 10, 60)) return R({ ok: false, error: "تعداد درخواست‌ها زیاد است. کمی صبر کن." }, 429);
        const res = await db(env, "UPDATE orders SET hidden = 1 WHERE user_id = ? AND hidden = 0", user.id).run();
        return R({ ok: true, deleted: res.meta?.changes || 0 });
      }

      // موجودی کیف پول برای مینی‌اپ
      if (request.method === "GET" && path === "/api/wallet") {
        const user = await userFromInitData(request.headers.get("Authorization"), env);
        if (!user) return R({ error: "unauthorized" }, 401);
        await ensureSchema(env);
        if (await limited(env, `api:wal:${user.id}`, 30, 60)) return R({ error: "rate_limited" }, 429);
        const me = await db(env, "SELECT balance FROM users WHERE user_id = ?", user.id).first();
        const st = await getSettings(env);
        const vv = await db(env, "SELECT verified, verify_status, card_override FROM users WHERE user_id = ?", user.id).first();
        const cardVisible = !!(vv?.verified || vv?.card_override);
        return R({ balance: me?.balance || 0, verified: !!vv?.verified, verify_status: vv?.verify_status || null, card_visible: cardVisible, pay_info: cardVisible ? (st.pay_info || "") : "", min_topup: Number(st.min_topup), support: st.support || "", crypto: { trx: !!st.wallet_trx, usdt: !!st.wallet_usdt, ton: !!st.wallet_ton } });
      }

      // بررسی کد تخفیف برای مینی‌اپ
      if (request.method === "POST" && path === "/api/coupon/check") {
        const user = await userFromInitData(request.headers.get("Authorization"), env);
        if (!user) return R({ ok: false, error: "unauthorized" }, 401);
        await ensureSchema(env);
        if (await limited(env, `api:cpn:${user.id}`, 15, 60)) return R({ ok: false, error: "تعداد درخواست‌ها زیاد است. کمی صبر کن." }, 429);
        const raw = await request.text();
        let body;
        try { body = raw.length < 500 ? JSON.parse(raw) : null; } catch { body = null; }
        if (!body) return R({ ok: false, error: "درخواست نامعتبر است." }, 400);
        const plan = await db(env, "SELECT plan_id, price FROM plans WHERE plan_id = ? AND active = 1", toInt(body.plan_id)).first();
        if (!plan) return R({ ok: false, error: "بسته پیدا نشد." }, 404);
        const rep = await getRep(env, user.id);
        if (rep && rep.discount > 0) { const final = repUnitPrice(plan, rep); return R({ ok: true, code: "REP", discount: plan.price - final, final, rep: true }); }
        const c = await validateCoupon(env, user.id, body.code, plan.price, plan.plan_id);
        if (c.error) return R({ ok: false, error: c.error }, 400);
        return R({ ok: true, code: c.code, discount: c.discount, final: c.final });
      }

      // تست رایگان برای مینی‌اپ: GET = وضعیت، POST = دریافت (هر اکانت فقط یک‌بار)
      if (path === "/api/trial" && (request.method === "GET" || request.method === "POST")) {
        if (await miniKeyOff(env, "trial")) return R({ ok: false, error: "این بخش فعلاً غیرفعال است." }, 403);
        const user = await userFromInitData(request.headers.get("Authorization"), env);
        if (!user) return R({ ok: false, error: "unauthorized" }, 401);
        await ensureSchema(env);
        if (await limited(env, `api:trial:${user.id}`, 20, 60)) return R({ ok: false, error: "تعداد درخواست‌ها زیاد است. کمی صبر کن." }, 429);
        if (request.method === "GET") {
          const [s, prev, avail] = await Promise.all([
            getSettings(env),
            db(env, "SELECT COALESCE(st.link, t.link) AS link FROM trials t LEFT JOIN stock st ON st.id = t.stock_id WHERE t.user_id = ?", user.id).first(),
            db(env, "SELECT COUNT(*) AS n FROM stock WHERE plan_id = 0 AND status = 'free'").first(),
          ]);
          return R({ ok: true, enabled: s.trial_enabled === "1", available: String(s.trial_source || "").indexOf("panel:") === 0 ? true : avail.n > 0, claimed: !!prev, link: prev ? prev.link : null, info: s.trial_info });
        }
        const r = await trialClaim(env, user);
        if (r.error) return R({ ok: false, error: r.error }, r.empty ? 409 : 400);
        return R({ ok: true, link: r.link, already: !!r.already, info: r.info || "" });
      }

      if (path === "/api/rep" && (request.method === "GET" || request.method === "POST")) {
        if (await miniKeyOff(env, "rep")) return R({ ok: false, error: "این بخش فعلاً غیرفعال است." }, 403);
        return repApi(request, env, url, R);
      }
      if (path.startsWith("/api/admin/") || path === "/api/receipt") {
        const ar = await adminApi(request, env, url, path);
        if (ar) return ar;
      }
      if (request.method === "GET" && path === "/api/admin/me") {
        const user = await userFromInitData(request.headers.get("Authorization"), env);
        if (!user) return R({ ok: false, error: "unauthorized" }, 401);
        await ensureSchema(env);
        const allowed = isAdmin(env, user.id) && (await hasUsersPerm(env, user.id));
        return R({ ok: true, allowed, super: user.id === superAdminId(env) });
      }

      if ((request.method === "GET" || request.method === "POST") && path === "/api/admin/user") {
        const user = await userFromInitData(request.headers.get("Authorization"), env);
        if (!user) return R({ ok: false, error: "unauthorized" }, 401);
        await ensureSchema(env);
        if (!isAdmin(env, user.id) || !(await hasUsersPerm(env, user.id))) return R({ ok: false, error: "دسترسی نداری." }, 403);
        let target, r = null;
        if (request.method === "GET") {
          target = toInt(url.searchParams.get("id"));
        } else {
          let body; try { body = await request.json(); } catch { return R({ ok: false, error: "درخواست نامعتبر است." }, 400); }
          target = toInt(body?.id);
          r = await userAction(env, user.id, target, String(body?.action || ""), { link: body?.link, name: body?.name, oid: body?.order_id, value: body?.value });
        }
        if (!target) return R({ ok: false, error: "آیدی نامعتبر است." }, 400);
        const d = await userData(env, target);
        if (!d) return R({ ok: false, error: "کاربری با این آیدی پیدا نشد." }, 404);
        return R({ ok: !r || r.ok, text: r ? r.text : "", user: d.user, services: d.services, super: user.id === superAdminId(env) });
      }

      if (request.method === "POST" && path === "/api/order/quote") {
        const user = await userFromInitData(request.headers.get("Authorization"), env);
        if (!user) return R({ ok: false, error: "unauthorized" }, 401);
        await ensureSchema(env);
        if (await limited(env, `api:quote:${user.id}`, 12, 60)) return R({ ok: false, error: "تعداد درخواست‌ها زیاد است. کمی صبر کن." }, 429);
        let body; try { body = await request.json(); } catch { return R({ ok: false, error: "درخواست نامعتبر است." }, 400); }
        const r = await cryptoQuoteCore(env, user.id, String(body?.coin || ""), String(body?.order_id || ""));
        if (r.error) return R({ ok: false, error: r.error }, 400);
        return R({ ok: true, coin: r.coin, name: r.info.name, amount: r.amount, wallet: r.wallet, minutes: 15 });
      }

      if (request.method === "POST" && path === "/api/order/txid") {
        const user = await userFromInitData(request.headers.get("Authorization"), env);
        if (!user) return R({ ok: false, error: "unauthorized" }, 401);
        await ensureSchema(env);
        if (await limited(env, `api:txid:${user.id}`, 10, 60)) return R({ ok: false, error: "تعداد درخواست‌ها زیاد است. کمی صبر کن." }, 429);
        let body; try { body = await request.json(); } catch { return R({ ok: false, error: "درخواست نامعتبر است." }, 400); }
        const r = await cryptoTxidCore(env, user.id, String(body?.order_id || ""), body?.txid);
        if (r.error) return R({ ok: false, error: r.error }, 400);
        await notifyCryptoReceipt(env, r.order, r.txid);
        return R({ ok: true });
      }

      if (request.method === "POST" && path === "/api/order") {
        const user = await userFromInitData(request.headers.get("Authorization"), env);
        if (!user) return R({ ok: false, error: "unauthorized" }, 401);
        await ensureSchema(env);
        if (await limited(env, `api:order:${user.id}`, 8, 60)) return R({ ok: false, error: "تعداد درخواست‌ها زیاد است. کمی صبر کن." }, 429);
        const raw = await request.text();
        if (raw.length > 2000) return R({ ok: false, error: "درخواست نامعتبر است." }, 413);
        let body;
        try { body = JSON.parse(raw); } catch { return R({ ok: false, error: "درخواست نامعتبر است." }, 400); }
        const r = await createOrder(env, user, body && body.plan_id, body && body.coupon, !!body && body.pay === "wallet");
        if (r.error) return R({ ok: false, error: r.error }, 400);
        return R({ ok: true, code: r.orderId, name: r.name, price: r.price, paid: !!r.paid, delivered: !!r.delivered });
      }

      // ---------- تیکت پشتیبانی (مینی‌اپ) ----------
      if (request.method === "GET" && path === "/api/tickets") {
        const user = await userFromInitData(request.headers.get("Authorization"), env);
        if (!user) return R({ error: "unauthorized" }, 401);
        await ensureSchema(env);
        if (await limited(env, `api:tkl:${user.id}`, 30, 60)) return R({ error: "rate_limited" }, 429);
        const { results } = await db(env,
          "SELECT ticket_id, subject, status, created_at, updated_at FROM tickets WHERE user_id = ? ORDER BY updated_at DESC LIMIT 30", user.id).all();
        return R(results.map((t) => ({ id: t.ticket_id, subject: t.subject, status: t.status, status_text: TICKET_STATUS_FA[t.status] || t.status, created_at: t.created_at, updated_at: t.updated_at })));
      }

      if (request.method === "POST" && path === "/api/tickets") {
        const user = await userFromInitData(request.headers.get("Authorization"), env);
        if (!user) return R({ ok: false, error: "unauthorized" }, 401);
        await ensureSchema(env);
        if (await limited(env, `api:tknew:${user.id}`, 5, 300)) return R({ ok: false, error: "تعداد درخواست‌ها زیاد است. کمی صبر کن." }, 429);
        const raw = await request.text();
        if (raw.length > 4000) return R({ ok: false, error: "درخواست نامعتبر است." }, 413);
        let body; try { body = JSON.parse(raw); } catch { return R({ ok: false, error: "درخواست نامعتبر است." }, 400); }
        const text = String((body && body.text) || "").trim().slice(0, 1500);
        if (!text) return R({ ok: false, error: "متن تیکت را وارد کن." }, 400);
        const r = await createTicket(env, user, text);
        if (r.error) return R({ ok: false, error: r.error }, 400);
        return R({ ok: true, id: r.id });
      }

      if (request.method === "GET" && path === "/api/ticket") {
        const user = await userFromInitData(request.headers.get("Authorization"), env);
        if (!user) return R({ error: "unauthorized" }, 401);
        await ensureSchema(env);
        const t = await db(env, "SELECT * FROM tickets WHERE ticket_id = ? AND user_id = ?", String(url.searchParams.get("id") || ""), user.id).first();
        if (!t) return R({ error: "تیکت پیدا نشد." }, 404);
        const { results: msgs } = await db(env, "SELECT sender, text, created_at FROM ticket_messages WHERE ticket_id = ? ORDER BY id", t.ticket_id).all();
        return R({ id: t.ticket_id, subject: t.subject, status: t.status, status_text: TICKET_STATUS_FA[t.status] || t.status, created_at: t.created_at, messages: msgs });
      }

      if (request.method === "POST" && path === "/api/ticket/reply") {
        const user = await userFromInitData(request.headers.get("Authorization"), env);
        if (!user) return R({ ok: false, error: "unauthorized" }, 401);
        await ensureSchema(env);
        if (await limited(env, `api:tkr:${user.id}`, 15, 300)) return R({ ok: false, error: "تعداد درخواست‌ها زیاد است. کمی صبر کن." }, 429);
        const raw = await request.text();
        if (raw.length > 4000) return R({ ok: false, error: "درخواست نامعتبر است." }, 413);
        let body; try { body = JSON.parse(raw); } catch { return R({ ok: false, error: "درخواست نامعتبر است." }, 400); }
        const text = String((body && body.text) || "").trim().slice(0, 1500);
        if (!text) return R({ ok: false, error: "متن پیام را وارد کن." }, 400);
        const r = await ticketAddMessage(env, String((body && body.id) || ""), user.id, text, "user");
        if (r.error) return R({ ok: false, error: r.error }, 400);
        return R({ ok: true });
      }

      if (request.method === "POST" && path === "/api/ticket/close") {
        const user = await userFromInitData(request.headers.get("Authorization"), env);
        if (!user) return R({ ok: false, error: "unauthorized" }, 401);
        await ensureSchema(env);
        const raw = await request.text();
        let body; try { body = raw.length < 500 ? JSON.parse(raw) : null; } catch { body = null; }
        const id = body && body.id ? String(body.id) : "";
        const r = await db(env, "UPDATE tickets SET status = 'closed', updated_at = ? WHERE ticket_id = ? AND user_id = ? AND status <> 'closed'", now(), id, user.id).run();
        if (!r.meta?.changes) return R({ ok: false, error: "این تیکت قابل بستن نیست." }, 400);
        return R({ ok: true });
      }

      if (request.method === "GET" && path === "/setup") {
        if (!safeEqual(url.searchParams.get("key"), env.WEBHOOK_SECRET)) return new Response("Not Found", { status: 404 });
        const botIdentity = await verifyBotIdentity(env);
        const channelAccess = botIdentity.ok ? await checkBotChannelAccess(env) : { ok: false, error: botIdentity.error };
        const auditTopicAccess = botIdentity.ok ? await checkAuditTopicAccess(env) : { ok: false, error: botIdentity.error };
        const webhook = await tg(env, "setWebhook", {
          url: `${url.origin}/webhook`,
          secret_token: env.WEBHOOK_SECRET,
          allowed_updates: ["message", "callback_query"],
          max_connections: 20,
        });
        const menu = env.WEBAPP_URL
          ? await tg(env, "setChatMenuButton", {
              menu_button: { type: "web_app", text: "پنل مدیریتی", web_app: { url: env.WEBAPP_URL } },
            })
          : { ok: false, description: "WEBAPP_URL is not set" };
        const commands = await setCommands(env);
        const pick = (x) => ({ ok: !!x.ok, description: x.description || "" });
        return R({ bot_identity: botIdentity, channel_access: channelAccess, audit_topic_access: auditTopicAccess, webhook: pick(webhook), menu: pick(menu), commands, admin_panel: `${url.origin}/admin` });
      }

      if (request.method === "POST" && path === "/webhook") {
        const secret = request.headers.get("X-Telegram-Bot-Api-Secret-Token");
        if (!secret || !safeEqual(secret, env.WEBHOOK_SECRET)) return new Response("Unauthorized", { status: 401 });
        if (Number(request.headers.get("Content-Length") || 0) > 1_000_000) return new Response("Too Large", { status: 413 });
        let update;
        try { update = await request.json(); } catch { return new Response("Invalid JSON", { status: 400 }); }
        ctx.waitUntil(handleUpdate(update, env).catch((e) => console.error("update failed:", (e && e.stack) || e)));
        return new Response("OK");
      }
    } catch (e) {
      console.error("request failed:", path, (e && e.stack) || e);
      return R(path.startsWith("/api/admin/") ? { error: "server_error", detail: String((e && e.message) || e).slice(0, 200) } : { error: "server_error" }, 500);
    }

    return new Response("Not Found", { status: 404 });
  },

  async scheduled(event, env, ctx) {
    if (event.cron === "* * * * *") {
      ctx.waitUntil((async () => { await bcTick(env); await svcTick(env); })().catch((e) => console.error("minute cron failed:", (e && e.stack) || e)));
      return;
    }
    ctx.waitUntil((async () => {
      await ensureSchema(env);
      const s = await getSettings(env);
      await expireOldOrders(env, Number(s.order_expiry_h));
      await db(env, "UPDATE coupons SET active = 0 WHERE active = 1 AND expires_at IS NOT NULL AND expires_at <= ?", now()).run();
      const nowSec = Math.floor(Date.now() / 1000);
      await env.DB.prepare("DELETE FROM rl WHERE reset < ?").bind(nowSec - 3600).run();
      await env.DB.prepare("DELETE FROM processed_updates WHERE created_at < ?").bind(nowSec - 86400).run();
      await expireUnusedAppCodes(env, nowSec);
      await dispatchAppCodeAuditOutbox(env, nowSec);
      await env.DB.prepare("DELETE FROM app_code_audit_outbox WHERE status = 'sent' AND sent_at < ?").bind(nowSec - 7 * 86400).run();
      await bcTick(env);
    })().catch((e) => console.error("cron failed:", e)));
  },
};

export {
  verifyBotIdentity,
  checkBotChannelAccess,
  checkAuditTopicAccess,
  checkChannelMembership,
  issueAppVerificationCode,
  verifyAppVerificationCode,
  dispatchAppCodeAuditOutbox,
  expireUnusedAppCodes,
  ensureSchema,
};

// ---------- نقش‌های ادمین و اطلاعات کارت ثبت‌شده ----------

const isVerifier = (env, id) => verifyApprover(env) === id;

async function adminRoles(env, uid) {
  const sup = uid === superAdminId(env);
  const staff = sup || isAdmin(env, uid) || isVerifier(env, uid);
  return {
    super: sup,
    tickets: staff,
    receipts: staff,
    verify: sup || isVerifier(env, uid),
    users: await hasUsersPerm(env, uid),
    reps: sup,
  };
}

async function cardInfo(env, uid) {
  const u = await db(env, "SELECT pay_card, card_owner, full_name, username FROM users WHERE user_id = ?", uid).first();
  return { pay_card: u?.pay_card || "", card_owner: u?.card_owner || "", name: u?.full_name || "", username: u?.username || "" };
}

async function payCardText(env, uid) {
  const c = await cardInfo(env, uid);
  if (!c.pay_card) return "\n\n💳 کارت ثبت‌شده: هنوز ثبت نشده";
  return `\n\n💳 کارت ثبت‌شده قبلی: ${c.pay_card}\n👤 صاحب کارت: ${c.card_owner || "—"}`;
}

// ---------- کنترل یوزرها (/superadmin: لیست ۵تایی + جست‌وجو) ----------

async function usersPage(env, page, q) {
  const term = String(q || "").replace(/[%_]/g, "").trim();
  const where = term ? "WHERE (CAST(user_id AS TEXT) LIKE ? OR full_name LIKE ? OR username LIKE ?)" : "";
  const binds = term ? [`%${term}%`, `%${term}%`, `%${term}%`] : [];
  const cnt = await env.DB.prepare(`SELECT COUNT(*) AS n FROM users ${where}`).bind(...binds).first();
  const total = Number(cnt?.n || 0);
  const p = Math.max(0, Number(page) || 0);
  const { results } = await env.DB.prepare(
    `SELECT user_id, full_name, username, banned, deleted FROM users ${where} ORDER BY created_at DESC LIMIT 5 OFFSET ?`
  ).bind(...binds, p * 5).all();
  return {
    total, page: p, pages: Math.max(1, Math.ceil(total / 5)),
    items: results.map((u) => ({ id: u.user_id, name: u.full_name || "", username: u.username || "", banned: !!u.banned, deleted: !!u.deleted })),
  };
}

const userLabel = (u) => `${u.name || "بدون نام"}${u.username ? " @" + u.username : ""} · ${u.id}${u.banned ? " ⛔" : ""}${u.deleted ? " 🗑" : ""}`.slice(0, 60);

async function superListView(env, page, q) {
  const d = await usersPage(env, page, q);
  const rows = d.items.map((u) => [{ text: userLabel(u), callback_data: `ua:view:${u.id}` }]);
  const nav = [];
  if (d.page > 0) nav.push({ text: "◀️ قبلی", callback_data: `sa:p:${d.page - 1}` });
  nav.push({ text: `${fa(d.page + 1)} / ${fa(d.pages)}`, callback_data: `sa:p:${d.page}` });
  if (d.page + 1 < d.pages) nav.push({ text: "بعدی ▶️", callback_data: `sa:p:${d.page + 1}` });
  rows.push(nav);
  rows.push([{ text: "🔍 جست‌وجو", callback_data: "sa:s" }, ...(q ? [{ text: "❌ پاک کردن جست‌وجو", callback_data: "sa:c" }] : [])]);
  let text = `👑 کنترل یوزرها\n${q ? "نتیجه‌ی جست‌وجو برای «" + q + "»" : "همه‌ی کاربران"}: ${fa(d.total)} کاربر`;
  if (!d.total) text += "\nکاربری پیدا نشد.";
  return { text, kb: { inline_keyboard: rows } };
}

async function superAdminMenu(env, id) {
  if (id !== superAdminId(env)) return send(env, id, "این بخش فقط برای ادمین اصلی است.");
  await clearState(env, id);
  const v = await superListView(env, 0, "");
  return send(env, id, v.text, { reply_markup: v.kb });
}

async function superCallback(cb, env, data) {
  const actor = cb.from.id;
  if (actor !== superAdminId(env)) return answer(env, cb, "دسترسی نداری.", true);
  const [, act, arg] = data.split(":");
  if (act === "s") {
    await setState(env, actor, "sasearch", "");
    await answer(env, cb);
    return send(env, actor, "🔍 نام، نام کاربری یا آیدی عددی را بفرست.\nبرای انصراف /cancel");
  }
  if (act === "c") await clearState(env, actor);
  const st = await getState(env, actor);
  const q = st && st.kind === "saq" ? st.payload : "";
  const page = act === "p" ? Number(arg) || 0 : 0;
  const v = await superListView(env, page, q);
  await answer(env, cb);
  return tg(env, "editMessageText", { chat_id: cb.message.chat.id, message_id: cb.message.message_id, text: v.text, reply_markup: v.kb });
}

// ---------- مدیریت کاربران: عملیات و پنل هر کاربر (ربات و مینی‌اپ) ----------

async function hasUsersPerm(env, id) {
  if (id === superAdminId(env)) return true;
  return !!(await db(env, "SELECT 1 AS x FROM admin_perms WHERE user_id = ? AND perm = 'users'", id).first());
}

async function userData(env, target) {
  const u = await db(env, "SELECT * FROM users WHERE user_id = ?", target).first();
  if (!u) return null;
  const { results } = await env.DB.prepare(
    "SELECT order_id, plan_name, status FROM orders WHERE user_id = ? AND hidden = 0 AND status IN ('approved','delivered','pending') ORDER BY created_at DESC LIMIT 20"
  ).bind(target).all();
  return {
    user: {
      id: target,
      name: u.full_name || "",
      username: u.username || "",
      verified: !!u.verified,
      verify_status: u.verify_status || null,
      card_override: !!u.card_override,
      banned: !!u.banned,
      deleted: !!u.deleted,
      balance: u.balance || 0,
      is_admin: isAdmin(env, target),
      can_users: !!(await db(env, "SELECT 1 AS x FROM admin_perms WHERE user_id = ? AND perm = 'users'", target).first()),
    },
    services: results.map((o) => ({ order_id: o.order_id, plan_name: o.plan_name || "", status_text: STATUS_FA[o.status] || o.status })),
  };
}

// عملیات مشترک برای ربات و مینی‌اپ. actor = ادمینی که انجام می‌دهد
async function userAction(env, actor, target, act, arg = {}) {
  const d = await userData(env, target);
  if (!d) return { ok: false, text: "کاربری با این آیدی پیدا نشد." };
  if (act === "perm") {
    if (actor !== superAdminId(env)) return { ok: false, text: "این کار فقط برای ادمین اصلی است." };
    if (!isAdmin(env, target)) return { ok: false, text: "فقط برای ادمین‌ها می‌شود دسترسی داد." };
    if (arg.value === "on") await db(env, "INSERT OR IGNORE INTO admin_perms (user_id, perm) VALUES (?, 'users')", target).run();
    else await db(env, "DELETE FROM admin_perms WHERE user_id = ? AND perm = 'users'", target).run();
    return { ok: true, text: arg.value === "on" ? "✅ دسترسی کنترل کاربران داده شد." : "✅ دسترسی کنترل کاربران گرفته شد." };
  }
  if ((act === "ban" || act === "deluser") && isAdmin(env, target)) return { ok: false, text: "ادمین را نمی‌توان مسدود یا حذف کرد." };
  const notify = (t) => send(env, target, t).catch(() => {});
  switch (act) {
    case "ban":
      await db(env, "UPDATE users SET banned = 1 WHERE user_id = ?", target).run();
      await notify("⛔ دسترسی تو به ربات مسدود شد.");
      return { ok: true, text: "⛔ کاربر مسدود شد." };
    case "unban":
      await db(env, "UPDATE users SET banned = 0 WHERE user_id = ?", target).run();
      return { ok: true, text: "✅ کاربر آزاد شد." };
    case "cshow":
      await db(env, "UPDATE users SET card_override = 1 WHERE user_id = ?", target).run();
      return { ok: true, text: "💳 نمایش شماره کارت برای این کاربر فعال شد." };
    case "chide":
      await db(env, "UPDATE users SET card_override = 0 WHERE user_id = ?", target).run();
      return { ok: true, text: "🙈 نمایش شماره کارت برای این کاربر بسته شد." };
    case "vok":
      await db(env, "UPDATE users SET verified = 1, verify_status = 'approved' WHERE user_id = ?", target).run();
      await notify("✅ احراز هویت تو تأیید شد. حالا شماره کارت نمایش داده می‌شود.");
      return { ok: true, text: "✅ احراز هویت تأیید شد." };
    case "vno":
      await db(env, "UPDATE users SET verified = 0, verify_status = 'rejected' WHERE user_id = ?", target).run();
      await notify("❌ احراز هویت تو تأیید نشد.");
      return { ok: true, text: "❌ احراز هویت رد شد." };
    case "vreset":
      await db(env, "UPDATE users SET verified = 0, verify_status = NULL WHERE user_id = ?", target).run();
      await notify("🔄 امکان ثبت دوباره‌ی احراز هویت برای تو فعال شد.");
      return { ok: true, text: "🔄 وضعیت احراز بازنشانی شد." };
    case "addsvc": {
      const link = String(arg.link || "");
      const name = String(arg.name || "").slice(0, 60) || "سرویس دستی";
      if (!/^(vless|vmess|trojan|ss|https?):\/\//.test(link)) return { ok: false, text: "لینک معتبر نیست." };
      const oid = randomCode();
      const ts = now();
      await db(env, "INSERT INTO orders (order_id, user_id, username, full_name, plan_name, plan_details, price, status, created_at, delivered_at, subscription_link, hidden, price_amount) VALUES (?, ?, ?, ?, ?, ?, '0', 'delivered', ?, ?, ?, 0, 0)",
        oid, target, d.user.username || null, d.user.name || null, name, "اضافه‌شده توسط ادمین", ts, ts, link).run();
      await notify(`🎁 یک سرویس جدید (${name}) در بخش «سرویس‌های من» برایت اضافه شد.`);
      return { ok: true, text: `✅ سرویس اضافه شد. کد: ${oid}` };
    }
    case "dsvc": {
      const r = await db(env, "UPDATE orders SET hidden = 1 WHERE order_id = ? AND user_id = ?", String(arg.oid || ""), target).run();
      return r.meta?.changes ? { ok: true, text: "🗑 سرویس از پنل کاربر حذف شد." } : { ok: false, text: "سرویس پیدا نشد." };
    }
    case "deluser":
      await db(env, "UPDATE users SET banned = 1, deleted = 1 WHERE user_id = ?", target).run();
      await db(env, "UPDATE orders SET hidden = 1 WHERE user_id = ?", target).run();
      return { ok: true, text: "🗑 کاربر حذف شد (مسدود و سرویس‌هایش مخفی شد؛ سوابق مالی باقی می‌ماند)." };
  }
  return { ok: false, text: "عملیات نامعتبر است." };
}

function userKb(env, actor, d) {
  const t = d.user.id;
  const rows = [
    [{ text: d.user.banned ? "✅ آزاد کردن" : "⛔ مسدود کردن", callback_data: `ua:${d.user.banned ? "unban" : "ban"}:${t}` }],
    [{ text: d.user.card_override ? "🙈 پنهان کردن کارت" : "💳 نمایش کارت", callback_data: `ua:${d.user.card_override ? "chide" : "cshow"}:${t}` }],
    [{ text: "✅ تأیید احراز", callback_data: `ua:vok:${t}` }, { text: "❌ رد احراز", callback_data: `ua:vno:${t}` }],
    [{ text: "🔄 باز کردن احراز دوباره", callback_data: `ua:vreset:${t}` }],
    [{ text: "➕ افزودن سرویس", callback_data: `ua:add:${t}` }, { text: "🗑 حذف سرویس", callback_data: `ua:svcs:${t}` }],
  ];
  if (actor === superAdminId(env) && d.user.is_admin) {
    rows.push([{ text: d.user.can_users ? "👮 گرفتن دسترسی کنترل کاربران" : "👮 دادن دسترسی کنترل کاربران", callback_data: `ua:perm:${t}:${d.user.can_users ? "off" : "on"}` }]);
  }
  rows.push([{ text: "🗑 حذف کاربر", callback_data: `ua:del:${t}` }, { text: "🔄 بروزرسانی", callback_data: `ua:view:${t}` }]);
  if (actor === superAdminId(env)) rows.push([{ text: "⬅️ لیست کاربران", callback_data: "sa:p:0" }]);
  return { inline_keyboard: rows };
}

function userText(d) {
  const u = d.user;
  const st = u.verified ? "تأیید شده" : u.verify_status === "rejected" ? "رد شده" : u.verify_status === "pending" ? "در انتظار بررسی" : "ثبت نشده";
  return [
    `👤 کاربر ${u.id}`,
    `نام: ${u.name || "—"}${u.username ? " (@" + u.username + ")" : ""}`,
    `احراز هویت: ${st}`,
    `نمایش کارت بدون احراز: ${u.card_override ? "فعال" : "غیرفعال"}`,
    `وضعیت: ${u.banned ? "مسدود" : "فعال"}${u.deleted ? " (حذف‌شده)" : ""}`,
    `موجودی کیف پول: ${toman(u.balance)}`,
    `سرویس‌های فعال: ${fa(d.services.length)}`,
  ].join("\n");
}

async function userPanelCb(cb, env, data) {
  const actor = cb.from.id;
  if (!(await hasUsersPerm(env, actor))) return answer(env, cb, "دسترسی نداری.", true);
  const parts = data.split(":");
  const act = parts[1];
  const target = toInt(parts[2]);
  if (!target) return answer(env, cb, "درخواست نامعتبر است.", true);
  const chat = cb.message.chat.id, mid = cb.message.message_id;
  const edit = (text, reply_markup) => tg(env, "editMessageText", { chat_id: chat, message_id: mid, text, reply_markup });
  const showUser = async (toast) => {
    await answer(env, cb, toast || "");
    const d = await userData(env, target);
    if (!d) return edit("کاربر پیدا نشد.", { inline_keyboard: [] });
    return edit(userText(d), userKb(env, actor, d));
  };
  if (act === "view") return showUser();
  if (act === "svcs") {
    await answer(env, cb);
    const d = await userData(env, target);
    const rows = d.services.map((s) => [{ text: `🗑 ${s.plan_name} (${s.status_text})`, callback_data: `ua:dsvc:${target}:${s.order_id}` }]);
    rows.push([{ text: "⬅️ بازگشت", callback_data: `ua:view:${target}` }]);
    return edit(d.services.length ? "سرویسی که می‌خواهی حذف شود را انتخاب کن:" : "این کاربر سرویسی ندارد.", { inline_keyboard: rows });
  }
  if (act === "dsvc") {
    const r = await userAction(env, actor, target, "dsvc", { oid: parts[3] });
    return showUser(r.text);
  }
  if (act === "add") {
    await setState(env, actor, "uadd", String(target));
    await answer(env, cb);
    return send(env, actor, "لینک سرویس و نام بسته را در یک پیام بفرست.\nمثال:\nvless://...  نام بسته\nبرای انصراف /cancel");
  }
  if (act === "del") {
    await answer(env, cb);
    return send(env, actor, "کاربر حذف شود؟ (مسدود و سرویس‌هایش مخفی می‌شود)", { reply_markup: { inline_keyboard: [
      [{ text: "🗑 بله، حذف شود", callback_data: `ua:delY:${target}` }],
      [{ text: "⬅️ انصراف", callback_data: `ua:view:${target}` }],
    ] } });
  }
  if (act === "delY") {
    const r = await userAction(env, actor, target, "deluser");
    return showUser(r.text);
  }
  if (act === "perm") {
    const r = await userAction(env, actor, target, "perm", { value: parts[3] });
    return showUser(r.text);
  }
  const r = await userAction(env, actor, target, act);
  return showUser(r.text);
}

async function userAddSvcText(env, id, payload, text) {
  const target = toInt(payload);
  await clearState(env, id);
  if (!(await hasUsersPerm(env, id))) return send(env, id, "دسترسی نداری.");
  const parts = String(text).trim().split(/\s+/);
  const r = await userAction(env, id, target, "addsvc", { link: parts[0], name: parts.slice(1).join(" ") });
  await send(env, id, r.text);
  const d = await userData(env, target);
  return d && send(env, id, userText(d), { reply_markup: userKb(env, id, d) });
}

// ---------- پنل ادمین وب (/admin) ----------

const ADMIN_SESSION_SEC = 12 * 3600;
const enc = new TextEncoder();
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

const adminKey = (env) =>
  crypto.subtle.importKey("raw", enc.encode(`${env.ADMIN_PASSWORD}|${env.WEBHOOK_SECRET}|admin-session`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);

async function makeAdminToken(env) {
  const body = `${Math.floor(Date.now() / 1000) + ADMIN_SESSION_SEC}.${b64u(crypto.getRandomValues(new Uint8Array(12)))}`;
  const sig = b64u(await crypto.subtle.sign("HMAC", await adminKey(env), enc.encode(body)));
  return `${body}.${sig}`;
}

async function checkAdminToken(env, header) {
  const m = /^Bearer (\S{20,300})$/.exec(header || "");
  if (!m || !env.ADMIN_PASSWORD) return false;
  const parts = m[1].split(".");
  if (parts.length !== 3) return false;
  const exp = Number(parts[0]);
  if (!Number.isFinite(exp) || exp < Date.now() / 1000) return false;
  const want = b64u(await crypto.subtle.sign("HMAC", await adminKey(env), enc.encode(`${parts[0]}.${parts[1]}`)));
  return safeEqual(want, parts[2]);
}

const likeEsc = (s) => "%" + String(s).replace(/[\\%_]/g, (c) => "\\" + c) + "%";
const ORDER_STATUSES = ["awaiting_receipt", "pending", "approved", "delivered", "rejected", "cancelled", "expired"];
const cleanText = (s, max) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const MAX_CATEGORIES = 12;

async function handleAdmin(request, env, url) {
  const path = url.pathname;
  const AR = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { ...JSON_H, ...SEC_H } });

  try {
    if (request.method === "GET" && (path === "/admin" || path === "/admin/")) {
      const nonce = b64u(crypto.getRandomValues(new Uint8Array(16)));
      return new Response(ADMIN_HTML.replaceAll("__NONCE__", nonce), {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          ...SEC_H,
          "X-AnderX-Version": APP_VERSION,
          "X-Frame-Options": "DENY",
          "Content-Security-Policy":
            `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; img-src 'self' blob: data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
        },
      });
    }

    if (!path.startsWith("/admin/api/")) return new Response("Not Found", { status: 404 });
    const route = path.slice("/admin/api/".length);
    await ensureSchema(env);
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";

    if (request.method === "POST" && route === "login") {
      // فقط تلاش‌های ناموفق شمرده می‌شوند؛ ورود موفق شمارنده را پاک می‌کند
      const lk = `adm:login:${ip}`;
      const rl = await db(env, "SELECT n, reset FROM rl WHERE k = ?", lk).first();
      if (rl && rl.reset > Math.floor(Date.now() / 1000) && rl.n >= 8) return AR({ ok: false, error: "تعداد تلاش‌های ناموفق زیاد است. ۱۰ دقیقه بعد دوباره امتحان کن." }, 429);
      if (!env.ADMIN_PASSWORD || String(env.ADMIN_PASSWORD).length < 8) return AR({ ok: false, error: "رمز پنل روی ورکر تنظیم نشده است (Secret با نام ADMIN_PASSWORD، حداقل ۸ کاراکتر)." }, 503);
      const raw = await request.text();
      let body;
      try { body = raw.length < 500 ? JSON.parse(raw) : null; } catch { body = null; }
      if (!body || !safeEqual(body.password, env.ADMIN_PASSWORD)) {
        await limited(env, lk, 8, 600);
        return AR({ ok: false, error: "رمز اشتباه است." }, 401);
      }
      await db(env, "DELETE FROM rl WHERE k = ?", lk).run();
      return AR({ ok: true, token: await makeAdminToken(env) });
    }

    if (!(await checkAdminToken(env, request.headers.get("Authorization")))) return AR({ ok: false, error: "unauthorized" }, 401);
    if (await limited(env, `adm:api:${ip}`, 240, 60)) return AR({ ok: false, error: "درخواست‌ها زیاد است. کمی صبر کن." }, 429);

    let body = {};
    if (request.method === "POST") {
      const raw = await request.text();
      if (raw.length > (route === "stock" ? 400000 : 8000)) return AR({ ok: false, error: "درخواست نامعتبر است." }, 413);
      try { body = JSON.parse(raw || "{}"); } catch { return AR({ ok: false, error: "درخواست نامعتبر است." }, 400); }
      if (!body || typeof body !== "object") return AR({ ok: false, error: "درخواست نامعتبر است." }, 400);
    }
    const q = url.searchParams;

    if (request.method === "GET" && route === "badges") {
      const [o, tu, tk] = await Promise.all([
        env.DB.prepare("SELECT COUNT(*) AS n FROM orders WHERE status IN ('pending','approved')").first(),
        env.DB.prepare("SELECT COUNT(*) AS n FROM topups WHERE status = 'pending'").first(),
        env.DB.prepare("SELECT COUNT(*) AS n FROM tickets WHERE status <> 'closed'").first(),
      ]);
      return AR({ ok: true, orders: o.n, topups: tu.n, tickets: tk.n });
    }

    if (request.method === "GET" && route === "stats") {
      const day = (n) => new Date(Date.now() - n * 86400e3).toISOString().slice(0, 10);
      const [users, orders, pending, approved, delivered, earned, rev, rev30, days] = await Promise.all([
        env.DB.prepare("SELECT COUNT(*) AS n FROM users").first(),
        env.DB.prepare("SELECT COUNT(*) AS n FROM orders").first(),
        env.DB.prepare("SELECT COUNT(*) AS n FROM orders WHERE status = 'pending'").first(),
        env.DB.prepare("SELECT COUNT(*) AS n FROM orders WHERE status = 'approved'").first(),
        env.DB.prepare("SELECT COUNT(*) AS n FROM orders WHERE status = 'delivered'").first(),
        env.DB.prepare("SELECT COALESCE(SUM(amount), 0) AS n FROM ref_earnings").first(),
        env.DB.prepare("SELECT COALESCE(SUM(price_amount), 0) AS n FROM orders WHERE status = 'delivered'").first(),
        db(env, "SELECT COALESCE(SUM(price_amount), 0) AS n FROM orders WHERE status = 'delivered' AND delivered_at >= ?", day(30)).first(),
        db(env, "SELECT substr(delivered_at, 1, 10) AS d, COUNT(*) AS n, COALESCE(SUM(price_amount), 0) AS s FROM orders WHERE status = 'delivered' AND delivered_at >= ? GROUP BY d", day(13)).all(),
      ]);
      const by = Object.fromEntries(days.results.map((r) => [r.d, r]));
      const chart = [];
      for (let i = 13; i >= 0; i--) {
        const d = day(i);
        chart.push({ label: new Date(d + "T12:00:00Z").toLocaleDateString("fa-IR", { day: "numeric", timeZone: "Asia/Tehran" }), n: by[d]?.n || 0, sum: by[d]?.s || 0 });
      }
      return AR({
        ok: true, chart,
        stats: {
          users: users.n, orders: orders.n, pending: pending.n, approved: approved.n, delivered: delivered.n,
          earned: earned.n, revenue_total: rev.n, revenue_30d: rev30.n,
        },
      });
    }

    if (request.method === "GET" && route === "orders") {
      const st = q.get("status") || "all";
      const term = (q.get("q") || "").trim().slice(0, 60);
      const where = [], args = [];
      if (st === "closed") where.push("status IN ('rejected','cancelled','expired')");
      else if (ORDER_STATUSES.includes(st)) { where.push("status = ?"); args.push(st); }
      if (term) {
        const n = toInt(term);
        where.push("(order_id = ? OR user_id = ? OR username LIKE ? ESCAPE '\\' OR full_name LIKE ? ESCAPE '\\')");
        args.push(toEn(term), n === null ? -1 : n, likeEsc(term.replace(/^@/, "")), likeEsc(term));
      }
      const { results } = await db(env,
        `SELECT order_id, user_id, username, full_name, plan_name, plan_details, price, status, created_at, delivered_at, subscription_link, receipt_fid, wallet_paid, coupon
         FROM orders ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY created_at DESC LIMIT 100`, ...args).all();
      return AR({
        ok: true,
        items: results.map((o) => ({
          id: o.order_id, user_id: o.user_id, username: o.username, full_name: o.full_name,
          plan_name: o.plan_name, plan_details: o.plan_details, price: o.price,
          status: o.status, status_text: STATUS_FA[o.status] || o.status,
          created_at: o.created_at, delivered_at: o.delivered_at,
          link: o.status === "delivered" ? o.subscription_link : null,
          has_receipt: !!o.receipt_fid,
          wallet_paid: !!o.wallet_paid, coupon: o.coupon || null,
        })),
      });
    }

    if (request.method === "GET" && route === "receipt") {
      const rid = q.get("id") || "";
      const o = /^t\d+$/.test(rid)
        ? await db(env, "SELECT receipt_fid FROM topups WHERE id = ?", Number(rid.slice(1))).first()
        : await getOrder(env, rid);
      if (!o || !o.receipt_fid) return AR({ ok: false, error: "رسید پیدا نشد." }, 404);
      const f = await tg(env, "getFile", { file_id: o.receipt_fid });
      if (!f.ok || !f.result?.file_path) return AR({ ok: false, error: "رسید در دسترس نیست." }, 404);
      const r = await fetch(`https://api.telegram.org/file/bot${env.BOT_TOKEN}/${f.result.file_path}`);
      if (!r.ok) return AR({ ok: false, error: "رسید در دسترس نیست." }, 502);
      return new Response(r.body, {
        headers: { "Content-Type": r.headers.get("Content-Type") || "image/jpeg", ...SEC_H, "Content-Security-Policy": "default-src 'none'; sandbox" },
      });
    }

    if (request.method === "POST" && route === "order") {
      const o = await getOrder(env, body.id);
      if (!o) return AR({ ok: false, error: "سفارش پیدا نشد." }, 404);
      const r = await webOrderAction(env, o, String(body.action || ""), String(body.link || ""));
      return AR(r, r.ok ? 200 : 400);
    }

    if (request.method === "GET" && route === "plans") {
      const [pl, cats] = await Promise.all([
        env.DB.prepare("SELECT plan_id AS id, category, gb, price, days, unlimited, fair_gb, active, is_best, is_popular, delivery, panel_id, panel_groups FROM plans ORDER BY unlimited, gb, days").all(),
        getCategories(env),
      ]);
      return AR({ ok: true, items: pl.results, categories: cats });
    }

    if (request.method === "POST" && route === "category") {
      const a = String(body.action || "");
      const cats = await getCategories(env);

      if (a === "add") {
        if (cats.length >= MAX_CATEGORIES) return AR({ ok: false, error: `حداکثر ${MAX_CATEGORIES} دسته مجاز است.` }, 400);
        const name = cleanText(body.name, 30);
        if (!name) return AR({ ok: false, error: "نام دسته را وارد کن." }, 400);
        let key = String(body.key || "").trim().toLowerCase();
        if (key) {
          if (!/^[a-z0-9_-]{2,20}$/.test(key)) return AR({ ok: false, error: "کلید فقط حروف انگلیسی کوچک، عدد، - و _ باشد (۲ تا ۲۰ کاراکتر)." }, 400);
        } else {
          key = "c" + randomCode().slice(0, 6);
        }
        if (cats.some((c) => c.key === key)) return AR({ ok: false, error: "این کلید قبلاً استفاده شده است." }, 400);
        const sort = cats.reduce((m, c) => Math.max(m, c.sort), 0) + 10;
        await db(env, "INSERT INTO categories (key, name, descr, note, sort, active) VALUES (?, ?, ?, ?, ?, 1)",
          key, name, cleanText(body.descr, 40), cleanText(body.note, 120), sort).run();
        return AR({ ok: true });
      }

      const cid = toInt(body.id);
      const cat = cid && cats.find((c) => c.id === cid);
      if (!cat) return AR({ ok: false, error: "دسته پیدا نشد." }, 404);

      if (a === "edit") {
        const name = cleanText(body.name, 30);
        if (!name) return AR({ ok: false, error: "نام دسته را وارد کن." }, 400);
        await db(env, "UPDATE categories SET name = ?, descr = ?, note = ? WHERE id = ?",
          name, cleanText(body.descr, 40), cleanText(body.note, 120), cid).run();
        return AR({ ok: true });
      }
      if (a === "toggle") {
        await db(env, "UPDATE categories SET active = 1 - active WHERE id = ?", cid).run();
        return AR({ ok: true });
      }
      if (a === "delete") {
        const used = await db(env, "SELECT COUNT(*) AS n FROM plans WHERE category = ?", cat.key).first();
        if (used.n) return AR({ ok: false, error: "این دسته بسته دارد. اول بسته‌هایش را حذف کن یا دسته را مخفی کن." }, 400);
        await db(env, "DELETE FROM categories WHERE id = ?", cid).run();
        return AR({ ok: true });
      }
      if (a === "move") {
        const i = cats.findIndex((c) => c.id === cid);
        const j = body.dir === "up" ? i - 1 : body.dir === "down" ? i + 1 : -1;
        if (j < 0 || j >= cats.length) return AR({ ok: true });
        [cats[i], cats[j]] = [cats[j], cats[i]];
        await env.DB.batch(cats.map((c, idx) => db(env, "UPDATE categories SET sort = ? WHERE id = ?", (idx + 1) * 10, c.id)));
        return AR({ ok: true });
      }
      return AR({ ok: false, error: "درخواست نامعتبر است." }, 400);
    }

    if (request.method === "POST" && route === "plan") {
      const a = String(body.action || "");
      if (a === "add") {
        const cat = await getCategory(env, String(body.category || ""));
        if (!cat) return AR({ ok: false, error: "دسته‌ی انتخاب‌شده معتبر نیست." }, 400);
        const v = parsePlanInput(body);
        if (v.error) return AR({ ok: false, error: v.error }, 400);
        await db(env, "INSERT INTO plans (category, gb, price, days, unlimited, fair_gb, delivery, panel_id, panel_groups) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", cat.key, v.gb, v.price, v.days, v.unlimited, v.fair_gb, v.delivery, v.panel_id, v.panel_groups).run();
        return AR({ ok: true });
      }
      const pid = toInt(body.id);
      if (!pid) return AR({ ok: false, error: "شماره‌ی بسته نامعتبر است." }, 400);
      const plan = await db(env, "SELECT * FROM plans WHERE plan_id = ?", pid).first();
      if (!plan) return AR({ ok: false, error: "بسته پیدا نشد." }, 404);
      if (a === "edit") {
        const v = parsePlanInput(body);
        if (v.error) return AR({ ok: false, error: v.error }, 400);
        await db(env, "UPDATE plans SET gb = ?, price = ?, days = ?, unlimited = ?, fair_gb = ?, delivery = ?, panel_id = ?, panel_groups = ? WHERE plan_id = ?", v.gb, v.price, v.days, v.unlimited, v.fair_gb, v.delivery, v.panel_id, v.panel_groups, pid).run();
        return AR({ ok: true });
      }
      if (a === "toggle") { await db(env, "UPDATE plans SET active = 1 - active WHERE plan_id = ?", pid).run(); return AR({ ok: true }); }
      if (a === "delete") { await db(env, "DELETE FROM plans WHERE plan_id = ?", pid).run(); return AR({ ok: true }); }
      if (a === "badge") {
        const r = await setPlanBadge(env, plan, String(body.field || ""), body.value ? 1 : 0);
        return r.ok ? AR({ ok: true }) : AR(r, 400);
      }
      return AR({ ok: false, error: "درخواست نامعتبر است." }, 400);
    }

    if (request.method === "GET" && route === "users") {
      const term = (q.get("q") || "").trim().slice(0, 60);
      const refFilter = q.get("ref") === "yes" ? "yes" : q.get("ref") === "no" ? "no" : "all";
      const n = term ? toInt(term) : null;
      const where = term
        ? "WHERE u.user_id = ? OR u.full_name LIKE ? ESCAPE '\\' OR u.username LIKE ? ESCAPE '\\' OR u.user_id IN (SELECT user_id FROM orders WHERE username LIKE ? ESCAPE '\\' OR full_name LIKE ? ESCAPE '\\')"
        : "";
      const args = term
        ? [n === null ? -1 : n, likeEsc(term), likeEsc(term.replace(/^@/, "")), likeEsc(term.replace(/^@/, "")), likeEsc(term)]
        : [];
      const refWhere = refFilter === "yes" ? "WHERE t.invited > 0" : refFilter === "no" ? "WHERE t.invited = 0" : "";
      const base = `SELECT u.user_id, u.created_at, u.balance, u.earned,
           (SELECT COUNT(*) FROM referrals r WHERE r.referrer_id = u.user_id) AS invited,
           (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.user_id AND o.status = 'delivered') AS bought,
           COALESCE(u.full_name, (SELECT full_name FROM orders o WHERE o.user_id = u.user_id ORDER BY created_at DESC LIMIT 1)) AS full_name,
           COALESCE(u.username, (SELECT username FROM orders o WHERE o.user_id = u.user_id ORDER BY created_at DESC LIMIT 1)) AS username
         FROM users u ${where}`;
      const [{ results }, sum] = await Promise.all([
        db(env, `SELECT * FROM (${base}) t ${refWhere} ORDER BY t.created_at DESC LIMIT 50`, ...args).all(),
        db(env, `SELECT COUNT(*) AS n, COALESCE(SUM(t.bought), 0) AS bought_sum FROM (${base}) t ${refWhere}`, ...args).first(),
      ]);
      return AR({ ok: true, items: results, summary: { count: sum.n, bought_sum: sum.bought_sum } });
    }
    if (request.method === "POST" && route === "user") {
      const uid = toInt(body.id);
      const user = uid && (await db(env, "SELECT user_id, balance FROM users WHERE user_id = ?", uid).first());
      if (!user) return AR({ ok: false, error: "کاربر پیدا نشد." }, 404);
      if (body.action === "message") {
        const text = String(body.text || "").trim();
        if (!text || text.length > 3000) return AR({ ok: false, error: "متن پیام خالی یا خیلی طولانی است." }, 400);
        const r = await send(env, uid, text);
        return r.ok ? AR({ ok: true }) : AR({ ok: false, error: "ارسال نشد (شاید کاربر ربات را بلاک کرده)." }, 400);
      }
      if (body.action === "balance") {
        const raw = toEn(String(body.delta ?? "")).replace(/[,٬،\s]/g, "");
        const delta = /^-?\d{1,9}$/.test(raw) ? Number(raw) : null;
        if (!delta) return AR({ ok: false, error: "عدد معتبر وارد کن (مثلاً 20000 یا -5000)." }, 400);
        const r = await db(env, "UPDATE users SET balance = balance + ? WHERE user_id = ? AND balance + ? >= 0", delta, uid, delta).run();
        if (!r.meta?.changes) return AR({ ok: false, error: "موجودی نمی‌تواند منفی شود." }, 400);
        await send(env, uid, delta > 0 ? `💰 ${toman(delta)} توسط مدیریت به کیف پولت اضافه شد.` : `ℹ️ ${toman(-delta)} توسط مدیریت از کیف پولت کم شد.`);
        return AR({ ok: true });
      }
      return AR({ ok: false, error: "درخواست نامعتبر است." }, 400);
    }

    const rp = await repSiteApi(env, request, route, body, AR);
    if (rp) return rp;
    // انبار لینک و کد تخفیف
    const extra = await adminExtra(env, request, route, q, body, AR);
    if (extra) return extra;

    // پنل‌های ساخت کانفیگ (PasarGuard)
    const pn = await adminPanels(env, request, route, q, body, AR);
    if (pn) return pn;

    if (request.method === "GET" && route === "settings") return AR({ ok: true, settings: await getSettings(env) });
    if (request.method === "POST" && route === "settings") {
      const cur = await getSettings(env);
      const r = validateSettings(cur, body.values || {});
      if (r.error) return AR({ ok: false, error: r.error }, 400);
      for (const [k, v] of Object.entries(r.values)) await setSetting(env, k, v);
      return AR({ ok: true });
    }

    return AR({ ok: false, error: "not_found" }, 404);
  } catch (e) {
    console.error("admin failed:", path, (e && e.stack) || e);
    return AR({ ok: false, error: "خطای سرور" }, 500);
  }
}

function validateSettings(cur, input) {
  const out = {};
  const bool = (v) => (v === "1" || v === 1 || v === true ? "1" : v === "0" || v === 0 || v === false ? "0" : null);
  for (const [k, raw] of Object.entries(input)) {
    if (!(k in DEFAULTS)) return { error: "تنظیم نامعتبر: " + k };
    const text = String(raw ?? "").trim();
    const n = toInt(text);
    if (k === "ref_enabled" || k === "ref_first_only" || k === "trial_enabled") { const b = bool(raw); if (b === null) return { error: "مقدار نامعتبر." }; out[k] = b; }
    else if (k === "ref_mode") { if (text !== "fixed" && text !== "percent") return { error: "نوع پورسانت نامعتبر است." }; out[k] = text; }
    else if (k === "ref_value") { if (n === null) return { error: "مقدار پورسانت نامعتبر است." }; out[k] = n; }
    else if (k === "order_expiry_h") { if (!n || n < 1 || n > 720) return { error: "انقضای سفارش باید بین ۱ تا ۷۲۰ ساعت باشد." }; out[k] = n; }
    else if (k === "max_open") { if (!n || n < 1 || n > 20) return { error: "سقف سفارش باز باید بین ۱ تا ۲۰ باشد." }; out[k] = n; }
    else if (k === "min_topup") { if (!n || n < 1000 || n > 50_000_000) return { error: "حداقل شارژ باید بین ۱۰۰۰ تا ۵۰ میلیون تومان باشد." }; out[k] = n; }
    else if (k === "pay_info") { if (text.length > 300) return { error: "اطلاعات پرداخت حداکثر ۳۰۰ کاراکتر باشد." }; out[k] = text; }
    else if (k === "support") { if (text.length > 100) return { error: "آیدی پشتیبانی خیلی طولانی است." }; out[k] = text; }
    else if (k === "trial_info") { if (text.length > 120) return { error: "توضیح تست حداکثر ۱۲۰ کاراکتر باشد." }; out[k] = text; }
    else if (k === "trial_source") { if (!/^(stock|panel:[1-9][0-9]*)$/.test(text)) return { error: "منبع تست رایگان نامعتبر است." }; out[k] = text; }
    else if (k === "trial_gb") {
      const norm = toEn(text).replace(/[،,]/g, ".").trim();
      const x = norm === "" ? NaN : Number(norm);
      if (!Number.isFinite(x) || (x !== 0 && (x < 0.1 || x > 100000))) return { error: "حجم تست نامعتبر است (۰ = نامحدود، حداقل 0.1 گیگ معادل ۱۰۰ مگ)." };
      out[k] = String(x === 0 ? 0 : Math.round(x * 1000) / 1000);
    }
    else if (k === "trial_days") {
      const x = Number(text);
      if (!Number.isInteger(x) || x < 0 || x > 3650) return { error: "مدت تست نامعتبر است (۰ = بدون محدودیت زمانی)." };
      out[k] = String(x);
    }
    else if (k === "trial_groups") {
      let arr;
      try { arr = JSON.parse(text || "[]"); } catch { return { error: "گروه‌های تست نامعتبر است." }; }
      if (!Array.isArray(arr)) return { error: "گروه‌های تست نامعتبر است." };
      out[k] = JSON.stringify([...new Set(arr.map(Number).filter((x) => Number.isInteger(x) && x > 0))]);
    }
    else if (k === "usd_irt") { if (n === null || (n !== 0 && (n < 1000 || n > 10_000_000))) return { error: "نرخ دلار باید بین ۱۰۰۰ تا ۱۰ میلیون تومان باشد (۰ = خاموش)." }; out[k] = n || 0; }
    else if (k === "wallet_trx" || k === "wallet_usdt" || k === "wallet_ton") {
      if (text.length > 120) return { error: "آدرس ولت خیلی طولانی است." };
      if (text && !/^[A-Za-z0-9]+$/.test(text)) return { error: "آدرس ولت فقط باید حروف و عدد باشد." };
      out[k] = text;
    }
  }
  const mode = out.ref_mode ?? cur.ref_mode;
  const val = out.ref_value ?? Number(cur.ref_value);
  if (mode === "percent" && (val < 1 || val > 90)) return { error: "درصد پورسانت باید بین ۱ تا ۹۰ باشد." };
  if (mode === "fixed" && (val < 1 || val > 50_000_000)) return { error: "مبلغ پورسانت باید بین ۱ تا ۵۰ میلیون تومان باشد." };
  return { values: out };
}

async function webOrderAction(env, o, action, link) {
  const oid = String(o.order_id);
  if (action === "approve" || action === "reject") {
    const approved = action === "approve";
    const r = await db(env,
      "UPDATE orders SET status = ?, decided_by = 0, decided_at = ? WHERE order_id = ? AND status = 'pending'",
      approved ? "approved" : "rejected", now(), oid).run();
    if (!r.meta?.changes) return { ok: false, error: "این سفارش قبلاً بررسی شده یا در انتظار بررسی نیست." };
    const s = await getSettings(env);
    await send(env, o.user_id, approved
      ? `✅ پرداخت سفارش ${oid} تأیید شد. لینک سرویس به‌زودی برایت ارسال می‌شود.`
      : `❌ پرداخت سفارش ${oid} تأیید نشد. اگر اشتباه شده، با پشتیبانی تماس بگیر.${s.support ? "\n📞 " + s.support : ""}`);
    if (approved) await autoDeliver(env, oid);
    return { ok: true };
  }

  if (action === "stock") {
    if (o.status !== "approved") return { ok: false, error: "این سفارش در انتظار تحویل نیست." };
    const done = await deliverFromStockFor(env, oid);
    return done ? { ok: true } : { ok: false, error: "انبار این بسته خالی است یا سفارش تغییر کرد؛ لینک را دستی بفرست." };
  }

  if (action === "deliver") {
    link = link.trim();
    if (link.length < 8 || link.length > 2000 || !LINK_RE.test(link)) return { ok: false, error: "این شبیه لینک ساب نیست (بدون فاصله و با پیشوندی مثل vless:// یا https:// باشد)." };
    const ts = now();
    const r = await db(env,
      `UPDATE orders SET status = 'delivered', subscription_link = ?, delivered_at = ?, ${EXP_SQL}, decided_by = COALESCE(decided_by, 0), decided_at = COALESCE(decided_at, ?) WHERE order_id = ? AND status IN ('pending','approved')`,
      link, ts, ts, ts, oid).run();
    if (!r.meta?.changes) return { ok: false, error: "این سفارش دیگر در انتظار لینک نیست." };
    const fresh = await getOrder(env, oid);
    await sendDelivery(env, fresh, link);
    try { await creditReferral(env, fresh); } catch (e) { console.error("credit failed:", (e && e.stack) || e); }
    return { ok: true };
  }

  if (action === "cancel") {
    const r = await db(env, "UPDATE orders SET status = 'cancelled' WHERE order_id = ? AND status IN ('awaiting_receipt','pending','approved')", oid).run();
    if (!r.meta?.changes) return { ok: false, error: "این سفارش قابل لغو نیست." };
    if (o.wallet_paid) await refundWallet(env, o);
    const s = await getSettings(env);
    await send(env, o.user_id, `ℹ️ سفارش ${oid} توسط مدیریت لغو شد.${s.support ? "\n📞 " + s.support : ""}`);
    return { ok: true };
  }
  return { ok: false, error: "درخواست نامعتبر است." };
}

// ---------- دسته‌بندی‌ها و برچسب‌های «پرفروش / محبوب» ----------

async function getCategories(env, onlyActive = false) {
  await ensureSchema(env);
  const { results } = await env.DB.prepare(
    `SELECT id, key, name, descr, note, sort, active FROM categories ${onlyActive ? "WHERE active = 1" : ""} ORDER BY sort, id`).all();
  return results;
}
async function getCategory(env, key) {
  await ensureSchema(env);
  return db(env, "SELECT id, key, name, descr, note, sort, active FROM categories WHERE key = ?", String(key).toLowerCase()).first();
}
const catLabel = (c) => (c.descr ? `${c.name} · ${c.descr}` : c.name);

async function resolveCategory(env, input) {
  const t = String(input || "").trim().toLowerCase();
  if (!t) return null;
  const cats = await getCategories(env);
  return cats.find((c) => c.key === t) || cats.find((c) => c.name.toLowerCase() === t) || null;
}

async function setPlanBadge(env, plan, field, value) {
  const col = field === "best" ? "is_best" : field === "popular" ? "is_popular" : null;
  if (!col) return { ok: false, error: "نوع برچسب نامعتبر است." };
  if (!value) {
    await db(env, `UPDATE plans SET ${col} = 0 WHERE plan_id = ?`, plan.plan_id).run();
    return { ok: true };
  }
  await env.DB.batch([
    db(env, `UPDATE plans SET ${col} = 0 WHERE category = ?`, plan.category),
    db(env, `UPDATE plans SET ${col} = 1 WHERE plan_id = ?`, plan.plan_id),
  ]);
  return { ok: true };
}

async function publicCatalog(env) {
  await ensureSchema(env);
  const [cats, pl] = await Promise.all([
    getCategories(env, true),
    env.DB.prepare(
      `SELECT p.plan_id AS id, p.category, p.gb, p.price, p.days, p.unlimited, p.fair_gb, p.is_best, p.is_popular
       FROM plans p JOIN categories c ON c.key = p.category
       WHERE p.active = 1 AND c.active = 1 ORDER BY p.unlimited, p.gb, p.days`).all(),
  ]);
  return {
    categories: cats.map((c) => ({ key: c.key, name: c.name, desc: c.descr, note: c.note })),
    plans: pl.results.map((p) => ({ ...p, days: p.days || 0, unlimited: !!p.unlimited, fair_gb: p.fair_gb || 0, is_best: !!p.is_best, is_popular: !!p.is_popular })),
  };
}

// ---------- حجم و مدت بسته ----------
const MAX_DAYS = 3650;
const volText = (p) => (p.unlimited ? "نامحدود" : `${fa(p.gb)} گیگ`);
const planTitle = (p) => volText(p) + (p.days ? ` · ${fa(p.days)} روزه` : "");
const planShort = (p) =>
  (p.unlimited ? ("نامحدود" + (p.fair_gb > 0 ? ` (سقف مصرف منصفانه ${fa(p.fair_gb)} گیگ)` : "")) : `${fa(p.gb)} گیگابایت`) + (p.days ? ` · ${fa(p.days)} روز اعتبار` : " · بدون محدودیت زمانی");

function parsePlanInput(body) {
  const unlimited = body.unlimited === true || body.unlimited === 1 || body.unlimited === "1" ? 1 : 0;
  let gb = 0;
  let fair_gb = 0;
  if (!unlimited) {
    gb = toInt(body.gb);
    if (!gb || gb > 100000) return { error: "حجم معتبر نیست." };
  } else {
    const fRaw = String(body.fair_gb ?? "").trim();
    if (fRaw !== "" && fRaw !== "0") {
      fair_gb = toInt(fRaw);
      if (!fair_gb || fair_gb > 100000) return { error: "سقف مصرف منصفانه معتبر نیست." };
    }
  }
  const price = toInt(body.price);
  if (!price || price > MAX_PRICE) return { error: "قیمت معتبر نیست." };
  const dRaw = String(body.days ?? "").trim();
  let days = 0;
  if (dRaw !== "") {
    days = toInt(dRaw);
    if (days === null || days > MAX_DAYS) return { error: `مدت اعتبار باید بین ۱ تا ${MAX_DAYS} روز باشد (یا خالی = بدون محدودیت زمانی).` };
  }
  const delivery = body.delivery === "panel" || body.delivery === "both" ? body.delivery : "stock";
  let panel_id = null, panel_groups = null;
  if (delivery === "panel" || delivery === "both") {
    panel_id = toInt(body.panel_id);
    const groups = parseGroupIds(Array.isArray(body.panel_groups) ? body.panel_groups.join(",") : body.panel_groups);
    if (!panel_id || !groups.length) return { error: "برای اتصال به پنل، پنل و حداقل یک گروه را انتخاب کن." };
    panel_groups = JSON.stringify(groups);
  }
  return { gb, price, days, unlimited, fair_gb, delivery, panel_id, panel_groups };
}

function parseVolume(s) {
  const t = toEn(String(s || "")).trim().toLowerCase();
  if (["unlimited", "unlim", "inf", "نامحدود", "نا‌محدود", "0"].includes(t)) return { gb: 0, unlimited: 1 };
  const n = toInt(t);
  return n && n <= 100000 ? { gb: n, unlimited: 0 } : null;
}

const planBadge = (p) => (p.is_best ? "🔥" : "") + (p.is_popular ? "⭐" : "") + (p.is_best || p.is_popular ? " " : "");

async function catsText(env) {
  const cats = await getCategories(env);
  if (!cats.length) return "هنوز دسته‌ای ساخته نشده. از پنل وب (/admin ← بسته‌ها) دسته بساز.";
  const { results } = await env.DB.prepare("SELECT category, COUNT(*) AS n FROM plans GROUP BY category").all();
  const cnt = Object.fromEntries(results.map((r) => [r.category, r.n]));
  return "🗂 دسته‌ها\n\n" + cats.map((c) => `• ${c.key} ← ${catLabel(c)}${c.active ? "" : " (مخفی)"} · ${fa(cnt[c.key] || 0)} بسته`).join("\n") +
    "\n\nدر دستورها از «کلید» (سمت چپ) استفاده کن. مدیریت کامل دسته‌ها در پنل وب است.";
}

async function badgeCmd(env, id, args) {
  const pid = toInt(args[0]);
  const kind = String(args[1] || "").toLowerCase();
  if (!pid || !["best", "popular", "off"].includes(kind)) {
    return send(env, id, "نحوه‌ی استفاده:\n/badge شماره‌ی-بسته best ← پرفروش‌ترین\n/badge شماره‌ی-بسته popular ← محبوب‌ترین\n/badge شماره‌ی-بسته off ← برداشتن برچسب‌ها\n\nشماره‌ی بسته را از /plans ببین. در هر دسته از هر برچسب یک بسته فعال است.");
  }
  const plan = await db(env, "SELECT * FROM plans WHERE plan_id = ?", pid).first();
  if (!plan) return send(env, id, "بسته‌ای با این شماره پیدا نشد.");
  if (kind === "off") await db(env, "UPDATE plans SET is_best = 0, is_popular = 0 WHERE plan_id = ?", pid).run();
  else await setPlanBadge(env, plan, kind, 1);
  return send(env, id, kind === "off" ? `✅ برچسب‌های بسته #${pid} برداشته شد.` : `✅ بسته #${pid} حالا ${kind === "best" ? "🔥 پرفروش‌ترین" : "⭐ محبوب‌ترین"} دسته‌اش است.`);
}

// ---------- ابزارها ----------

function corsHeaders(request, env) {
  const origin = request.headers.get("Origin") || "";
  const allowed = new Set();
  for (const u of [env.WEBAPP_URL, ...String(env.ALLOWED_ORIGINS || "").split(",")]) {
    try { if (u && u.trim()) allowed.add(new URL(u.trim()).origin); } catch {}
  }
  const h = {
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
  if (!allowed.size) h["Access-Control-Allow-Origin"] = "*";
  else if (allowed.has(origin)) h["Access-Control-Allow-Origin"] = origin;
  return h;
}

function safeEqual(a, b) {
  const enc = new TextEncoder();
  const x = enc.encode(String(a ?? ""));
  const y = enc.encode(String(b ?? ""));
  let d = x.length ^ y.length;
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i++) d |= (x[i] || 0) ^ (y[i] || 0);
  return d === 0;
}

const tgInner = async (env, method, body) => {
  try {
    const r = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
      method: "POST",
      headers: JSON_H,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    });
    const j = await r.json();
    if (!j.ok && !/not modified/i.test(j.description || "")) console.warn("tg", method, j.error_code, j.description);
    return j;
  } catch (e) {
    console.error("tg failed", method, String(e));
    return { ok: false };
  }
};

const tg = async (env, method, body) => {
  const j = await tgInner(env, method, body);
  if (j?.ok && j.result?.message_id) await admTrack(env, method, body, j.result.message_id).catch(() => {});
  return j;
};

const stripVerifyRow = async (env, chat_id, extra) => {
  const kb = extra && extra.reply_markup && extra.reply_markup.inline_keyboard;
  if (!kb || isAdmin(env, chat_id)) return extra;
  const u = await env.DB.prepare("SELECT verify_status FROM users WHERE user_id = ?").bind(chat_id).first().catch(() => null);
  if (!u || !u.verify_status) return extra;
  const rows = kb.filter((r) => !r.some((b) => b.callback_data === "menu:verify"));
  return { ...extra, reply_markup: { ...extra.reply_markup, inline_keyboard: rows } };
};
const send = async (env, chat_id, text, extra = {}) => {
  extra = await stripVerifyRow(env, chat_id, extra);
  return tg(env, "sendMessage", { chat_id, text, ...extra });
};
const sendHtml = (env, chat_id, text, extra = {}) => send(env, chat_id, text, { parse_mode: "HTML", ...extra });
const answer = (env, cb, text = "", alert = false) =>
  tg(env, "answerCallbackQuery", { callback_query_id: cb.id, text, show_alert: alert });

const adminIds = (env) => String(env.ADMIN_IDS || "").split(",").map((s) => Number(s.trim())).filter(Boolean);
const isAdmin = (env, id) => adminIds(env).includes(id);
// ادمین اصلی: SUPER_ADMIN_ID در تنظیمات؛ اگر نبود، اولین آیدی در ADMIN_IDS
const superAdminId = (env) => Number(env.SUPER_ADMIN_ID || adminIds(env)[0] || 0);

// ---------- دکمه‌های منو و مینی‌اپ: خاموش/روشن از پنل وب ----------
const MENU_ITEMS = [
  ["app","🚀 دسترسی سریع (مینی‌اپ)"],["trial","🆓 دریافت تست رایگان"],["orders","📦 سرویس‌های من"],
  ["buy","🛍 خرید سرویس"],["wallet","💰 کیف پول"],["invite","🎁 دعوت دوستان"],["help","❓ راهنما"],
  ["info","👤 اطلاعات من"],["verify","🔐 احراز هویت"],["appcode","دریافت کد تأیید موقت برنامه"],
  ["tickets","🎫 تیکت پشتیبانی"],["repapply","🤝 درخواست نمایندگی"],["reppanel","👑 پنل نمایندگی"],
];
const MINI_ITEMS = [
  ["plans","مشاهده‌ی پلن‌ها"],["trial","🎁 تست رایگان"],["services","📦 سرویس‌های من"],["apps","📱 برنامه‌ها"],
  ["invite","🎁 دعوت دوستان"],["wallet","💰 کیف پول"],["help","❓ راهنما"],["rep","🤝 نمایندگی"],
];
let _menuOff = {}, _miniOff = {}, _menuOffAt = 0;
async function refreshMenuOff(env, force = false) {
  if (!force && Date.now() - _menuOffAt < 10000) return;
  try {
    const { results } = await env.DB.prepare("SELECT key, value FROM settings WHERE key LIKE 'menu_off_%' OR key LIKE 'mini_off_%'").all();
    _menuOff = {}; _miniOff = {};
    for (const r of results) {
      if (r.value !== "1") continue;
      if (r.key.startsWith("menu_off_")) _menuOff[r.key.slice(9)] = 1;
      else if (r.key.startsWith("mini_off_")) _miniOff[r.key.slice(9)] = 1;
    }
    _menuOffAt = Date.now();
  } catch {}
}
async function menuKeyOff(env, key) {
  try { const r = await db(env, "SELECT value FROM settings WHERE key = ?", "menu_off_" + key).first(); return r?.value === "1"; } catch { return false; }
}
async function miniKeyOff(env, key) {
  try { const r = await db(env, "SELECT value FROM settings WHERE key = ?", "mini_off_" + key).first(); return r?.value === "1"; } catch { return false; }
}
const MENU_CB_KEY = { "menu:trial":"trial","menu:orders":"orders","menu:buy":"buy","menu:wallet":"wallet","menu:invite":"invite","menu:help":"help","menu:info":"info","menu:verify":"verify","menu:appcode":"appcode","menu:tickets":"tickets","rep:apply":"repapply","rep:panel":"reppanel" };
function menuBtnKey(b) {
  if (b.web_app) return "app";
  return MENU_CB_KEY[b.callback_data] || null;
}


// ---------- همگام‌سازی خودکار پیام‌های ادمین‌ها ----------
// کلید تصمیم از روی دکمه‌های پیام درمی‌آید؛ پیام‌هایی با چند کلید متفاوت (مثل لیست تیکت‌ها)
// یا بدون دکمه‌ی تصمیم ثبت نمی‌شوند.
function admKeyOf(kb) {
  const hits = new Map();
  for (const row of kb || []) {
    for (const b of row || []) {
      const d = String(b?.callback_data || "");
      let m;
      if ((m = /^(ord|appord|tu):(ok|no):(.+)$/.exec(d))) {
        hits.set(`${m[1]}:${m[3]}`, { k: `${m[1]}:${m[3]}`, kind: m[1], id: m[3] });
      } else if ((m = /^vf:(ok|no):(\d+)$/.exec(d)) || (m = /^ua:(vok|vno):(\d+)$/.exec(d))) {
        // احراز هویت از دو راه تصمیم‌گیری می‌شود (vf و پنل کاربر ua)؛ کلید یکی است
        hits.set(`verify:${m[2]}`, { k: `verify:${m[2]}`, kind: d.startsWith("ua:") ? "ua" : "vf", id: m[2] });
      } else if ((m = /^radm:(?:req:)?(\d+)(?::(?:ok|no))?$/.exec(d)) || (m = /^radm:(?:ok|no):(\d+)$/.exec(d))) {
        hits.set(`radm:${m[1]}`, { k: `radm:${m[1]}`, kind: "radm", id: m[1] });
      } else if ((m = /^tka:(?:r|x):(.+)$/.exec(d)) || (m = /^tk:v:(.+)$/.exec(d))) {
        hits.set(`ticket:${m[1]}`, { k: `ticket:${m[1]}`, kind: d.startsWith("tka:") ? "tka" : "tkv", id: m[1] });
      }
    }
  }
  return hits.size === 1 ? [...hits.values()][0] : null;
}

async function admTrack(env, method, body, messageId) {
  if (!["sendMessage", "sendPhoto", "sendDocument"].includes(method)) return;
  const chatId = Number(body?.chat_id);
  if (!chatId || !(isAdmin(env, chatId) || chatId === verifyApprover(env))) return;
  const kb = body.reply_markup?.inline_keyboard;
  if (!kb) return;
  const hit = admKeyOf(kb);
  if (!hit) return;
  // پنل کاربر (ua) دکمه‌های زیادی دارد و پیام تصمیم نیست؛ فقط پیام احرازِ تنها ثبت می‌شود
  if (hit.kind === "ua" && kb.flat().length > 2) return;
  await db(env,
    `INSERT OR REPLACE INTO admin_msgs (k, chat_id, message_id, kind, body, is_caption, kb, ts)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    hit.k, chatId, messageId, hit.kind,
    String(body.text || body.caption || "").slice(0, 3900),
    body.caption ? 1 : 0, JSON.stringify(kb), Math.floor(Date.now() / 1000)).run();
}

// دکمه‌ای که بعد از همگام‌سازی می‌ماند: none | link (ارسال لینک) | ticket-view | ticket-reply
function admKeepKb(kb, mode) {
  const flat = (kb || []).flat().filter(Boolean);
  const pick = (re) => flat.filter((b) => re.test(String(b.callback_data || "")));
  let kept = [];
  if (mode === "link") kept = pick(/^(ord|appord):link:/);
  else if (mode === "ticket-view") kept = pick(/^tk:v:/);
  else if (mode === "ticket-reply") {
    // اگر دکمه‌ی مشاهده هست همان کافی است؛ وگرنه دکمه‌ی پاسخ می‌ماند
    kept = pick(/^tk:v:/);
    if (!kept.length) kept = pick(/^tka:r:/);
  }
  return kept.length ? [kept] : [];
}

// همه‌ی نسخه‌های یک تصمیم را با نتیجه ویرایش می‌کند (به‌جز پیام خودِ تصمیم‌گیرنده، اگر گفته شود).
async function admSyncKey(env, k, outcome, keepMode = "none", exceptChat = 0, exceptMsg = 0) {
  const { results } = await db(env, "SELECT * FROM admin_msgs WHERE k = ?", k).all().catch(() => ({ results: [] }));
  await Promise.all(results.map(async (r) => {
    if (r.chat_id === exceptChat && r.message_id === exceptMsg) return;
    let kb = [];
    try { kb = JSON.parse(r.kb || "[]"); } catch {}
    const cap = r.is_caption ? 1000 : 4000;
    const base = String(r.body || "");
    const text = base
      ? `${base.slice(0, Math.max(0, cap - outcome.length - 2))}\n\n${outcome}`
      : outcome;
    await tgInner(env, r.is_caption ? "editMessageCaption" : "editMessageText", {
      chat_id: r.chat_id, message_id: r.message_id,
      ...(r.is_caption ? { caption: text } : { text }),
      reply_markup: { inline_keyboard: admKeepKb(kb, keepMode) },
    }).catch(() => {});
  }));
}

async function admSyncCb(cb, env, data) {
  const who = cb.from.first_name || cb.from.id;
  const exChat = cb.message?.chat?.id || 0, exMsg = cb.message?.message_id || 0;
  let m;
  const suffix = (clickedOk, outcomeOk) => (clickedOk === outcomeOk ? ` توسط ${who}` : "");

  if ((m = /^ord:(ok|no):(.+)$/.exec(data))) {
    const o = await getOrder(env, m[2]);
    if (!o || ["pending", "awaiting_receipt"].includes(o.status)) return;
    const ok = o.status === "approved" || o.status === "delivered";
    if (!ok && o.status !== "rejected") return;
    const head = o.status === "delivered" ? "✅ تأیید و تحویل داده شد" : ok ? "✅ تأیید شد" : "❌ رد شد";
    return admSyncKey(env, `ord:${m[2]}`, head + suffix(m[1] === "ok", ok),
      o.status === "approved" ? "link" : "none", exChat, exMsg);
  }
  if ((m = /^tu:(ok|no):(\d+)$/.exec(data))) {
    const t = await db(env, "SELECT status FROM topups WHERE id = ?", toInt(m[2])).first();
    if (!t || !["approved", "rejected"].includes(t.status)) return;
    const ok = t.status === "approved";
    return admSyncKey(env, `tu:${m[2]}`, (ok ? "✅ شارژ شد" : "❌ رد شد") + suffix(m[1] === "ok", ok),
      "none", exChat, exMsg);
  }
  if ((m = /^vf:(ok|no):(\d+)$/.exec(data)) || (m = /^ua:(vok|vno):(\d+)$/.exec(data))) {
    const u = await db(env, "SELECT verify_status FROM users WHERE user_id = ?", toInt(m[2])).first();
    if (!u || !["approved", "rejected"].includes(u.verify_status)) return;
    const ok = u.verify_status === "approved";
    const clickedOk = m[1] === "ok" || m[1] === "vok";
    return admSyncKey(env, `verify:${m[2]}`, (ok ? "✅ احراز هویت تأیید شد" : "❌ احراز هویت رد شد") + suffix(clickedOk, ok),
      "none", exChat, exMsg);
  }
  if ((m = /^tka:x:(.+)$/.exec(data))) {
    const t = await getTicket(env, m[1]);
    if (!t || t.status !== "closed") return;
    // نسخه‌ی خودِ بستن‌کننده هم به‌روز می‌شود (هندلر تیکت پیام خودش را ویرایش نمی‌کند)؛
    // دکمه‌ی مشاهده‌ی تیکت (tk:v) اگر در پیام بوده می‌ماند.
    return admSyncKey(env, `ticket:${m[1]}`, `✅ تیکت توسط پشتیبانی بسته شد (${who})`, "ticket-view");
  }
  // appord / radm در نسخه‌ی عمومی جدول ندارند؛ نتیجه از خودِ کلیک گرفته می‌شود.
  // اگر در نسخه‌ی خصوصی جدولشان هست، مثل ord/tu از دیتابیس بخوانید و بعد همگام کنید.
  if ((m = /^appord:(ok|no):(.+)$/.exec(data))) {
    const ok = m[1] === "ok";
    return admSyncKey(env, `appord:${m[2]}`, (ok ? "✅ تأیید شد" : "❌ رد شد") + ` توسط ${who}`,
      ok ? "link" : "none", exChat, exMsg);
  }
  if ((m = /^radm:(?:req:)?(\d+):(ok|no)$/.exec(data)) || (m = /^radm:(ok|no):(\d+)$/.exec(data))) {
    const id = /^\d+$/.test(m[1]) ? m[1] : m[2];
    const ok = (m[1] === "ok" || m[2] === "ok");
    return admSyncKey(env, `radm:${id}`, (ok ? "✅ درخواست نمایندگی تأیید شد" : "❌ درخواست نمایندگی رد شد") + ` توسط ${who}`,
      "none", exChat, exMsg);
  }
  // tka:r (شروع پاسخ) و tk:v (مشاهده) تصمیم نیستند؛ همگام‌سازی تیکت هنگام ارسال پاسخ انجام می‌شود.
}



const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const toEn = (s) =>
  String(s)
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
const toInt = (s) => {
  const c = toEn(s).replace(/[,٬،\s]/g, "");
  return /^\d{1,15}$/.test(c) ? Number(c) : null;
};
const fa = (n) => Number(n).toLocaleString("fa-IR");
const toman = (n) => `${fa(n)} تومان`;
const now = () => new Date().toISOString().slice(0, 19);

// تاریخ انقضای سرویس هنگام تحویل ذخیره می‌شود (تحویل + مدت بسته)؛ اگر بسته مدت نداشته باشد خالی می‌ماند.
// پارامتر ? = زمان تحویل
const EXP_SQL = "expires_at = (SELECT CASE WHEN p.days > 0 THEN strftime('%Y-%m-%dT%H:%M:%S', ?, '+' || p.days || ' days') END FROM plans p WHERE p.plan_id = orders.plan_id)";

const db = (env, sql, ...p) => env.DB.prepare(sql).bind(...p);
const getOrder = (env, id) => db(env, "SELECT * FROM orders WHERE order_id = ?", String(id)).first();

// ---------- تیکت پشتیبانی: ثابت‌ها ----------
const TICKET_STATUS_FA = { open: "باز", answered: "پاسخ داده شد", closed: "بسته شد" };
const TICKET_MAX_OPEN = 3; // حداکثر تیکت باز هم‌زمان برای هر کاربر

// ---------- دیتابیس ----------

const _schemas = new WeakMap();
function ensureSchema(env) {
  if (_schemas.get(env.DB) === true) return Promise.resolve();
  let p = migrate(env).catch((e) => { _schemas.delete(env.DB); throw e; });
  p = p.then(() => { _schemas.set(env.DB, true); });
  return p;
}

async function addMissingColumns(env, table, cols) {
  const { results } = await env.DB.prepare(`SELECT name FROM pragma_table_info('${table}')`).all();
  const have = new Set(results.map((r) => r.name));
  for (const [name, def] of Object.entries(cols)) {
    if (!have.has(name)) await env.DB.prepare(`ALTER TABLE ${table} ADD COLUMN ${name} ${def}`).run().catch((e) => console.error("migrate col:", table, name, String(e)));
  }
}

async function migrate(env) {
  const run = (sql) => env.DB.prepare(sql).run().catch((e) => console.error("migrate:", String(e), sql.slice(0, 80)));
  await run(`CREATE TABLE IF NOT EXISTS plans (plan_id INTEGER PRIMARY KEY AUTOINCREMENT, category TEXT NOT NULL, gb INTEGER NOT NULL, price INTEGER NOT NULL, active INTEGER NOT NULL DEFAULT 1)`);
  for (const col of ["delivery TEXT NOT NULL DEFAULT 'stock'", "panel_id INTEGER", "panel_groups TEXT"]) {
    try { await env.DB.prepare("ALTER TABLE plans ADD COLUMN " + col).run(); } catch {}
  }
  await run(`CREATE TABLE IF NOT EXISTS orders (order_id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, username TEXT, full_name TEXT, plan_id INTEGER, plan_name TEXT, plan_details TEXT, price TEXT, status TEXT NOT NULL, receipt_uid TEXT, created_at TEXT, decided_by INTEGER, decided_at TEXT, subscription_link TEXT)`);
  await run(`CREATE TABLE IF NOT EXISTS users (user_id INTEGER PRIMARY KEY, ref_code TEXT UNIQUE, created_at TEXT)`);
  await run(`CREATE TABLE IF NOT EXISTS referrals (user_id INTEGER PRIMARY KEY, referrer_id INTEGER NOT NULL, created_at TEXT)`);
  await run(`CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
  await run(`CREATE TABLE IF NOT EXISTS user_state (user_id INTEGER PRIMARY KEY, kind TEXT NOT NULL, payload TEXT, created_at TEXT)`);
  await run(`CREATE TABLE IF NOT EXISTS ref_earnings (id INTEGER PRIMARY KEY AUTOINCREMENT, order_id TEXT NOT NULL UNIQUE, referrer_id INTEGER NOT NULL, buyer_id INTEGER NOT NULL, amount INTEGER NOT NULL, created_at TEXT)`);
  await run(`CREATE TABLE IF NOT EXISTS withdrawals (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, amount INTEGER NOT NULL, dest TEXT, status TEXT NOT NULL DEFAULT 'pending', created_at TEXT, decided_by INTEGER, decided_at TEXT)`);
  await run(`CREATE TABLE IF NOT EXISTS rl (k TEXT PRIMARY KEY, n INTEGER NOT NULL, reset INTEGER NOT NULL)`);
  await run(`CREATE TABLE IF NOT EXISTS categories (id INTEGER PRIMARY KEY AUTOINCREMENT, key TEXT NOT NULL UNIQUE, name TEXT NOT NULL, descr TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', sort INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1)`);
  // جدول‌های جدید v4
  await run(`CREATE TABLE IF NOT EXISTS stock (id INTEGER PRIMARY KEY AUTOINCREMENT, plan_id INTEGER NOT NULL, link TEXT NOT NULL UNIQUE, status TEXT NOT NULL DEFAULT 'free', order_id TEXT, user_id INTEGER, sold_at TEXT, created_at TEXT)`);
  await run(`CREATE TABLE IF NOT EXISTS coupons (id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT NOT NULL UNIQUE, kind TEXT NOT NULL, value INTEGER NOT NULL, max_uses INTEGER NOT NULL DEFAULT 0, expires_at TEXT, active INTEGER NOT NULL DEFAULT 1, created_at TEXT)`);
  await addMissingColumns(env, "coupons", { plan_id: "INTEGER", max_per_user: "INTEGER NOT NULL DEFAULT 1" });
  await run(`CREATE TABLE IF NOT EXISTS topups (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, amount INTEGER NOT NULL, status TEXT NOT NULL, receipt_uid TEXT, receipt_fid TEXT, created_at TEXT, decided_by INTEGER, decided_at TEXT)`);
  await run(`CREATE INDEX IF NOT EXISTS idx_topups_status ON topups(status, user_id)`);
  await run(`CREATE TABLE IF NOT EXISTS coupon_uses (order_id TEXT PRIMARY KEY, code TEXT NOT NULL, user_id INTEGER NOT NULL, discount INTEGER NOT NULL, created_at TEXT)`);

  await run(`CREATE TABLE IF NOT EXISTS trials (user_id INTEGER PRIMARY KEY, stock_id INTEGER NOT NULL, username TEXT, full_name TEXT, created_at TEXT)`);
  await addMissingColumns(env, "trials", { link: "TEXT" });

  // جدول‌های تیکت پشتیبانی
  await run(`CREATE TABLE IF NOT EXISTS tickets (ticket_id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, username TEXT, full_name TEXT, subject TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', created_at TEXT, updated_at TEXT)`);
  await run(`CREATE TABLE IF NOT EXISTS ticket_messages (id INTEGER PRIMARY KEY AUTOINCREMENT, ticket_id TEXT NOT NULL, sender TEXT NOT NULL, text TEXT NOT NULL, created_at TEXT)`);

  // پنل‌های ساخت کانفیگ
  await run(`CREATE TABLE IF NOT EXISTS panels (id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT NOT NULL, name TEXT NOT NULL, base_url TEXT NOT NULL, username TEXT NOT NULL, password TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, created_at TEXT)`);
  try { await env.DB.prepare("ALTER TABLE panels ADD COLUMN group_ids TEXT").run(); } catch {}

  // پیام همگانی
  await run(`CREATE TABLE IF NOT EXISTS broadcasts (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, content TEXT, from_chat_id INTEGER, from_message_id INTEGER, total INTEGER NOT NULL DEFAULT 0, sent INTEGER NOT NULL DEFAULT 0, failed INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'draft', created_at TEXT, created_by INTEGER)`);
  await addMissingColumns(env, "broadcasts", {
    last_user_id: "INTEGER NOT NULL DEFAULT 0", // نشانگر پیشرفت ارسال (آخرین کاربر پردازش‌شده)
    lock_until: "INTEGER NOT NULL DEFAULT 0", // قفل کوتاه‌مدت تا دو دسته هم‌زمان اجرا نشوند (میلی‌ثانیه)
    errors: "TEXT", // شمارش دلیل خطاها (JSON)
    retry_ids: "TEXT", // کاربرانی که به‌خاطر ۴۲۹ یا سقف درخواست نتیجه‌ی قطعی نگرفتند؛ دسته‌ی بعد اول آن‌ها را می‌فرستد
    updated_at: "TEXT",
    prog_chat_id: "INTEGER",
    prog_msg_id: "INTEGER",
  });

  // قابلیت برداشت حذف شده: درخواست‌های باز قبلی لغو و مبلغ به کیف پول برمی‌گردد
  try {
  const pendW = await env.DB.prepare("SELECT id, user_id, amount FROM withdrawals WHERE status = 'pending'").all();
  for (const w of pendW.results) {
    await env.DB.batch([
      env.DB.prepare("UPDATE withdrawals SET status = 'cancelled' WHERE id = ? AND status = 'pending'").bind(w.id),
      env.DB.prepare("UPDATE users SET balance = balance + ? WHERE user_id = ? AND (SELECT status FROM withdrawals WHERE id = ?) = 'cancelled'").bind(w.amount, w.user_id, w.id),
    ]);
  }

  } catch (e) { console.error("migrate pending withdrawals:", String(e)); }
  await run(`CREATE TABLE IF NOT EXISTS admin_perms (user_id INTEGER NOT NULL, perm TEXT NOT NULL, PRIMARY KEY (user_id, perm))`);
  await addMissingColumns(env, "users", {
    balance: "INTEGER NOT NULL DEFAULT 0",
    phone: "TEXT",
    verified: "INTEGER NOT NULL DEFAULT 0",
    verify_status: "TEXT",
    verify_ticket: "TEXT",
    earned: "INTEGER NOT NULL DEFAULT 0",
    full_name: "TEXT",
    username: "TEXT",
    banned: "INTEGER NOT NULL DEFAULT 0",
    pay_card: "TEXT",
    card_owner: "TEXT",
    card_override: "INTEGER NOT NULL DEFAULT 0",
    deleted: "INTEGER NOT NULL DEFAULT 0",
    bc_blocked: "INTEGER NOT NULL DEFAULT 0", // در ارسال همگانی ربات را بلاک کرده یا هرگز استارت نزده؛ با اولین تعامل صفر می‌شود
    app_verified: "INTEGER NOT NULL DEFAULT 0",
  });
  await addMissingColumns(env, "orders", {
    price_amount: "INTEGER",
    delivered_at: "TEXT",
    hidden: "INTEGER NOT NULL DEFAULT 0",
    receipt_fid: "TEXT",
    wallet_paid: "INTEGER NOT NULL DEFAULT 0",
    coupon: "TEXT",
    expires_at: "TEXT", // تاریخ انقضای سرویس (تحویل + مدت بسته)
    pay_method: "TEXT",
    pay_coin: "TEXT",
    pay_amount: "TEXT",
    pay_quote_at: "TEXT",
    txid: "TEXT",
    expiry_warned: "INTEGER NOT NULL DEFAULT 0",
  });
  await addMissingColumns(env, "plans", {
    is_best: "INTEGER NOT NULL DEFAULT 0",
    is_popular: "INTEGER NOT NULL DEFAULT 0",
    days: "INTEGER NOT NULL DEFAULT 0",
    unlimited: "INTEGER NOT NULL DEFAULT 0",
    fair_gb: "INTEGER NOT NULL DEFAULT 0",
  });

  if (!(await env.DB.prepare("SELECT 1 FROM settings WHERE key = 'cats_seeded'").first())) {
    for (const [i, c] of SEED_CATS.entries()) {
      await env.DB.prepare("INSERT OR IGNORE INTO categories (key, name, descr, note, sort, active) VALUES (?, ?, ?, ?, ?, 1)")
        .bind(c[0], c[1], c[2], c[3], (i + 1) * 10).run();
    }
    await env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('cats_seeded', '1')").run();
  }

  await run(`CREATE INDEX IF NOT EXISTS idx_ref_referrer ON referrals(referrer_id)`);
  await run(`CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id, status)`);
  await run(`CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status, created_at)`);
  await run(`CREATE INDEX IF NOT EXISTS idx_earn_ref ON ref_earnings(referrer_id)`);
  await run(`CREATE INDEX IF NOT EXISTS idx_stock_plan ON stock(plan_id, status)`);
  await run(`CREATE INDEX IF NOT EXISTS idx_cu_code ON coupon_uses(code)`);
  await run(`CREATE INDEX IF NOT EXISTS idx_tickets_user ON tickets(user_id, status)`);
  await run(`CREATE INDEX IF NOT EXISTS idx_tm_ticket ON ticket_messages(ticket_id, id)`);
  try { await run(`CREATE UNIQUE INDEX IF NOT EXISTS uq_orders_receipt ON orders(receipt_uid) WHERE receipt_uid IS NOT NULL`); }
  catch (e) { console.warn("receipt unique index skipped:", String(e)); }

  await run(`CREATE TABLE IF NOT EXISTS processed_updates (update_id INTEGER PRIMARY KEY, created_at INTEGER NOT NULL)`);
  await run(`CREATE TABLE IF NOT EXISTS app_verification_codes (
    user_id INTEGER PRIMARY KEY,
    code_hmac TEXT NOT NULL,
    challenge_id TEXT,
    intended_username TEXT,
    status TEXT NOT NULL DEFAULT 'active',
    issued_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    cooldown_until INTEGER NOT NULL,
    consumed_at INTEGER,
    failed_attempts INTEGER NOT NULL DEFAULT 0,
    locked_until INTEGER NOT NULL DEFAULT 0
  )`);
  await run(`CREATE TABLE IF NOT EXISTS app_code_audit_outbox (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_key TEXT NOT NULL UNIQUE,
    event_type TEXT NOT NULL,
    user_ref TEXT NOT NULL,
    code_ref TEXT,
    message_text TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    attempts INTEGER NOT NULL DEFAULT 0,
    last_error TEXT,
    created_at INTEGER NOT NULL,
    next_retry_at INTEGER NOT NULL DEFAULT 0,
    sent_at INTEGER
  )`);
  await run(`CREATE INDEX IF NOT EXISTS idx_audit_outbox_pending ON app_code_audit_outbox(status, next_retry_at)`);
  await run(`CREATE TABLE IF NOT EXISTS admin_msgs (k TEXT NOT NULL, chat_id INTEGER NOT NULL, message_id INTEGER NOT NULL, kind TEXT, body TEXT, is_caption INTEGER NOT NULL DEFAULT 0, kb TEXT, ts INTEGER NOT NULL, PRIMARY KEY (k, chat_id, message_id))`);
  await run(`CREATE INDEX IF NOT EXISTS idx_admin_msgs_ts ON admin_msgs(ts)`);
  await run(`CREATE INDEX IF NOT EXISTS idx_orders_exp ON orders(status, hidden, expires_at)`);
  await ensureRep(env);
}

async function getSettings(env) {
  await ensureSchema(env);
  const { results } = await env.DB.prepare("SELECT key, value FROM settings").all();
  const s = { ...DEFAULTS };
  for (const r of results) if (r.key in DEFAULTS) s[r.key] = r.value;
  if (!s.pay_info && env.PAY_INFO) s.pay_info = env.PAY_INFO;
  return s;
}
const setSetting = (env, key, value) =>
  db(env, "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", key, String(value)).run();

function rewardText(s) {
  if (s.ref_enabled !== "1") return "پورسانت دعوت فعلاً غیرفعال است.";
  const base = s.ref_mode === "percent"
    ? `${fa(s.ref_value)}٪ از مبلغ هر خرید دوست دعوت‌شده`
    : `${toman(s.ref_value)} به‌ازای هر خرید دوست دعوت‌شده`;
  return base + (s.ref_first_only === "1" ? " (فقط خرید اول)" : "");
}

// ---------- محدودیت نرخ ----------

async function limited(env, key, max, windowSec) {
  const t = Math.floor(Date.now() / 1000);
  const r = await db(env,
    `INSERT INTO rl (k, n, reset) VALUES (?, 1, ?)
     ON CONFLICT(k) DO UPDATE SET
       n = CASE WHEN reset <= ? THEN 1 ELSE n + 1 END,
       reset = CASE WHEN reset <= ? THEN ? ELSE reset END
     RETURNING n`,
    key, t + windowSec, t, t, t + windowSec).first();
  return (r?.n || 0) > max;
}

// ---------- وضعیت گفتگو ----------

const STATE_TTL_MS = 15 * 60 * 1000;
async function getState(env, id) {
  const st = await db(env, "SELECT * FROM user_state WHERE user_id = ?", id).first();
  if (!st) return null;
  if (Date.now() - Date.parse(st.created_at + "Z") > STATE_TTL_MS) { await clearState(env, id); return null; }
  return st;
}
const setState = (env, id, kind, payload = "") =>
  db(env, "INSERT OR REPLACE INTO user_state (user_id, kind, payload, created_at) VALUES (?, ?, ?, ?)", id, kind, payload, now()).run();
const clearState = (env, id) => db(env, "DELETE FROM user_state WHERE user_id = ?", id).run();

// ---------- متن‌ها و منوها ----------

const WELCOME =
  "🌟 به خانواده‌ی AnderX vpn-bot خوش اومدی 🌟\n\n" +
  "اینجا می‌تونی سرویس V2ray بخری، سرویس‌هات رو ببینی و با دعوت دوستانت پورسانت بگیری.\n\n" +
  "🚀 اتصال پرسرعت و پایدار\n" +
  "💎 قیمت منصفانه\n\n" +
  "👇 از دکمه‌های زیر شروع کن\n\n/start";

function mainMenu(env, admin, uid = 0) {
  const rows = [];
  if (env.WEBAPP_URL) rows.push([{ text: "🚀 دسترسی سریع (مینی‌اپ)", web_app: { url: env.WEBAPP_URL } }]);
  rows.push([{ text: "🆓 دریافت تست رایگان", callback_data: "menu:trial" }]);
  rows.push([
    { text: "🛍 خرید سرویس", callback_data: "menu:buy" },
    { text: "📦 سرویس‌های من", callback_data: "menu:orders" },
  ]);
  rows.push([
    { text: "🎁 دعوت دوستان", callback_data: "menu:invite" },
    { text: "💰 کیف پول", callback_data: "menu:wallet" },
  ]);
  rows.push([
    { text: "👤 اطلاعات من", callback_data: "menu:info" },
    { text: "❓ راهنما", callback_data: "menu:help" },
  ]);
  rows.push([{ text: "🔐 احراز هویت", callback_data: "menu:verify" }]);
  rows.push([{ text: "دریافت کد تأیید موقت برنامه", callback_data: "menu:appcode" }]);
  rows.push([{ text: "🎫 تیکت پشتیبانی", callback_data: "menu:tickets" }]);
  if (uid && _repIds.has(uid)) rows.push([{ text: "👑 پنل نمایندگی", callback_data: "rep:panel" }]);
  else rows.push([{ text: "🤝 درخواست نمایندگی", callback_data: "rep:apply" }]);
  if (admin) rows.push([{ text: "⚙️ پنل مدیریت", callback_data: "menu:admin" }]);
  const visible = rows.map((r) => r.filter((b) => { const k = menuBtnKey(b); return !k || !_menuOff[k]; })).filter((r) => r.length);
  return { inline_keyboard: visible };
}

async function sendStart(env, id) {
  const tmp = await send(env, id, "⏳", { reply_markup: { remove_keyboard: true } });
  if (tmp?.result?.message_id) await tg(env, "deleteMessage", { chat_id: id, message_id: tmp.result.message_id });
  return send(env, id, WELCOME, { reply_markup: mainMenu(env, isAdmin(env, id), id) });
}

// ---------- بررسی هویت ربات، قفل عضویت کانال، کد تأیید موقت برنامه و ممیزی ----------

async function verifyBotIdentity(env) {
  const r = await tg(env, "getMe", {});
  if (!r || !r.ok || !r.result) return { ok: false, error: "getMe_failed" };
  const expId = expectedBotId(env);
  if (expId && Number(r.result.id) !== expId) {
    console.error("bot identity mismatch:", r.result.id);
    return { ok: false, error: "bot_id_mismatch" };
  }
  if (r.result.username) _botUser = r.result.username;
  return { ok: true, id: Number(r.result.id), username: r.result.username || "" };
}

async function checkBotChannelAccess(env) {
  const chId = officialChannelId(env);
  if (!chId) return { ok: false, status: "unconfigured" };
  const bot = await verifyBotIdentity(env);
  if (!bot.ok) return { ok: false, status: "unknown", error: bot.error };
  const r = await tg(env, "getChatMember", { chat_id: chId, user_id: bot.id });
  if (!r || !r.ok || !r.result) return { ok: false, status: "unknown", error: r?.description || "getChatMember_failed" };
  const st = r.result.status;
  return { ok: st === "administrator" || st === "creator", status: st };
}

async function checkAuditTopicAccess(env) {
  const gid = auditGroupId(env);
  if (!gid) return { ok: false, status: "unconfigured" };
  const bot = await verifyBotIdentity(env);
  if (!bot.ok) return { ok: false, status: "unknown", error: bot.error };
  const r = await tg(env, "getChatMember", { chat_id: gid, user_id: bot.id });
  if (!r || !r.ok || !r.result) return { ok: false, status: "unknown", error: r?.description || "getChatMember_failed" };
  const st = r.result.status;
  const canPost = st === "creator" || st === "administrator" || st === "member";
  return { ok: canPost, status: st, message_thread_id: auditTopicId(env) };
}

async function checkChannelMembership(env, userId) {
  const chId = officialChannelId(env);
  if (!chId) return { ok: true, member: true, status: "gate_disabled" };
  const bot = await verifyBotIdentity(env);
  if (!bot.ok) return { ok: false, member: false, apiError: true, reason: bot.error };
  const r = await tg(env, "getChatMember", { chat_id: chId, user_id: Number(userId) });
  if (!r || !r.ok) {
    if (r && r.error_code === 400 && /user not found/i.test(r.description || "")) {
      return { ok: true, member: false, status: "not_found" };
    }
    return { ok: false, member: false, apiError: true, reason: r?.description || "getChatMember_failed" };
  }
  const st = r.result?.status;
  if (st === "creator" || st === "administrator" || st === "member") {
    return { ok: true, member: true, status: st };
  }
  if (st === "restricted") {
    return { ok: true, member: r.result?.is_member === true, status: st };
  }
  return { ok: true, member: false, status: st || "unknown" };
}

function channelGateKeyboard(env) {
  const rows = [];
  const url = officialChannelUrl(env);
  if (url) rows.push([{ text: "Join Official Channel", url }]);
  rows.push([{ text: "بررسی عضویت", callback_data: "gate:check" }]);
  return { inline_keyboard: rows };
}

function gateRequiredText(env) {
  const ch = officialChannelUsername(env);
  return (
    `🔒 برای استفاده از ربات، ابتدا باید در کانال رسمی${ch ? " " + ch : ""} عضو شوید.\n\n` +
    "پس از عضویت در کانال، روی دکمه‌ی «بررسی عضویت» بزنید."
  );
}

const GATE_API_ERROR_TEXT =
  "⚠️ در حال حاضر امکان بررسی عضویت شما از طریق تلگرام وجود ندارد. لطفاً چند لحظه دیگر دوباره دکمه‌ی «بررسی عضویت» را بزنید.";

async function requireChannelMember(env, userId, cb = null) {
  const m = await checkChannelMembership(env, userId);
  if (m.ok && m.member) return true;
  if (!m.ok) {
    if (cb) await answer(env, cb, "خطا در بررسی عضویت. لطفاً چند لحظه دیگر دوباره تلاش کنید.", true);
    else await send(env, userId, GATE_API_ERROR_TEXT, { reply_markup: channelGateKeyboard(env) });
    return false;
  }
  if (cb) {
    await answer(env, cb, "برای ادامه باید عضو کانال رسمی باشید.", true);
  }
  await send(env, userId, gateRequiredText(env), { reply_markup: channelGateKeyboard(env) });
  return false;
}

async function onGateCheck(cb, env) {
  const id = cb.from.id;
  const m = await checkChannelMembership(env, id);
  if (!m.ok) {
    await answer(env, cb, "خطا در بررسی عضویت. لطفاً چند لحظه دیگر دوباره تلاش کنید.", true);
    return;
  }
  if (!m.member) {
    await answer(env, cb, "هنوز عضو کانال رسمی نشده‌اید. ابتدا عضو شوید و دوباره «بررسی عضویت» را بزنید.", true);
    return;
  }
  await answer(env, cb, "✅ عضویت شما تأیید شد.");
  if (cb.message?.chat?.id && cb.message?.message_id) {
    await tg(env, "editMessageText", {
      chat_id: cb.message.chat.id,
      message_id: cb.message.message_id,
      text: "✅ عضویت در کانال رسمی تأیید شد.",
    });
  }
  return sendStart(env, id);
}

function generateAppVerificationCode(length = 8) {
  const max = 10 ** length;
  const limit = Math.floor(0x100000000 / max) * max;
  const buf = new Uint32Array(1);
  while (true) {
    crypto.getRandomValues(buf);
    if (buf[0] < limit) return String(buf[0] % max).padStart(length, "0");
  }
}

function appCodeSecret(env) {
  return String(env.WEBHOOK_SECRET || env.PANEL_SECRET || env.BOT_TOKEN || "");
}

async function hmacHex(secret, message) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function hmacAppCode(env, userId, issuedAt, code) {
  const secret = appCodeSecret(env);
  if (!secret) throw new Error("Missing HMAC secret binding");
  return hmacHex(secret, `anderx:appcode:v1:${Number(userId)}:${Number(issuedAt)}:${String(code)}`);
}

async function auditUserRef(env, userId) {
  const secret = appCodeSecret(env);
  if (!secret) return "U-unconfigured";
  const hex = await hmacHex(secret, `anderx:audit-ref:v1:${Number(userId)}`);
  return `U-${hex.slice(0, 12)}`;
}

async function auditCodeRef(env, userId, issuedAt) {
  const secret = appCodeSecret(env);
  if (!secret || !issuedAt) return null;
  const hex = await hmacHex(secret, `anderx:audit-code-ref:v1:${Number(userId)}:${Number(issuedAt)}`);
  return `C-${hex.slice(0, 10)}`;
}

function escAudit(val) {
  return String(val ?? "")
    .replace(/[@/#\r\n\t\x00-\x1f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
}

function formatAuditTimestamp(sec) {
  return new Date(Number(sec) * 1000).toISOString().replace("T", " ").slice(0, 19) + " UTC";
}

function formatAppCodeAuditMessage(title, lines, nowSec) {
  const body = [
    `🛡 ${escAudit(title)}`,
    ...lines.map((l) => escAudit(l)).filter(Boolean),
    `🕒 زمان: ${formatAuditTimestamp(nowSec)}`,
    "",
    APP_CODE_AUDIT_HASHTAG,
  ];
  return body.join("\n");
}

async function dispatchAppCodeAuditOutbox(env, nowSec = Math.floor(Date.now() / 1000)) {
  const gid = auditGroupId(env);
  if (!gid) return;
  const tid = auditTopicId(env);
  try {
    const { results } = await db(
      env,
      `SELECT id, event_type, message_text, attempts
       FROM app_code_audit_outbox
       WHERE status = 'pending' AND next_retry_at <= ? AND attempts < ?
       ORDER BY id ASC LIMIT 10`,
      nowSec,
      APP_CODE_AUDIT_MAX_RETRIES
    ).all();
    for (const row of results || []) {
      const payload = {
        chat_id: gid,
        text: row.message_text,
        disable_web_page_preview: true,
      };
      if (tid) payload.message_thread_id = tid;
      const r = await tg(env, "sendMessage", payload);
      const nextAttempts = Number(row.attempts || 0) + 1;
      if (r && r.ok) {
        await db(
          env,
          "UPDATE app_code_audit_outbox SET status = 'sent', attempts = ?, sent_at = ?, last_error = NULL WHERE id = ?",
          nextAttempts,
          nowSec,
          row.id
        ).run();
      } else {
        const err = String(r?.description || "sendMessage_failed").slice(0, 200);
        const exhausted = nextAttempts >= APP_CODE_AUDIT_MAX_RETRIES;
        await db(
          env,
          "UPDATE app_code_audit_outbox SET status = ?, attempts = ?, last_error = ?, next_retry_at = ? WHERE id = ?",
          exhausted ? "failed" : "pending",
          nextAttempts,
          err,
          exhausted ? 0 : nowSec + 30 * nextAttempts,
          row.id
        ).run();
        if (exhausted) {
          console.error("app_code_audit_failed:", row.id, row.event_type, err);
        }
      }
    }
  } catch (e) {
    console.error("app_code_audit_dispatch_error:", String((e && e.message) || e).slice(0, 120));
  }
}

async function emitAppCodeAuditEvent(env, { eventKey, eventType, userId, issuedAt = null, title, lines = [], nowSec = Math.floor(Date.now() / 1000) }) {
  try {
    const userRef = await auditUserRef(env, userId);
    const codeRef = issuedAt ? await auditCodeRef(env, userId, issuedAt) : null;
    const allLines = [
      `👤 شناسه مستعار کاربر: ${userRef}`,
      codeRef ? `🔖 مرجع کد: ${codeRef}` : "",
      ...lines,
    ];
    const messageText = formatAppCodeAuditMessage(title, allLines, nowSec);
    const ins = await db(
      env,
      `INSERT OR IGNORE INTO app_code_audit_outbox
       (event_key, event_type, user_ref, code_ref, message_text, status, attempts, created_at, next_retry_at)
       VALUES (?, ?, ?, ?, ?, 'pending', 0, ?, ?)`,
      String(eventKey).slice(0, 128),
      String(eventType).slice(0, 64),
      userRef,
      codeRef,
      messageText,
      nowSec,
      nowSec
    ).run();
    if (ins.meta?.changes === 1) {
      await dispatchAppCodeAuditOutbox(env, nowSec);
    }
  } catch (e) {
    console.error("app_code_audit_emit_error:", eventType, String((e && e.message) || e).slice(0, 120));
  }
}

async function expireUnusedAppCodes(env, nowSec = Math.floor(Date.now() / 1000)) {
  try {
    const { results } = await db(
      env,
      "SELECT user_id, issued_at, expires_at, cooldown_until FROM app_verification_codes WHERE status = 'active' AND expires_at <= ? LIMIT 25",
      nowSec
    ).all();
    for (const row of results || []) {
      const upd = await db(
        env,
        "UPDATE app_verification_codes SET status = 'expired' WHERE user_id = ? AND issued_at = ? AND status = 'active' AND expires_at <= ?",
        row.user_id,
        row.issued_at,
        nowSec
      ).run();
      if (upd.meta?.changes === 1) {
        await emitAppCodeAuditEvent(env, {
          eventKey: `expire:${row.user_id}:${row.issued_at}`,
          eventType: "code_expired_unused",
          userId: row.user_id,
          issuedAt: row.issued_at,
          title: "انقضای کد تأیید بدون استفاده",
          lines: ["وضعیت: منقضی‌شده (۳۰۰ ثانیه به پایان رسید)"],
          nowSec,
        });
        await emitAppCodeAuditEvent(env, {
          eventKey: `cooldown_start:${row.user_id}:${row.issued_at}`,
          eventType: "cooldown_started",
          userId: row.user_id,
          issuedAt: row.issued_at,
          title: "شروع دوره انتظار ۱۲۰ ثانیه‌ای",
          lines: [`مدت انتظار: ${APP_CODE_COOLDOWN_SEC} ثانیه`],
          nowSec,
        });
      }
    }
  } catch (e) {
    console.error("expireUnusedAppCodes_error:", String((e && e.message) || e).slice(0, 120));
  }
}

async function issueAppVerificationCode(env, from, nowSec = Math.floor(Date.now() / 1000), challenge = null) {
  const userId = Number(from?.id);
  if (!Number.isSafeInteger(userId) || userId <= 0) return { ok: false, reason: "invalid_user" };
  if (await limited(env, `appcode:req:${userId}`, 5, 300)) return { ok: false, reason: "rate_limited" };
  await touchUser(env, from);

  const prev = await db(env, "SELECT status, issued_at, expires_at, cooldown_until FROM app_verification_codes WHERE user_id = ?", userId).first();
  if (prev && prev.status === "active" && nowSec >= prev.expires_at) {
    const expUpd = await db(
      env,
      "UPDATE app_verification_codes SET status = 'expired' WHERE user_id = ? AND issued_at = ? AND status = 'active' AND expires_at <= ?",
      userId,
      prev.issued_at,
      nowSec
    ).run();
    if (expUpd.meta?.changes === 1) {
      await emitAppCodeAuditEvent(env, {
        eventKey: `expire:${userId}:${prev.issued_at}`,
        eventType: "code_expired_unused",
        userId,
        issuedAt: prev.issued_at,
        title: "انقضای کد تأیید بدون استفاده",
        lines: ["وضعیت: منقضی‌شده (۳۰۰ ثانیه به پایان رسید)"],
        nowSec,
      });
      await emitAppCodeAuditEvent(env, {
        eventKey: `cooldown_start:${userId}:${prev.issued_at}`,
        eventType: "cooldown_started",
        userId,
        issuedAt: prev.issued_at,
        title: "شروع دوره انتظار ۱۲۰ ثانیه‌ای",
        lines: [`مدت انتظار: ${APP_CODE_COOLDOWN_SEC} ثانیه`],
        nowSec,
      });
    }
  }
  if (prev && prev.status !== "consumed" && nowSec >= prev.cooldown_until) {
    await emitAppCodeAuditEvent(env, {
      eventKey: `cooldown_done:${userId}:${prev.issued_at}`,
      eventType: "cooldown_completed",
      userId,
      issuedAt: prev.issued_at,
      title: "پایان دوره انتظار ۱۲۰ ثانیه‌ای",
      lines: ["وضعیت: مجاز به درخواست کد جدید"],
      nowSec,
    });
  }

  const challengeId = challenge && challenge.trusted === true && typeof challenge.id === "string" ? challenge.id.slice(0, 128) : null;
  const intendedUsername = challenge && challenge.trusted === true && typeof challenge.username === "string" ? challenge.username.slice(0, 64) : null;

  const code = generateAppVerificationCode(8);
  const expiresAt = nowSec + APP_CODE_TTL_SEC;
  const cooldownUntil = expiresAt + APP_CODE_COOLDOWN_SEC;
  const codeHmac = await hmacAppCode(env, userId, nowSec, code);

  const res = await db(
    env,
    `INSERT INTO app_verification_codes (
       user_id, code_hmac, challenge_id, intended_username, status,
       issued_at, expires_at, cooldown_until, consumed_at, failed_attempts, locked_until
     )
     SELECT ?, ?, ?, ?, 'active', ?, ?, ?, NULL, 0, 0
     WHERE NOT EXISTS (SELECT 1 FROM users WHERE user_id = ? AND app_verified = 1)
     ON CONFLICT(user_id) DO UPDATE SET
       code_hmac = excluded.code_hmac,
       challenge_id = excluded.challenge_id,
       intended_username = excluded.intended_username,
       status = 'active',
       issued_at = excluded.issued_at,
       expires_at = excluded.expires_at,
       cooldown_until = excluded.cooldown_until,
       consumed_at = NULL,
       failed_attempts = 0,
       locked_until = 0
     WHERE app_verification_codes.status != 'consumed'
       AND app_verification_codes.cooldown_until <= ?
       AND NOT EXISTS (SELECT 1 FROM users WHERE user_id = excluded.user_id AND app_verified = 1)`,
    userId,
    codeHmac,
    challengeId,
    intendedUsername,
    nowSec,
    expiresAt,
    cooldownUntil,
    userId,
    nowSec
  ).run();

  if (res.meta?.changes === 1) {
    return { ok: true, code, issuedAt: nowSec, expiresAt, cooldownUntil };
  }

  const [u, row] = await Promise.all([
    db(env, "SELECT app_verified FROM users WHERE user_id = ?", userId).first(),
    db(env, "SELECT status, issued_at, expires_at, cooldown_until FROM app_verification_codes WHERE user_id = ?", userId).first(),
  ]);
  if (u?.app_verified === 1 || row?.status === "consumed") {
    return { ok: false, reason: "already_verified", issuedAt: row?.issued_at || null };
  }
  if (row && nowSec < row.expires_at) {
    return { ok: false, reason: "active_exists", remainingSec: row.expires_at - nowSec, issuedAt: row.issued_at };
  }
  if (row && nowSec >= row.expires_at && nowSec < row.cooldown_until) {
    return { ok: false, reason: "cooldown", remainingSec: row.cooldown_until - nowSec, issuedAt: row.issued_at };
  }
  return { ok: false, reason: "unavailable" };
}

async function verifyAppVerificationCode(env, userId, candidateCode, nowSec = Math.floor(Date.now() / 1000)) {
  const uid = Number(userId);
  if (!Number.isSafeInteger(uid) || uid <= 0) return { ok: false, reason: "invalid_user" };
  if (await limited(env, `appcode:try:${uid}`, APP_CODE_MAX_ATTEMPTS, 300)) {
    await emitAppCodeAuditEvent(env, {
      eventKey: `submit_rl:${uid}:${Math.floor(nowSec / 10)}`,
      eventType: "code_submit_failed",
      userId: uid,
      title: "رد ارسال کد تأیید (محدودیت نرخ)",
      lines: ["دلیل: تعداد تلاش بیش از حد مجاز"],
      nowSec,
    });
    return { ok: false, reason: "rate_limited" };
  }

  const row = await db(env, "SELECT * FROM app_verification_codes WHERE user_id = ?", uid).first();
  if (!row) {
    await emitAppCodeAuditEvent(env, {
      eventKey: `submit_nf:${uid}:${nowSec}`,
      eventType: "code_submit_failed",
      userId: uid,
      title: "رد ارسال کد تأیید (کد یافت نشد)",
      lines: ["دلیل: کدی برای این حساب صادر نشده است"],
      nowSec,
    });
    return { ok: false, reason: "not_found" };
  }
  if (row.status === "consumed") {
    await emitAppCodeAuditEvent(env, {
      eventKey: `submit_used:${uid}:${row.issued_at}:${nowSec}`,
      eventType: "code_submit_failed",
      userId: uid,
      issuedAt: row.issued_at,
      title: "رد ارسال کد تأیید (کد قبلاً مصرف شده)",
      lines: ["دلیل: تلاش برای استفاده مجدد از کد مصرف‌شده"],
      nowSec,
    });
    return { ok: false, reason: "already_consumed" };
  }
  if (nowSec >= row.expires_at) {
    const expUpd = await db(
      env,
      "UPDATE app_verification_codes SET status = 'expired' WHERE user_id = ? AND status = 'active' AND expires_at <= ?",
      uid,
      nowSec
    ).run();
    if (expUpd.meta?.changes === 1) {
      await emitAppCodeAuditEvent(env, {
        eventKey: `expire:${uid}:${row.issued_at}`,
        eventType: "code_expired_unused",
        userId: uid,
        issuedAt: row.issued_at,
        title: "انقضای کد تأیید بدون استفاده",
        lines: ["وضعیت: منقضی‌شده (۳۰۰ ثانیه به پایان رسید)"],
        nowSec,
      });
      await emitAppCodeAuditEvent(env, {
        eventKey: `cooldown_start:${uid}:${row.issued_at}`,
        eventType: "cooldown_started",
        userId: uid,
        issuedAt: row.issued_at,
        title: "شروع دوره انتظار ۱۲۰ ثانیه‌ای",
        lines: [`مدت انتظار: ${APP_CODE_COOLDOWN_SEC} ثانیه`],
        nowSec,
      });
    }
    await emitAppCodeAuditEvent(env, {
      eventKey: `submit_exp:${uid}:${row.issued_at}:${nowSec}`,
      eventType: "code_submit_failed",
      userId: uid,
      issuedAt: row.issued_at,
      title: "رد ارسال کد تأیید (منقضی‌شده)",
      lines: ["دلیل: کد منقضی شده است"],
      nowSec,
    });
    return { ok: false, reason: "expired" };
  }
  if (row.failed_attempts >= APP_CODE_MAX_ATTEMPTS || nowSec < row.locked_until) {
    await emitAppCodeAuditEvent(env, {
      eventKey: `submit_lock:${uid}:${row.issued_at}:${nowSec}`,
      eventType: "code_submit_failed",
      userId: uid,
      issuedAt: row.issued_at,
      title: "رد ارسال کد تأیید (قفل امنیتی)",
      lines: ["دلیل: سقف تلاش ناموفق تکمیل شده است"],
      nowSec,
    });
    return { ok: false, reason: "attempts_exceeded" };
  }

  const expectedHmac = await hmacAppCode(env, uid, row.issued_at, String(candidateCode || "").trim());
  if (!safeEqual(expectedHmac, row.code_hmac)) {
    await db(
      env,
      `UPDATE app_verification_codes
       SET failed_attempts = failed_attempts + 1,
           locked_until = CASE WHEN failed_attempts + 1 >= ? THEN expires_at ELSE locked_until END
       WHERE user_id = ? AND status = 'active'`,
      APP_CODE_MAX_ATTEMPTS,
      uid
    ).run();
    await emitAppCodeAuditEvent(env, {
      eventKey: `submit_bad:${uid}:${row.issued_at}:${Number(row.failed_attempts || 0) + 1}`,
      eventType: "code_submit_failed",
      userId: uid,
      issuedAt: row.issued_at,
      title: "رد ارسال کد تأیید (کد نامعتبر)",
      lines: [`تلاش ناموفق: ${Number(row.failed_attempts || 0) + 1} از ${APP_CODE_MAX_ATTEMPTS}`],
      nowSec,
    });
    return { ok: false, reason: "invalid_code" };
  }

  const res = await db(
    env,
    `UPDATE app_verification_codes
     SET status = 'consumed', consumed_at = ?
     WHERE user_id = ? AND status = 'active' AND expires_at > ? AND code_hmac = ? AND failed_attempts < ?`,
    nowSec,
    uid,
    nowSec,
    row.code_hmac,
    APP_CODE_MAX_ATTEMPTS
  ).run();
  if (res.meta?.changes !== 1) return { ok: false, reason: "consume_failed" };
  await db(env, "UPDATE users SET app_verified = 1 WHERE user_id = ?", uid).run();
  await emitAppCodeAuditEvent(env, {
    eventKey: `consumed:${uid}:${row.issued_at}`,
    eventType: "code_consumed",
    userId: uid,
    issuedAt: row.issued_at,
    title: "تأیید و مصرف موفق کد برنامه",
    lines: ["وضعیت: مصرف یک‌بارمصرف با تأیید بک‌اند ثبت شد"],
    nowSec,
  });
  return { ok: true, userId: uid, consumedAt: nowSec };
}

async function handleAppCodeRequest(env, cb) {
  const id = cb.from.id;
  const nowSec = Math.floor(Date.now() / 1000);
  const reqKey = cb.id ? `cb:${cb.id}` : `t:${nowSec}`;

  if (cb.message?.chat?.type && cb.message.chat.type !== "private") {
    return answer(env, cb, "این عملیات فقط در گفتگوی خصوصی با ربات انجام می‌شود.", true);
  }

  await emitAppCodeAuditEvent(env, {
    eventKey: `req:${id}:${reqKey}`,
    eventType: "code_requested",
    userId: id,
    title: "درخواست کد تأیید موقت برنامه",
    lines: ["وضعیت: درخواست دریافت شد"],
    nowSec,
  });

  const m = await checkChannelMembership(env, id);
  if (!m.ok) {
    await emitAppCodeAuditEvent(env, {
      eventKey: `err_mem:${id}:${reqKey}`,
      eventType: "operation_error",
      userId: id,
      title: "خطای API در بررسی عضویت برای کد برنامه",
      lines: [`جزئیات: ${m.reason || "api_error"}`],
      nowSec,
    });
    return answer(env, cb, "خطا در بررسی عضویت. لطفاً چند لحظه دیگر دوباره تلاش کنید.", true);
  }
  if (!m.member) {
    await emitAppCodeAuditEvent(env, {
      eventKey: `mem_block:${id}:${reqKey}`,
      eventType: "membership_blocked",
      userId: id,
      title: "مسدودسازی درخواست کد به‌دلیل عدم عضویت در کانال",
      lines: ["وضعیت: کاربر عضو کانال رسمی نیست"],
      nowSec,
    });
    await answer(env, cb, "برای ادامه باید عضو کانال رسمی باشید.", true);
    return send(env, id, gateRequiredText(env), { reply_markup: channelGateKeyboard(env) });
  }

  let r;
  try {
    r = await issueAppVerificationCode(env, cb.from, nowSec);
  } catch (e) {
    await emitAppCodeAuditEvent(env, {
      eventKey: `err_issue:${id}:${reqKey}`,
      eventType: "operation_error",
      userId: id,
      title: "خطای ذخیره‌سازی یا پردازش در صدور کد",
      lines: [`جزئیات: ${String((e && e.message) || e).slice(0, 80)}`],
      nowSec,
    });
    return answer(env, cb, "خطای داخلی رخ داد. لطفاً کمی بعد دوباره تلاش کنید.", true);
  }

  if (r.ok) {
    const sent = await sendHtml(
      env,
      id,
      "🔐 <b>کد تأیید موقت برنامه</b>\n\n" +
        `<code>${esc(r.code)}</code>\n\n` +
        "👆 برای کپی کردن کد، روی آن ضربه بزنید.\n" +
        "⏳ اعتبار این کد دقیقاً <b>۵ دقیقه (۳۰۰ ثانیه)</b> است.\n" +
        "⚠️ این کد یک‌بارمصرف است؛ آن را در اختیار دیگران قرار ندهید."
    );
    if (sent && sent.ok) {
      await emitAppCodeAuditEvent(env, {
        eventKey: `delivered:${id}:${r.issuedAt}`,
        eventType: "code_issued_delivered",
        userId: id,
        issuedAt: r.issuedAt,
        title: "صدور و ارسال خصوصی کد تأیید",
        lines: [`اعتبار: ${APP_CODE_TTL_SEC} ثانیه (تا ${formatAuditTimestamp(r.expiresAt)})`],
        nowSec,
      });
      return answer(env, cb, "کد تأیید موقت صادر شد.");
    }
    await emitAppCodeAuditEvent(env, {
      eventKey: `deliv_fail:${id}:${r.issuedAt}`,
      eventType: "code_delivery_failed",
      userId: id,
      issuedAt: r.issuedAt,
      title: "خطا در ارسال خصوصی کد تأیید به کاربر",
      lines: [`خطای تلگرام: ${sent?.description || "send_failed"}`],
      nowSec,
    });
    return answer(env, cb, "ارسال پیام خصوصی ناموفق بود. لطفاً دوباره تلاش کنید.", true);
  }

  if (r.reason === "active_exists") {
    await emitAppCodeAuditEvent(env, {
      eventKey: `rej_active:${id}:${reqKey}`,
      eventType: "code_rejected_active",
      userId: id,
      issuedAt: r.issuedAt,
      title: "رد درخواست کد (کد فعال موجود است)",
      lines: [`زمان باقی‌مانده تا انقضا: ${r.remainingSec} ثانیه`],
      nowSec,
    });
    return answer(env, cb, `کد قبلی شما هنوز تا ${r.remainingSec} ثانیه دیگر معتبر است.`, true);
  }
  if (r.reason === "cooldown") {
    await emitAppCodeAuditEvent(env, {
      eventKey: `rej_cool:${id}:${reqKey}`,
      eventType: "code_rejected_cooldown",
      userId: id,
      issuedAt: r.issuedAt,
      title: "رد درخواست کد (در دوره انتظار)",
      lines: [`زمان باقی‌مانده دوره انتظار: ${r.remainingSec} ثانیه`],
      nowSec,
    });
    return answer(env, cb, `کد قبلی منقضی شده است. لطفاً ${r.remainingSec} ثانیه صبر کنید.`, true);
  }
  if (r.reason === "already_verified") {
    await emitAppCodeAuditEvent(env, {
      eventKey: `rej_ver:${id}:${reqKey}`,
      eventType: "code_rejected_verified",
      userId: id,
      issuedAt: r.issuedAt,
      title: "رد درخواست کد (حساب قبلاً تأیید شده)",
      lines: ["وضعیت: این حساب تلگرام قبلاً تأیید شده است"],
      nowSec,
    });
    return answer(env, cb, "این حساب تلگرام قبلاً تأیید شده است و امکان دریافت کد جدید وجود ندارد.", true);
  }
  if (r.reason === "rate_limited") {
    await emitAppCodeAuditEvent(env, {
      eventKey: `rej_rl:${id}:${reqKey}`,
      eventType: "code_rejected_rate_limit",
      userId: id,
      title: "رد درخواست کد (محدودیت نرخ درخواست)",
      lines: ["وضعیت: تعداد درخواست‌ها بیش از حد مجاز"],
      nowSec,
    });
    return answer(env, cb, "تعداد درخواست‌ها زیاد است. لطفاً کمی بعد دوباره تلاش کنید.", true);
  }
  await emitAppCodeAuditEvent(env, {
    eventKey: `err_unavail:${id}:${reqKey}`,
    eventType: "operation_error",
    userId: id,
    title: "عدم امکان صدور کد تأیید",
    lines: [`دلیل: ${r.reason || "unavailable"}`],
    nowSec,
  });
  return answer(env, cb, "در حال حاضر امکان صدور کد وجود ندارد.", true);
}

const USER_HELP =
  "❓ راهنما\n\n" +
  "🛍 خرید: از «خرید سرویس» بسته را انتخاب کن. اگر کد تخفیف داری دکمه‌ی «کد تخفیف دارم» را بزن، وگرنه مستقیم ثبت سفارش کن.\n" +
  "💳 پرداخت: یا مبلغ را واریز کن و عکس رسید را بفرست، یا اگر موجودی کیف پولت کافی است از کیف پول پرداخت کن.\n" +
  "⏳ بعد از تأیید پرداخت، لینک اشتراک برایت ارسال می‌شود.\n" +
  "🆓 «دریافت تست رایگان»: هر نفر فقط یک‌بار می‌تواند یک کانفیگ تست رایگان بگیرد.\n" +
  "📦 «سرویس‌های من» وضعیت و لینک سرویس‌هایت را نشان می‌دهد؛ هر سرویس را باز کن تا مشخصات، تاریخ خرید و انقضایش را ببینی. با «جستجوی کانفیگ» هم می‌توانی پیدایش کنی.\n" +
  "🎁 «دعوت دوستان»: لینک اختصاصی‌ات را بفرست؛ با هر خرید دوستت پورسانت می‌گیری.\n" +
  "💰 «کیف پول»: شارژ کارت‌به‌کارت و پرداخت خرید از موجودی (موجودی قابل برداشت نیست).\n" +
  "🎫 «تیکت پشتیبانی»: اگر مشکلی داشتی از همین‌جا تیکت بزن؛ پشتیبانی همان‌جا پاسخ می‌دهد.\n\n" +
  "دستورها: /menu  /orders  /wallet  /help  /cancel";

const ADMIN_HELP =
  "⚙️ راهنمای مدیریت\n\n" +
  "از «پنل مدیریت» (/admin) می‌توانی این کارها را انجام دهی:\n" +
  "• روشن/خاموش کردن پورسانت، تغییر مبلغ ثابت یا درصدی، فقط خرید اول\n" +
  "• مهلت انقضای سفارش، سقف سفارش باز، اطلاعات پرداخت، آیدی پشتیبانی\n" +
  "• صف سفارش‌ها (تأیید/رد رسید و ارسال لینک)\n" +
  "• مدیریت بسته‌ها\n\n" +
  "🗃 انبار لینک و 🏷 کد تخفیف در پنل وب (/admin) هستند. بعد از تأیید پرداخت، اگر انبار آن بسته لینک داشته باشد خودکار تحویل داده می‌شود.\n" +
  "🆓 تست رایگان: در انبار لینک گزینه‌ی «🎁 تست رایگان» را انتخاب کن و لینک‌های تست را اضافه کن؛ هر کاربر فقط یک‌بار می‌تواند یکی بگیرد (روشن/خاموش و توضیح تست: پنل وب ← تنظیمات).\n" +
  "🎫 تیکت پشتیبانی: با تیکت جدید یا پیام تازه‌ی کاربر، پیام با دو دکمه‌ی «پاسخ» و «بستن» برای همه‌ی ادمین‌ها می‌آید. /tickets لیست تیکت‌های باز را نشان می‌دهد.\n" +
  "📢 پیام همگانی: هر نوع پیام (متن، استیکر، عکس، ویدیو و...) را به ربات بفرست، بعد از تأیید برای همه‌ی کاربران ارسال می‌شود. از پنل وب هم می‌شود پیام متنی همگانی فرستاد.\n\n" +
  "دستورها:\n" +
  "/admin — پنل مدیریت\n" +
  "/queue — سفارش‌های منتظر بررسی/لینک\n" +
  "/tickets — تیکت‌های باز پشتیبانی\n" +
  "/broadcast — شروع پیام همگانی\n" +
  "/superadmin — کنترل یوزرها (لیست، جست‌وجو و همه‌ی کارها با دکمه)\n" +
      "/plans — لیست بسته‌ها\n" +
  "/addplan vip 50 150000 — افزودن بسته (اختیاری: مدت به روز در آخر)\n" +
  "/addplan vip unlimited 300000 30 — بسته‌ی نامحدود ۳۰ روزه\n" +
  "/editplan 3 60 200000 30 — ویرایش بسته (حجم، قیمت، مدت)\n" +
  "/badge 3 best — پرفروش‌ترین کردن بسته‌ی ۳ (popular = محبوب‌ترین، off = برداشتن برچسب)\n" +
  "/cats — دسته‌ها و کلیدشان (افزودن و ویرایش دسته: پنل وب /admin)\n" +
  "/setref 15000 — پورسانت ثابت (تومان)\n" +
  "/setref 10% — پورسانت درصدی\n" +
  "/cancel — لغو عملیات جاری";

function orderCaption(o) {
  return (
    "🧾 رسید پرداخت مشتری\n\n" +
    `🔢 کد پیگیری: ${o.order_id}\n` +
    `👤 نام: ${o.full_name || "نامشخص"}\n` +
    `🆔 شناسه تلگرام: ${o.user_id}\n` +
    `📛 نام کاربری: ${o.username ? "@" + o.username : "ندارد"}\n` +
    `📦 بسته: ${o.plan_name}\n` +
    `📋 مشخصات: ${o.plan_details}\n` +
    `💰 مبلغ: ${o.price}` +
    (o.coupon ? `\n🏷 کد تخفیف: ${o.coupon}` : "")
  );
}

async function setCommands(env) {
  const user = [
    { command: "start", description: "شروع و منوی اصلی" },
    { command: "menu", description: "منوی اصلی" },
    { command: "orders", description: "سرویس‌های من" },
    { command: "wallet", description: "کیف پول و پورسانت" },
    { command: "help", description: "راهنما" },
  ];
  const adminExtra = [
    { command: "admin", description: "پنل مدیریت" },
    { command: "queue", description: "صف سفارش‌ها" },
    { command: "tickets", description: "تیکت‌های باز پشتیبانی" },
    { command: "broadcast", description: "پیام همگانی" },
    { command: "plans", description: "مدیریت بسته‌ها" },
  ];
  const a = await tg(env, "setMyCommands", { commands: user });
  let admins = 0;
  for (const id of adminIds(env)) {
    const r = await tg(env, "setMyCommands", { commands: [...user, ...adminExtra], scope: { type: "chat", chat_id: id } });
    if (r.ok) admins++;
  }
  return { default: !!a.ok, admins };
}

// ---------- دعوت دوستان ----------

let _botUser = "";
async function botUsername(env) {
  if (_botUser) return _botUser;
  const r = await tg(env, "getMe", {});
  _botUser = r?.result?.username || "";
  return _botUser;
}

// from می‌تواند یک آیدی عددی باشد یا آبجکت کاربر تلگرام (با id, first_name, last_name, username)؛
// در حالت دوم نام و یوزرنیم هم ذخیره/به‌روزرسانی می‌شود تا در پنل مدیریت «نامشخص» نماند.
async function touchUser(env, from) {
  await ensureSchema(env);
  const isObj = from && typeof from === "object";
  const userId = isObj ? from.id : from;
  if (!isObj) {
    await db(env, "INSERT OR IGNORE INTO users (user_id, created_at) VALUES (?, ?)", userId, now()).run();
    return;
  }
  const fullName = [from.first_name, from.last_name].filter(Boolean).join(" ").slice(0, 100) || null;
  const username = from.username || null;
  await db(env,
    `INSERT INTO users (user_id, created_at, full_name, username) VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       full_name = COALESCE(excluded.full_name, users.full_name),
       username = excluded.username,
       bc_blocked = 0`,
    userId, now(), fullName, username).run();
}

async function refLink(env, from) {
  await touchUser(env, from);
  const userId = typeof from === "object" && from ? from.id : from;
  const bot = await botUsername(env);
  return { code: String(userId), link: bot ? `https://t.me/${bot}?start=${userId}` : "" };
}

async function trackReferral(env, from, arg) {
  if (!/^\d{1,15}$/.test(String(arg))) return;
  const ownerId = Number(arg);
  if (ownerId === from.id) return;
  const owner = await db(env, "SELECT 1 FROM users WHERE user_id = ?", ownerId).first();
  if (!owner) return;
  const buyer = await db(env, "SELECT 1 FROM orders WHERE user_id = ? LIMIT 1", from.id).first();
  if (buyer) return;
  const r = await db(env, "INSERT OR IGNORE INTO referrals (user_id, referrer_id, created_at) VALUES (?, ?, ?)", from.id, ownerId, now()).run();
  if (r.meta?.changes) await send(env, ownerId, "🎉 یک نفر با لینک دعوت تو وارد ربات شد.");
}


async function apiAdminAuth(request, env, need) {
  const user = await userFromInitData(request.headers.get("Authorization"), env);
  if (!user) return { err: { status: 401, error: "unauthorized" } };
  await ensureSchema(env);
  const roles = await adminRoles(env, user.id);
  if (need && !roles[need]) return { err: { status: 403, error: "دسترسی نداری." } };
  return { user, roles };
}

async function adminApi(request, env, url, path) {
  const J = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { ...JSON_H, ...SEC_H, ...corsHeaders(request, env) } });
  const m = request.method;
  const parse = async () => { try { return await request.json(); } catch { return null; } };

  if (path === "/api/receipt" && m === "POST") {
    const user = await userFromInitData(request.headers.get("Authorization"), env);
    if (!user) return J({ ok: false, error: "unauthorized" }, 401);
    await ensureSchema(env);
    if (await limited(env, `api:rcpt:${user.id}`, 10, 3600)) return J({ ok: false, error: "تعداد ارسال رسید زیاد است." }, 429);
    let form; try { form = await request.formData(); } catch { return J({ ok: false, error: "درخواست نامعتبر است." }, 400); }
    const file = form.get("file");
    const oid = String(form.get("order_id") || "");
    if (!file || typeof file === "string" || !oid) return J({ ok: false, error: "عکس رسید یا کد سفارش نیست." }, 400);
    if (!/^image\//.test(file.type || "")) return J({ ok: false, error: "فقط عکس رسید قابل قبول است." }, 400);
    if (file.size > 10 * 1024 * 1024) return J({ ok: false, error: "حجم عکس زیاد است (حداکثر ۱۰ مگابایت)." }, 413);
    const o = await getOrder(env, oid);
    if (!o || o.user_id !== user.id || o.status !== "awaiting_receipt") return J({ ok: false, error: "این سفارش در انتظار رسید نیست." }, 400);
    const fd = new FormData();
    fd.append("chat_id", String(user.id));
    fd.append("photo", file, "receipt.jpg");
    const tr = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/sendPhoto`, { method: "POST", body: fd }).then((r) => r.json()).catch(() => null);
    const ph = tr?.result?.photo;
    if (!ph?.length) return J({ ok: false, error: "ارسال عکس ناموفق بود. دوباره امتحان کن." }, 502);
    const big = ph[ph.length - 1];
    await attachReceipt(env, user, oid, { kind: "photo", id: big.file_id, uid: big.file_unique_id });
    return J({ ok: true });
  }

  if (path === "/api/admin/hub" && m === "GET") {
    const a = await apiAdminAuth(request, env, null);
    if (a.err) return J({ ok: false, error: a.err.error }, a.err.status);
    if (!(a.roles.tickets || a.roles.users || a.roles.verify || a.roles.reps)) return J({ ok: false, error: "forbidden" }, 403);
    return J({ ok: true, roles: a.roles });
  }

  if (path === "/api/admin/users" && m === "GET") {
    const a = await apiAdminAuth(request, env, "users");
    if (a.err) return J({ ok: false, error: a.err.error }, a.err.status);
    return J({ ok: true, ...(await usersPage(env, url.searchParams.get("page"), url.searchParams.get("q") || "")) });
  }

  if (path === "/api/admin/tickets" && m === "GET") {
    const a = await apiAdminAuth(request, env, "tickets");
    if (a.err) return J({ ok: false, error: a.err.error }, a.err.status);
    const { results } = await env.DB.prepare("SELECT ticket_id, user_id, full_name, username, subject, status FROM tickets WHERE status <> 'closed' ORDER BY updated_at DESC LIMIT 30").all();
    return J({ ok: true, items: results.map((t) => ({ id: t.ticket_id, user_id: t.user_id, name: t.full_name || "", subject: t.subject, status: t.status })) });
  }

  if (path === "/api/admin/ticket" && m === "GET") {
    const a = await apiAdminAuth(request, env, "tickets");
    if (a.err) return J({ ok: false, error: a.err.error }, a.err.status);
    const tid = String(url.searchParams.get("id") || "");
    const t = await getTicket(env, tid);
    if (!t) return J({ ok: false, error: "تیکت پیدا نشد." }, 404);
    const { results } = await env.DB.prepare("SELECT sender, text, created_at FROM ticket_messages WHERE ticket_id = ? ORDER BY id").bind(tid).all();
    return J({ ok: true, ticket: { id: t.ticket_id, user_id: t.user_id, name: t.full_name || "", status: t.status }, messages: results });
  }

  if (path === "/api/admin/ticket" && m === "POST") {
    const a = await apiAdminAuth(request, env, "tickets");
    if (a.err) return J({ ok: false, error: a.err.error }, a.err.status);
    const body = await parse();
    const tid = String(body?.id || "");
    const t = await getTicket(env, tid);
    if (!t) return J({ ok: false, error: "تیکت پیدا نشد." }, 404);
    if (body.action === "reply") {
      const text = String(body.text || "").trim().slice(0, 3000);
      if (!text) return J({ ok: false, error: "متن پاسخ خالی است." }, 400);
      await db(env, "INSERT INTO ticket_messages (ticket_id, sender, text, created_at) VALUES (?, 'admin', ?, ?)", tid, text, now()).run();
      await db(env, "UPDATE tickets SET status = 'answered', updated_at = ? WHERE ticket_id = ?", now(), tid).run();
      await sendTicketAnswerToUser(env, tid, text);
      return J({ ok: true });
    }
    if (body.action === "close") {
      await db(env, "UPDATE tickets SET status = 'closed', updated_at = ? WHERE ticket_id = ?", now(), tid).run();
      await send(env, t.user_id, `ℹ️ تیکت #${tid} توسط پشتیبانی بسته شد.`).catch(() => {});
      return J({ ok: true });
    }
    return J({ ok: false, error: "عملیات نامعتبر است." }, 400);
  }

  if (path === "/api/admin/receipts" && m === "GET") {
    const a = await apiAdminAuth(request, env, "receipts");
    if (a.err) return J({ ok: false, error: a.err.error }, a.err.status);
    const o = await env.DB.prepare("SELECT order_id, user_id, plan_name, price, created_at FROM orders WHERE status = 'pending' AND receipt_fid IS NOT NULL ORDER BY created_at DESC LIMIT 30").all();
    const t = await env.DB.prepare("SELECT id, user_id, amount, created_at FROM topups WHERE status = 'pending' AND receipt_fid IS NOT NULL ORDER BY created_at DESC LIMIT 30").all();
    const items = [];
    for (const x of o.results) {
      const c = await cardInfo(env, x.user_id);
      items.push({ kind: "o", id: String(x.order_id), user_id: x.user_id, name: c.name, username: c.username, title: `${x.plan_name} · ${x.price}`, card: c });
    }
    for (const x of t.results) {
      const c = await cardInfo(env, x.user_id);
      items.push({ kind: "t", id: String(x.id), user_id: x.user_id, name: c.name, username: c.username, title: `🔋 شارژ کیف پول · ${toman(x.amount)}`, card: c });
    }
    return J({ ok: true, items });
  }

  if (path === "/api/admin/receipt" && m === "GET") {
    const a = await apiAdminAuth(request, env, "receipts");
    if (a.err) return J({ ok: false, error: a.err.error }, a.err.status);
    const kind = url.searchParams.get("kind");
    const id = String(url.searchParams.get("id") || "");
    const row = kind === "t"
      ? await db(env, "SELECT receipt_fid FROM topups WHERE id = ?", Number(id)).first()
      : await db(env, "SELECT receipt_fid FROM orders WHERE order_id = ?", id).first();
    if (!row?.receipt_fid) return J({ ok: false, error: "رسید پیدا نشد." }, 404);
    const f = await tg(env, "getFile", { file_id: row.receipt_fid });
    if (!f?.ok) return J({ ok: false, error: "رسید در دسترس نیست." }, 404);
    const r = await fetch(`https://api.telegram.org/file/bot${env.BOT_TOKEN}/${f.result.file_path}`);
    return new Response(r.body, { headers: { "Content-Type": r.headers.get("Content-Type") || "image/jpeg", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  }

  if (path === "/api/admin/receipt" && m === "POST") {
    const a = await apiAdminAuth(request, env, "receipts");
    if (a.err) return J({ ok: false, error: a.err.error }, a.err.status);
    const body = await parse();
    const action = String(body?.action || "");
    let r;
    if (body?.kind === "t") {
      if (!["approve", "reject"].includes(action)) return J({ ok: false, error: "عملیات نامعتبر است." }, 400);
      r = await decideTopup(env, Number(body.id), action === "approve", a.user.id);
    } else {
      const o = await getOrder(env, String(body?.id || ""));
      if (!o) return J({ ok: false, error: "سفارش پیدا نشد." }, 404);
      if (action === "approve" || action === "reject") r = await webOrderAction(env, o, action);
      else if (action === "deliver") r = await webOrderAction(env, o, "deliver", String(body.link || ""));
      else return J({ ok: false, error: "عملیات نامعتبر است." }, 400);
    }
    if (r && r.error) return J({ ok: false, error: r.error }, 400);
    return J({ ok: true });
  }

  if (path === "/api/admin/verify" && m === "GET") {
    const a = await apiAdminAuth(request, env, "verify");
    if (a.err) return J({ ok: false, error: a.err.error }, a.err.status);
    const { results } = await env.DB.prepare("SELECT user_id, full_name, username, phone, pay_card, card_owner FROM users WHERE verify_status = 'pending' ORDER BY created_at DESC LIMIT 30").all();
    return J({ ok: true, items: results.map((u) => ({ user_id: u.user_id, name: u.full_name || "", username: u.username || "", phone: u.phone || "", pay_card: u.pay_card || "", card_owner: u.card_owner || "" })) });
  }

  if (path === "/api/admin/verify" && m === "POST") {
    const a = await apiAdminAuth(request, env, "verify");
    if (a.err) return J({ ok: false, error: a.err.error }, a.err.status);
    const body = await parse();
    const uid = toInt(body?.id);
    const ok = body?.action === "ok";
    if (!ok && body?.action !== "no") return J({ ok: false, error: "عملیات نامعتبر است." }, 400);
    const u = uid && (await db(env, "SELECT user_id, verify_status, verify_ticket FROM users WHERE user_id = ?", uid).first());
    if (!u || u.verify_status !== "pending") return J({ ok: false, error: "این درخواست در انتظار نیست." }, 400);
    await db(env, "UPDATE users SET verified = ?, verify_status = ? WHERE user_id = ? AND verify_status = 'pending'", ok ? 1 : 0, ok ? "approved" : "rejected", uid).run();
    if (u.verify_ticket) {
      await db(env, "INSERT INTO ticket_messages (ticket_id, sender, text, created_at) VALUES (?, 'admin', ?, ?)", u.verify_ticket, ok ? "✅ هویت تأیید شد." : "❌ هویت تأیید نشد.", now()).run();
      await db(env, "UPDATE tickets SET status = 'answered', updated_at = ? WHERE ticket_id = ?", now(), u.verify_ticket).run();
    }
    await send(env, uid, ok
      ? "✅ احراز هویت تأیید شد. حالا شماره کارت نمایش داده می‌شود."
      : "❌ احراز هویت تأیید نشد. اگر اشتباه شده، با پشتیبانی تماس بگیر.").catch(() => {});
    return J({ ok: true });
  }

  if (path === "/api/admin/reps" && (m === "GET" || m === "POST")) {
    const a = await apiAdminAuth(request, env, "reps");
    if (a.err) return J({ ok: false, error: a.err.error }, a.err.status);
    if (m === "GET") return J({ ok: true, ...(await repAdminData(env)) });
    const r = await repAdminAction(env, a.user.id, (await parse()) || {});
    return J(r, r.ok ? 200 : 400);
  }

  return null;
}

async function userFromInitData(header, env) {
  const raw = String(header || "").replace(/^tma\s+/i, "");
  if (!raw || raw.length > 4096) return null;
  const params = new URLSearchParams(raw);
  const hash = params.get("hash");
  if (!hash) return null;
  params.delete("hash");
  const check = [...params.entries()].map(([k, v]) => `${k}=${v}`).sort().join("\n");
  const enc = new TextEncoder();
  const hmac = async (key, msg) =>
    crypto.subtle.sign("HMAC", await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]), enc.encode(msg));
  const secret = await hmac(enc.encode("WebAppData"), env.BOT_TOKEN);
  const sig = new Uint8Array(await hmac(secret, check));
  const hex = [...sig].map((b) => b.toString(16).padStart(2, "0")).join("");
  if (!safeEqual(hex, hash)) return null;
  const authDate = Number(params.get("auth_date"));
  const age = Date.now() / 1000 - authDate;
  if (!authDate || age > 86400 || age < -300) return null;
  try {
    const u = JSON.parse(params.get("user"));
    if (!(u && Number.isSafeInteger(u.id) && !u.is_bot)) return null;
    const b = await env.DB.prepare("SELECT banned FROM users WHERE user_id = ?").bind(u.id).first().catch(() => null);
    return b && b.banned ? null : u;
  } catch {
    return null;
  }
}

// ---------- مسیریابی ----------

async function handleUpdate(u, env) {
  await ensureSchema(env);
  await refreshRepIds(env).catch(() => {});
  await refreshMenuOff(env).catch(() => {});
  if (Number.isSafeInteger(u?.update_id)) {
    const dedup = await db(
      env,
      "INSERT OR IGNORE INTO processed_updates (update_id, created_at) VALUES (?, ?)",
      u.update_id,
      Math.floor(Date.now() / 1000)
    ).run();
    if (!dedup.meta?.changes) return;
  }
  const from = u.callback_query?.from || u.message?.from;
  if (!from || from.is_bot) return;
  const bl = await db(env, "SELECT banned FROM users WHERE user_id = ?", from.id).first();
  if (bl && bl.banned && !isAdmin(env, from.id)) {
    if (u.callback_query) return answer(env, u.callback_query, "دسترسی تو مسدود شده است.", true);
    return send(env, from.id, "⛔ دسترسی تو به ربات مسدود شده است.");
  }
  if (!isAdmin(env, from.id) && (await limited(env, `upd:${from.id}`, 45, 60))) {
    if (u.callback_query) await answer(env, u.callback_query, "کمی صبر کن و دوباره امتحان کن.");
    return;
  }
  if (u.callback_query) return onCallback(u.callback_query, env);
  const m = u.message;
  if (!m || m.chat?.type !== "private") return;
  if (m.contact) return onContact(m, env);
  if (m.web_app_data) return onOrder(m, env);
  if (isAdmin(env, m.from.id)) {
    const st = await getState(env, m.from.id);
    if (st && st.kind === "bcnew" && !(m.text && m.text.trim().startsWith("/"))) {
      return broadcastCapture(env, m);
    }
  }
  if (m.photo || m.document) return onReceipt(m, env);
  if (m.text) return onText(m, env);
}

async function onText(m, env) {
  const id = m.from.id;
  const admin = isAdmin(env, id);
  const text = m.text.trim().slice(0, 2000);
  const [cmdRaw, ...args] = text.split(/\s+/);
  const cmd = cmdRaw.split("@")[0].toLowerCase();
  const isCmd = text.startsWith("/");

  if (cmd === "/start") {
    await clearState(env, id);
    const known = await db(env, "SELECT 1 FROM users WHERE user_id = ?", id).first();
    if (args[0] && !known) {
      await touchUser(env, m.from);
      await trackReferral(env, m.from, args[0]);
    }
    await touchUser(env, m.from);
    if (!(await requireChannelMember(env, id))) return;
    return sendStart(env, id);
  }

  if (!admin && !(await requireChannelMember(env, id))) return;

  if (cmd === "/cancel") {
    await clearState(env, id);
    return send(env, id, "عملیات لغو شد.", { reply_markup: mainMenu(env, admin, id) });
  }

  if (!isCmd) {
    const st = await getState(env, id);
    if (st) return onState(env, m, st, text);
  } else {
    await clearState(env, id);
  }

  if (cmd === "/menu") return send(env, id, WELCOME, { reply_markup: mainMenu(env, admin, id) });
  if (cmd === "/help") return send(env, id, admin ? ADMIN_HELP : USER_HELP);
  if (cmd === "/orders" || text === "📦 سفارش‌های من") return myOrders(env, id);
  if (cmd === "/wallet") return sendWallet(env, m.from);

  if (admin) {
    if (cmd === "/admin") return sendAdminPanel(env, id);
    if (cmd === "/queue") return sendQueue(env, id);
    if (cmd === "/tickets") return sendTicketQueue(env, id);
    if (cmd === "/broadcast") return startBroadcast(env, id);
    if (cmd === "/plans") return showPlans(env, id);
    if (cmd === "/addplan") return addPlan(env, id, args);
    if (cmd === "/editplan") return editPlan(env, id, args);
    if (cmd === "/cats") return send(env, id, await catsText(env));
    if (cmd === "/badge") return badgeCmd(env, id, args);
    if (cmd === "/superadmin") return superAdminMenu(env, id);
    if (cmd === "/setref") return quickSetRef(env, id, args.join(" "));
  }

  return send(env, id, "از دکمه‌های منو استفاده کن 👇", { reply_markup: mainMenu(env, admin, id) });
}

async function onState(env, m, st, text) {
  const id = m.from.id;
  const admin = isAdmin(env, id);
  if (st.kind === "link" && admin) return deliverLink(env, id, st.payload, text);
  if (st.kind === "uadd" && admin) return userAddSvcText(env, id, st.payload, text);
  if (st.kind === "sasearch" && id === superAdminId(env)) {
    const q = String(text || "").trim().slice(0, 60);
    await setState(env, id, "saq", q);
    const v = await superListView(env, 0, q);
    return send(env, id, v.text, { reply_markup: v.kb });
  }
  if (st.kind === "saq") return send(env, id, "از دکمه‌های لیست استفاده کن، یا /cancel بزن.");
  if (st.kind === "vcard") return onVerifyCard(env, m.from, st.payload, text);
  if (st.kind === "vowner") return onVerifyOwner(env, m.from, st.payload, text);
  if (st.kind === "set" && admin) return applySetting(env, id, st.payload, text);
  if (st.kind === "cp") return applyCouponText(env, m.from, st.payload, text);
  if (st.kind === "tu") return topupAmount(env, m.from, text);
  if (st.kind === "sv") return svcSearch(env, m.from, text);
  if (st.kind === "tknew") return ticketCreateFromText(env, m.from, text);
  if (st.kind === "tkreply") return ticketReplyFromText(env, m.from, st.payload, text, false);
  if (st.kind === "tkadm" && admin) return ticketReplyFromText(env, m.from, st.payload, text, true);
  if (st.kind === "repform") return repFormText(env, m, st, text);
  if (st.kind === "repadm" && id === superAdminId(env)) return repAdminText(env, m, st, text);
  if (st.kind === "tx") return cryptoTxid(env, m.from, st.payload, text);
  await clearState(env, id);
  return send(env, id, "از دکمه‌های منو استفاده کن 👇", { reply_markup: mainMenu(env, admin, id) });
}

// ---------- کد تخفیف ----------
// سقف تعداد کل + یک‌بار برای هر اکانت. سفارش لغو/منقضی/ردشده ظرفیت را آزاد می‌کند و کاربر می‌تواند دوباره از کد استفاده کند.
const normCoupon = (s) => toEn(String(s ?? "")).trim().toUpperCase().slice(0, 20);

async function couponUsage(env, code, userId) {
  const live = "o.status NOT IN ('cancelled','expired','rejected')";
  const [all, mine] = await Promise.all([
    db(env, `SELECT COUNT(*) AS n FROM coupon_uses cu JOIN orders o ON o.order_id = cu.order_id WHERE cu.code = ? AND ${live}`, code).first(),
    db(env, `SELECT COUNT(*) AS n FROM coupon_uses cu JOIN orders o ON o.order_id = cu.order_id WHERE cu.code = ? AND cu.user_id = ? AND ${live}`, code, userId).first(),
  ]);
  return { all: all.n, mine: mine.n };
}

const isCouponExpired = (c) => {
  if (!c || !c.expires_at) return false;
  const s = String(c.expires_at).trim();
  const iso = (s.includes("T") ? s : s.replace(" ", "T")) + (s.endsWith("Z") ? "" : "Z");
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms <= Date.now() : s <= now();
};

async function validateCoupon(env, userId, raw, price, planId = null) {
  const code = normCoupon(raw);
  if (!/^[A-Z0-9_-]{2,20}$/.test(code)) return { error: "کد تخفیف نامعتبر است." };
  const c = await db(env, "SELECT * FROM coupons WHERE code = ?", code).first();
  if (!c || !c.active) return { error: "این کد تخفیف معتبر نیست." };
  if (isCouponExpired(c)) {
    await db(env, "UPDATE coupons SET active = 0 WHERE id = ? AND active = 1", c.id).run().catch(() => {});
    return { error: "مهلت این کد تخفیف تمام شده است." };
  }
  if (c.plan_id && Number(c.plan_id) !== Number(planId)) {
    const p = await db(env, "SELECT p.gb, p.days, p.unlimited, cat.name AS cat_name FROM plans p LEFT JOIN categories cat ON cat.key = p.category WHERE p.plan_id = ?", c.plan_id).first();
    const pName = p ? `${p.cat_name ? p.cat_name + " · " : ""}${planTitle(p)}` : `#${c.plan_id}`;
    return { error: `این کد تخفیف فقط برای بسته‌ی «${pName}» معتبر است.` };
  }
  const u = await couponUsage(env, code, userId);
  if (c.max_uses > 0 && u.all >= c.max_uses) return { error: "ظرفیت استفاده از این کد تمام شده است." };
  const perUser = c.max_per_user === null || c.max_per_user === undefined ? 1 : Number(c.max_per_user);
  if (perUser > 0 && u.mine >= perUser) {
    return { error: perUser === 1 ? "قبلاً از این کد استفاده کرده‌ای." : `حداکثر ${fa(perUser)} بار می‌توانی از این کد استفاده کنی.` };
  }
  const d = c.kind === "percent" ? Math.floor((price * c.value) / 100) : c.value;
  const final = Math.max(price - d, Math.min(price, 1000));
  return { coupon: c, code, discount: price - final, final };
}

async function applyCouponText(env, from, planIdRaw, text) {
  const id = from.id;
  const plan = await db(env, "SELECT * FROM plans WHERE plan_id = ? AND active = 1", toInt(planIdRaw)).first();
  if (!plan) { await clearState(env, id); return send(env, id, "این بسته دیگر موجود نیست."); }
  const c = await validateCoupon(env, id, text, plan.price, plan.plan_id);
  if (c.error) {
    return send(env, id, `${c.error}\nکد دیگری بفرست یا بدون کد ادامه بده.`, {
      reply_markup: { inline_keyboard: [[{ text: "✅ ادامه بدون کد", callback_data: `order:${plan.plan_id}` }]] },
    });
  }
  await clearState(env, id);
  return send(env, id,
    `🏷 کد تخفیف اعمال شد.\n\n💰 قیمت: ${toman(plan.price)}\n🎉 تخفیف: ${toman(c.discount)}\n✅ مبلغ نهایی: ${toman(c.final)}`,
    { reply_markup: { inline_keyboard: [[{ text: "✅ ثبت سفارش با این کد", callback_data: `order:${plan.plan_id}:${c.code}` }]] } });
}

// ---------- سفارش مشتری ----------

async function expireOldOrders(env, hours) {
  const cutoff = new Date(Date.now() - Math.max(1, hours) * 3600e3).toISOString().slice(0, 19);
  await db(env, "UPDATE orders SET status = 'expired' WHERE status = 'awaiting_receipt' AND created_at < ?", cutoff).run();
  await db(env, "UPDATE topups SET status = 'expired' WHERE status = 'awaiting_receipt' AND created_at < ?", cutoff).run();
}

const randomCode = () => String((crypto.getRandomValues(new Uint32Array(1))[0] % 90000000) + 10000000);

async function createOrder(env, from, planIdRaw, couponRaw, payWallet, opts = {}) {
  const s = await getSettings(env);
  await touchUser(env, from);
  if (!opts.skipRate && (await limited(env, `order:${from.id}`, 6, 60))) return { error: "درخواست‌ها زیاد است. کمی صبر کن." };

  const planId = toInt(planIdRaw);
  const plan = planId && (await db(env, "SELECT * FROM plans WHERE plan_id = ? AND active = 1", planId).first());
  const cat = plan && (await getCategory(env, plan.category));
  if (!plan || !cat || !cat.active) return { error: "بسته‌ی انتخاب‌شده معتبر نیست یا دیگر فعال نیست." };

  await expireOldOrders(env, Number(s.order_expiry_h));

  let finalPrice = plan.price, couponCode = null, discount = 0, repDiscount = 0;
  const rep = await getRep(env, from.id);
  if (rep) {
    if ((await repCapUsed(env, from.id)) >= rep.daily_limit) return { error: "سقف خرید روزانه نمایندگی شما تمام شده است" };
    if (rep.discount > 0) { finalPrice = repUnitPrice(plan, rep); discount = plan.price - finalPrice; repDiscount = rep.discount; }
  } else if (couponRaw && String(couponRaw).trim()) {
    const c = await validateCoupon(env, from.id, couponRaw, plan.price, plan.plan_id);
    if (c.error) return { error: c.error };
    finalPrice = c.final; discount = c.discount; couponCode = c.code;
  }

  const maxOpen = Math.max(1, Number(s.max_open));
  const name = `${cat.name} · ${planTitle(plan)}`;
  const details = `${planShort(plan)} · ${catLabel(cat)}`;
  const price = toman(finalPrice);
  const fullName = [from.first_name, from.last_name].filter(Boolean).join(" ").slice(0, 100);

  let orderId = null;
  for (let i = 0; i < 4 && !orderId; i++) {
    const code = randomCode();
    try {
      const r = await db(env,
        `INSERT INTO orders (order_id, user_id, username, full_name, plan_id, plan_name, plan_details, price, price_amount, coupon, status, created_at)
         SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'awaiting_receipt', ?
         WHERE (SELECT COUNT(*) FROM orders WHERE user_id = ? AND status = 'awaiting_receipt') < ?`,
        code, from.id, from.username || null, fullName, plan.plan_id, name, details, price, finalPrice, couponCode, now(), from.id, maxOpen
      ).run();
      if (!r.meta?.changes) return { error: "چند سفارش بدون رسید داری. اول برای سفارش‌های قبلی رسید بفرست یا آن‌ها را لغو کن." };
      orderId = code;
    } catch (e) {
      if (!/UNIQUE|constraint/i.test(String(e))) throw e;
    }
  }
  if (!orderId) return { error: "ثبت سفارش ناموفق بود. دوباره امتحان کن." };

  if (couponCode) {
    await db(env, "INSERT OR IGNORE INTO coupon_uses (order_id, code, user_id, discount, created_at) VALUES (?, ?, ?, ?, ?)",
      orderId, couponCode, from.id, discount, now()).run();
  }

  // پرداخت مستقیم از کیف پول (مثلاً از مینی‌اپ)
  if (payWallet) {
    const p = await payOrderWithWallet(env, from, orderId, opts);
    if (!p.ok) {
      await db(env, "UPDATE orders SET status = 'cancelled' WHERE order_id = ? AND status = 'awaiting_receipt'", orderId).run();
      return { error: p.error };
    }
    return { orderId, name, price, paid: true, delivered: p.delivered, finalPrice, discount, repDiscount };
  }

  const me = await db(env, "SELECT balance FROM users WHERE user_id = ?", from.id).first();
  const bal = me?.balance || 0;
  const rows = [];
  if (bal >= finalPrice) rows.push([{ text: `💰 پرداخت از کیف پول (موجودی ${toman(bal)})`, callback_data: `my:wp:${orderId}` }]);
  else rows.push([{ text: "➕ شارژ کیف پول", callback_data: "wallet:topup" }]);
  rows.push([{ text: "🪙 پرداخت ارزی (ترون / تتر / گرام)", callback_data: `crypto:${orderId}` }]);
  rows.push([{ text: "❌ لغو این سفارش", callback_data: `my:cx:${orderId}` }]);

  await send(env, from.id,
    "✅ سفارش ثبت شد.\n\n" +
    `🔢 کد پیگیری: ${orderId}\n📦 بسته: ${name}\n` +
    (discount ? (repDiscount ? `👑 تخفیف نمایندگی ${fa(repDiscount)}٪: ${toman(discount)}\n` : `🏷 کد تخفیف ${couponCode}: ${toman(discount)} تخفیف\n`) : "") +
    `💰 مبلغ: ${price}\n` +
    (await cardBlock(env, from.id)) +
    `\nحالا تصویر رسید پرداخت را همین‌جا به‌صورت عکس بفرست.${bal >= finalPrice ? "\nیا با دکمه‌ی زیر از کیف پولت پرداخت کن." : ""}\n⏳ این سفارش تا ${fa(s.order_expiry_h)} ساعت معتبر است.\n\n` +
    "⚠️ ثبت سفارش به‌تنهایی به معنی تأیید پرداخت نیست.",
    { reply_markup: { inline_keyboard: rows } }
  );
  return { orderId, name, price, finalPrice, discount, repDiscount };
}

// ---------- پرداخت با کیف پول ----------

async function payOrderWithWallet(env, from, orderId, opts = {}) {
  const o = await getOrder(env, orderId);
  if (!o || o.user_id !== from.id || o.status !== "awaiting_receipt") return { ok: false, error: "این سفارش قابل پرداخت نیست." };
  const amount = Number(o.price_amount) || 0;
  if (!(amount > 0)) return { ok: false, error: "مبلغ سفارش نامعتبر است." };

  const d = await db(env, "UPDATE users SET balance = balance - ? WHERE user_id = ? AND balance >= ?", amount, from.id, amount).run();
  if (!d.meta?.changes) return { ok: false, error: "موجودی کیف پول کافی نیست." };
  const r = await db(env,
    "UPDATE orders SET status = 'approved', wallet_paid = 1, decided_by = 0, decided_at = ? WHERE order_id = ? AND user_id = ? AND status = 'awaiting_receipt'",
    now(), String(orderId), from.id).run();
  if (!r.meta?.changes) {
    await db(env, "UPDATE users SET balance = balance + ? WHERE user_id = ?", amount, from.id).run();
    return { ok: false, error: "این سفارش دیگر قابل پرداخت نیست." };
  }

  if (!opts.quiet) await send(env, from.id, `✅ سفارش ${orderId} با ${toman(amount)} از کیف پولت پرداخت شد.`);
  const auto = await autoDeliver(env, orderId);
  if (!auto) {
    if (!opts.quiet) await send(env, from.id, "⏳ لینک سرویس به‌زودی توسط مدیریت برایت ارسال می‌شود.");
    const fresh = await getOrder(env, orderId);
    await Promise.all(adminIds(env).map((a) => send(env, a,
      `💰 سفارش با کیف پول پرداخت شد و تحویل خودکار انجام نشد (انبار خالی یا خطای پنل)؛ لینک را دستی بفرست.\n\n${orderCaption(fresh)}`,
      { reply_markup: { inline_keyboard: [[{ text: "📨 ارسال لینک ساب", callback_data: `ord:link:${orderId}` }]] } })));
  }
  return { ok: true, delivered: auto };
}

async function refundWallet(env, o) {
  if (!o.wallet_paid) return;
  const amount = Number(o.price_amount) || 0;
  if (amount > 0) await db(env, "UPDATE users SET balance = balance + ? WHERE user_id = ?", amount, o.user_id).run();
  await db(env, "UPDATE orders SET wallet_paid = 0 WHERE order_id = ?", String(o.order_id)).run();
  await send(env, o.user_id, `💰 ${toman(amount)} بابت سفارش ${o.order_id} به کیف پولت برگشت.`);
}

// ---------- تحویل خودکار از انبار ----------

// ---------- تحویل خودکار ----------
// حالت‌ها: stock = فقط مخزن | panel = فقط پنل | both = اول پنل؛ اگر نشد، ادمین تصمیم می‌گیرد (از مخزن یا لینک دستی)
function panelSubLink(p, u) {
  let link = String(u?.subscription_url || u?.subscription || "");
  if (link.startsWith("/")) link = p.base_url.replace(/\/+$/, "") + link;
  return link;
}

// خروجی: { ok, reason, silent }
async function deliverFromPanel(env, o, plan) {
  const p = await db(env, "SELECT * FROM panels WHERE id = ? AND active = 1", plan.panel_id).first();
  const groups = (() => { try { return JSON.parse(plan.panel_groups || "[]").map(Number).filter(Number.isInteger); } catch { return []; } })();
  if (!p) return { ok: false, reason: "پنل این بسته پیدا نشد یا غیرفعال است." };
  if (!groups.length) return { ok: false, reason: "هیچ گروهی برای این بسته انتخاب نشده است." };
  let c;
  try { c = await panelCreds(env, p); }
  catch { return { ok: false, reason: "رمز این پنل قابل خواندن نیست؛ پنل را در پنل وب ویرایش و رمز را دوباره وارد کن." }; }
  const uname = ("u" + o.user_id + "_" + String(o.order_id)).replace(/[^a-zA-Z0-9_]/g, "").slice(0, 32);
  let link = "", reason = "";
  const limitGb = plan.unlimited ? (Number(plan.fair_gb) > 0 ? Number(plan.fair_gb) : 0) : Number(plan.gb || 0);
  try {
    const u = await pgFetch(c, "POST", "/api/user", {
      username: uname,
      status: "active",
      group_ids: groups,
      data_limit: limitGb > 0 ? Math.round(limitGb * 1073741824) : null,
      expire: plan.days > 0 ? Math.floor(Date.now() / 1000) + plan.days * 86400 : null,
    });
    link = panelSubLink(p, u);
  } catch (e) {
    reason = String((e && e.message) || e);
    // اگر کاربر از تلاش قبلی همین سفارش ساخته شده، همان را پیدا کن تا لینک گم نشود
    try { link = panelSubLink(p, await pgFetch(c, "GET", "/api/user/" + encodeURIComponent(uname))); } catch { link = ""; }
  }
  if (!link) {
    console.error("panel deliver failed:", reason);
    return { ok: false, reason: reason || "لینک اشتراک از پنل برنگشت." };
  }
  const ts = now();
  const r = await db(env,
    `UPDATE orders SET status = 'delivered', subscription_link = ?, delivered_at = ?, ${EXP_SQL} WHERE order_id = ? AND status = 'approved'`,
    link, ts, ts, String(o.order_id)).run();
  if (!r.meta?.changes) return { ok: false, silent: true, reason: "سفارش دیگر در وضعیت تأیید نیست." };
  await sendDelivery(env, o, link);
  try { await creditReferral(env, o); } catch (e) { console.error("credit failed:", (e && e.stack) || e); }
  return { ok: true };
}

// به ادمین خبر بده؛ اگر withStock باشد دکمه‌ی «از مخزن بده» هم نشان داده می‌شود
async function notifyPanelFail(env, o, reason, withStock) {
  const oid = String(o.order_id);
  const text = `⚠️ تحویل از پنل برای سفارش ${oid} انجام نشد.\nدلیل: ${reason}\n` +
    (withStock ? "اگر می‌خواهی از مخزن تحویل بدهی، دکمه‌ی «📦 از مخزن بده» را بزن؛ وگرنه لینک را دستی بفرست." : "لینک را دستی بفرست یا پنل و گروه‌های این بسته را در پنل وب بررسی کن.");
  const rows = [];
  if (withStock) rows.push([{ text: "📦 از مخزن بده", callback_data: `ord:stock:${oid}` }]);
  rows.push([{ text: "📨 ارسال لینک دستی", callback_data: `ord:link:${oid}` }]);
  await Promise.all(adminIds(env).map(async (a) => { try { await send(env, a, text, { reply_markup: { inline_keyboard: rows } }); } catch {} }));
}

// تحویل از انبار لینک (فقط وقتی سفارش تأیید شده است)
async function deliverFromStock(env, o) {
  const oid = String(o.order_id);
  const ts = now();
  const st = await db(env,
    `UPDATE stock SET status = 'sold', order_id = ?, user_id = ?, sold_at = ?
     WHERE id = (SELECT id FROM stock WHERE plan_id = ? AND status = 'free' ORDER BY id LIMIT 1) AND status = 'free'
     RETURNING id, link`,
    oid, o.user_id, ts, o.plan_id).first();
  if (!st) return false;

  const r = await db(env,
    `UPDATE orders SET status = 'delivered', subscription_link = ?, delivered_at = ?, ${EXP_SQL} WHERE order_id = ? AND status = 'approved'`,
    st.link, ts, ts, oid).run();
  if (!r.meta?.changes) {
    await db(env, "UPDATE stock SET status = 'free', order_id = NULL, user_id = NULL, sold_at = NULL WHERE id = ?", st.id).run();
    return false;
  }
  await sendDelivery(env, o, st.link);
  try { await creditReferral(env, o); } catch (e) { console.error("credit failed:", (e && e.stack) || e); }

  const left = await db(env, "SELECT COUNT(*) AS n FROM stock WHERE plan_id = ? AND status = 'free'", o.plan_id).first();
  if (left.n === 0) {
    await Promise.all(adminIds(env).map((a) => send(env, a, `⚠️ موجودی انبار بسته‌ی «${o.plan_name}» تمام شد. لینک جدید به انبار اضافه کن.`)));
  } else if (o.wallet_paid) {
    await Promise.all(adminIds(env).map((a) => send(env, a, `✅ سفارش ${oid} (پرداخت با کیف پول) خودکار تحویل داده شد. موجودی باقی‌مانده: ${fa(left.n)}`)));
  }
  return true;
}

// تحویل از مخزن به دستور ادمین (مثلاً بعد از شکست پنل در حالت «هر دو»)
async function deliverFromStockFor(env, oid) {
  const o = await getOrder(env, oid);
  if (!o || !o.plan_id || o.status !== "approved") return false;
  return deliverFromStock(env, o);
}

async function autoDeliver(env, oid) {
  const o = await getOrder(env, oid);
  if (!o || !o.plan_id || o.status !== "approved") return false;
  const plan = await db(env, "SELECT * FROM plans WHERE plan_id = ?", o.plan_id).first();
  if (plan && (plan.delivery === "panel" || plan.delivery === "both")) {
    const r = await deliverFromPanel(env, o, plan);
    if (r.ok) return true;
    if (!r.silent) await notifyPanelFail(env, o, r.reason, plan.delivery === "both");
    return false;
  }
  return deliverFromStock(env, o);
}

// مسیر قدیمی (sendData)
async function onOrder(m, env) {
  const id = m.from.id;
  if (!isAdmin(env, id) && !(await requireChannelMember(env, id))) return;
  let data;
  try { data = JSON.parse(String(m.web_app_data.data).slice(0, 2000)); } catch { return send(env, id, "اطلاعات سفارش معتبر نیست."); }
  const r = await createOrder(env, m.from, data && data.plan_id);
  if (r.error) return send(env, id, r.error);
}

async function onReceipt(m, env) {
  const id = m.from.id;
  if (!isAdmin(env, id) && !(await requireChannelMember(env, id))) return;
  const file = m.photo
    ? m.photo[m.photo.length - 1]
    : m.document?.mime_type?.startsWith("image/") ? m.document : null;
  if (!file) return send(env, id, "لطفاً رسید را به‌صورت عکس بفرست.");
  if (file.file_size && file.file_size > 10 * 1024 * 1024) return send(env, id, "حجم عکس زیاد است. عکس کم‌حجم‌تری بفرست.");
  if (await limited(env, `rcpt:${id}`, 10, 3600)) return send(env, id, "تعداد ارسال رسید زیاد است. کمی بعد دوباره امتحان کن.");

  const s = await getSettings(env);
  await expireOldOrders(env, Number(s.order_expiry_h));
  const { results: open } = await db(env,
    "SELECT * FROM orders WHERE user_id = ? AND status = 'awaiting_receipt' ORDER BY created_at DESC LIMIT 10", id).all();
  const { results: tops } = await db(env,
    "SELECT * FROM topups WHERE user_id = ? AND status = 'awaiting_receipt' ORDER BY created_at DESC LIMIT 5", id).all();
  if (!open.length && !tops.length) return send(env, id, "سفارش یا شارژ فعالی نداری (یا مهلتش تمام شده). اول یک سفارش ثبت کن یا از کیف پول شارژ بزن.", { reply_markup: mainMenu(env, isAdmin(env, id), id) });

  const info = { kind: m.photo ? "photo" : "doc", id: file.file_id, uid: file.file_unique_id };

  const codeInCaption = toEn(m.caption || "").match(/\d{8}/)?.[0];
  const byCode = codeInCaption && open.find((o) => String(o.order_id) === codeInCaption);
  if (byCode) return attachReceipt(env, m.from, byCode.order_id, info);
  if (open.length + tops.length === 1) {
    return open.length ? attachReceipt(env, m.from, open[0].order_id, info) : attachTopupReceipt(env, m.from, tops[0].id, info);
  }

  await setState(env, id, "rc", JSON.stringify(info));
  const rows = [
    ...open.slice(0, 5).map((o) => [{ text: `${o.plan_name} · ${o.price} · ${o.order_id}`, callback_data: `rc:${o.order_id}` }]),
    ...tops.slice(0, 3).map((t) => [{ text: `🔋 شارژ کیف پول · ${toman(t.amount)}`, callback_data: `rc:t${t.id}` }]),
  ];
  return send(env, id, "این رسید برای کدام مورد است؟", { reply_markup: { inline_keyboard: rows } });
}

async function attachReceipt(env, from, orderId, info) {
  const id = from.id;
  let changed = 0;
  try {
    const r = await db(env,
      "UPDATE orders SET receipt_uid = ?, receipt_fid = ?, status = 'pending' WHERE order_id = ? AND user_id = ? AND status = 'awaiting_receipt'",
      info.uid, info.id, String(orderId), id).run();
    changed = r.meta?.changes || 0;
  } catch (e) {
    if (/UNIQUE|constraint/i.test(String(e))) return send(env, id, "این رسید قبلاً برای یک سفارش ثبت شده است. رسید جدید بفرست.");
    throw e;
  }
  if (!changed) return send(env, id, "این سفارش دیگر در انتظار رسید نیست.");
  const dup = await db(env, "SELECT COUNT(*) AS n FROM orders WHERE receipt_uid = ?", info.uid).first();
  if (dup.n > 1) {
    await db(env, "UPDATE orders SET receipt_uid = NULL, receipt_fid = NULL, status = 'awaiting_receipt' WHERE order_id = ?", String(orderId)).run();
    return send(env, id, "این رسید قبلاً برای یک سفارش ثبت شده است. رسید جدید بفرست.");
  }

  const order = await getOrder(env, orderId);
  const kb = { inline_keyboard: [[
    { text: "✅ تأیید پرداخت", callback_data: `ord:ok:${order.order_id}` },
    { text: "❌ رد", callback_data: `ord:no:${order.order_id}` },
  ]] };
  const admins = adminIds(env);
  const cardTxt = await payCardText(env, id);
  await Promise.all(admins.map((admin) =>
    info.kind === "photo"
      ? tg(env, "sendPhoto", { chat_id: admin, photo: info.id, caption: orderCaption(order) + cardTxt, reply_markup: kb })
      : tg(env, "sendDocument", { chat_id: admin, document: info.id, caption: orderCaption(order) + cardTxt, reply_markup: kb })
  ));
  return send(env, id, `✅ رسید سفارش ${order.order_id} دریافت شد و برای بررسی ارسال شد. بعد از تأیید، لینک سرویس برایت فرستاده می‌شود.`);
}

// ---------- سرویس‌های من: اول لیست، بعد جزئیات ----------
const SVC_PAGE = 5;
const SVC_WHERE = "user_id = ? AND hidden = 0 AND status IN ('delivered','approved','pending','awaiting_receipt')";
const svcName = (o) => `AS-${String(o.order_id).slice(-5)}`;

// تاریخ شمسی به شکل 1404-12-03 17:24
function jdt(s) {
  if (!s) return "—";
  const d = new Date(String(s).replace(" ", "T") + "Z");
  if (Number.isNaN(d.getTime())) return "—";
  const p = new Intl.DateTimeFormat("en-US-u-ca-persian-nu-latn", {
    timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(d);
  const g = (t) => p.find((x) => x.type === t)?.value || "";
  return `${g("year")}-${g("month")}-${g("day")} ${g("hour")}:${g("minute")}`;
}

// تاریخ انقضا: اگر موقع تحویل ذخیره شده همان، وگرنه از مدت بسته حساب می‌شود
async function orderExpiry(env, o) {
  if (o.expires_at) return o.expires_at;
  if (!o.delivered_at || !o.plan_id) return null;
  const p = await db(env, "SELECT days FROM plans WHERE plan_id = ?", o.plan_id).first();
  return p && p.days > 0 ? new Date(Date.parse(o.delivered_at + "Z") + p.days * 86400e3).toISOString().slice(0, 19) : null;
}

async function svcListView(env, userId, page, rows, title) {
  let list = rows, pages = 1;
  if (!list) {
    const total = (await db(env, `SELECT COUNT(*) AS n FROM orders WHERE ${SVC_WHERE}`, userId).first()).n;
    pages = Math.max(1, Math.ceil(total / SVC_PAGE));
    page = Math.min(Math.max(1, page || 1), pages);
    list = (await db(env, `SELECT * FROM orders WHERE ${SVC_WHERE} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      userId, SVC_PAGE, (page - 1) * SVC_PAGE).all()).results;
  }
  if (!list.length) {
    return {
      text: rows ? "چیزی پیدا نشد." : "هنوز سرویسی نداری.",
      kb: { inline_keyboard: [
        [{ text: rows ? "📋 همه‌ی سرویس‌ها" : "🛍 خرید سرویس", callback_data: rows ? "sv:l:1" : "menu:buy" }],
        [{ text: "↩️ برگرد به منوی اصلی", callback_data: "menu:home" }],
      ] },
    };
  }
  const kb = [];
  for (const o of list) {
    let icon = "⏳";
    if (o.status === "delivered") {
      const exp = await orderExpiry(env, o);
      icon = exp && exp < now() ? "🔴" : "🟢";
    }
    kb.push([{ text: `${icon} ${svcName(o)}`, callback_data: `sv:d:${o.order_id}` }]);
  }
  if (!rows) {
    const nav = [];
    if (page > 1) nav.push({ text: "◀️ قبلی", callback_data: `sv:l:${page - 1}` });
    nav.push({ text: `📄 صفحه ${fa(page)} از ${fa(pages)}`, callback_data: "sv:n" });
    if (page < pages) nav.push({ text: "بعدی ▶️", callback_data: `sv:l:${page + 1}` });
    kb.push(nav);
  } else {
    kb.push([{ text: "📋 همه‌ی سرویس‌ها", callback_data: "sv:l:1" }]);
  }
  if (!rows) kb.push([{ text: "🗑 پاک کردن همه سرویس‌ها از لیست", callback_data: "sv:clearall" }]);
  kb.push([{ text: "🔎 جستجوی کانفیگ", callback_data: "sv:s" }]);
  kb.push([{ text: "↩️ برگرد به منوی اصلی", callback_data: "menu:home" }]);
  return { text: title || "📦 یکی از سرویس هاتو انتخاب کن و مشخصات کاملش رو ببین :", kb: { inline_keyboard: kb } };
}

async function svcDetailView(env, o) {
  const info = (value, label) => [{ text: String(value), callback_data: "sv:n" }, { text: label, callback_data: "sv:n" }];
  const back = [{ text: "↩️ بازگشت به سرویس‌ها", callback_data: "sv:l:1" }];

  if (o.status !== "delivered") {
    const hint = o.status === "awaiting_receipt" ? "\n\n📸 تصویر رسید پرداخت را همین‌جا بفرست."
      : o.status === "pending" ? "\n\n⏳ رسیدت در حال بررسی است."
      : "\n\n⏳ پرداخت تأیید شده؛ لینک سرویس به‌زودی ارسال می‌شود.";
    const rows = [info(o.plan_name || "—", "🚀 نام پلن:"), info(jdt(o.created_at), "⏰ تاریخ ثبت:")];
    if (o.status === "awaiting_receipt") rows.push([{ text: "❌ لغو این سفارش", callback_data: `my:cx:${o.order_id}` }]);
    rows.push(back);
    return {
      text: "<blockquote><b>اطلاعات سفارش</b>\n" +
        `📌 وضعیت: ${esc(STATUS_FA[o.status] || o.status)}\n` +
        `🔢 کد پیگیری: <code>${esc(o.order_id)}</code>\n` +
        `💰 مبلغ: ${esc(o.price)}</blockquote>` + hint,
      kb: { inline_keyboard: rows },
    };
  }

  const link = o.subscription_link || "";
  const isSub = /^https?:\/\//i.test(link);
  const exp = await orderExpiry(env, o);
  const expired = !!exp && exp < now();
  const text =
    "<blockquote><b>اطلاعات سرویس</b>\n" +
    `وضعیت سرویس: ${expired ? "🔴 منقضی شده" : "🟢 فعال"}\n` +
    `🔮 نام سرویس: ${esc(svcName(o))}</blockquote>\n\n` +
    "<blockquote><b>اطلاعات اتصال</b>\n" +
    `🔗 لینک اتصال: ${link && !isSub ? `<code>${esc(link)}</code>` : "—"}\n\n` +
    `📎 لینک سابسکریپشن: ${link && isSub ? `<code>${esc(link)}</code>` : "—"}</blockquote>\n\n` +
    "<i>با لمس کردن هر یک از لینک‌ها، خودکار کپی می‌شود</i>";
  return {
    text,
    kb: { inline_keyboard: [
      info(o.plan_name || "—", "🚀 نام پلن:"),
      info(jdt(o.delivered_at), "⏰ تاریخ خرید:"),
      info(exp ? jdt(exp) : "بدون محدودیت زمانی", "⏰ تاریخ انقضا:"),
      back,
    ] },
  };
}

async function myOrders(env, id) {
  const s = await getSettings(env);
  await expireOldOrders(env, Number(s.order_expiry_h));
  const v = await svcListView(env, id, 1);
  return send(env, id, v.text, { reply_markup: v.kb });
}

async function svcCallback(env, cb, act, arg) {
  const id = cb.from.id;
  const edit = (v, html) => tg(env, "editMessageText", {
    chat_id: cb.message.chat.id, message_id: cb.message.message_id,
    text: v.text, reply_markup: v.kb, ...(html ? { parse_mode: "HTML" } : {}),
  });
  if (act === "n") return answer(env, cb);
  if (act === "s") {
    await setState(env, id, "sv");
    await answer(env, cb);
    return send(env, id, "🔎 نام سرویس (مثلاً anderx-12345)، کد پیگیری یا بخشی از لینک را بفرست.\nبرای انصراف: /cancel");
  }
  if (act === "l") {
    await edit(await svcListView(env, id, toInt(arg) || 1));
    return answer(env, cb);
  }
  if (act === "d") {
    const o = await getOrder(env, arg);
    if (!o || o.user_id !== id || o.hidden) return answer(env, cb, "این سرویس پیدا نشد.", true);
    await edit(await svcDetailView(env, o), true);
    return answer(env, cb);
  }
  if (act === "clearall") {
    await edit({ text: "🗑 همه‌ی سرویس‌ها از لیست پاک شوند؟\nسرویس‌ها قطع نمی‌شوند؛ فقط از لیست «سرویس‌های من» حذف می‌شوند.", kb: { inline_keyboard: [[{ text: "✅ آره، همه رو پاک کن", callback_data: "sv:clearY" }], [{ text: "❌ نه، برگرد", callback_data: "menu:orders" }]] } });
    return answer(env, cb);
  }
  if (act === "clearY") {
    const r = await db(env, "UPDATE orders SET hidden = 1 WHERE user_id = ? AND hidden = 0", id).run();
    await answer(env, cb, "همه‌ی سرویس‌ها از لیست پاک شد.");
    return send(env, id, "🗑 همه‌ی سرویس‌ها از لیست پاک شد.", { reply_markup: mainMenu(env, isAdmin(env, id), id) });
  }
  return answer(env, cb, "درخواست نامعتبر است.", true);
}

async function svcSearch(env, from, text) {
  const id = from.id;
  await clearState(env, id);
  const term = toEn(text).trim().replace(/^anderx-/i, "").slice(0, 60);
  if (!term) return send(env, id, "عبارت جستجو خالی است.");
  const like = likeEsc(term);
  const { results } = await db(env,
    `SELECT * FROM orders WHERE ${SVC_WHERE} AND (order_id LIKE ? ESCAPE '\\' OR plan_name LIKE ? ESCAPE '\\' OR subscription_link LIKE ? ESCAPE '\\') ORDER BY created_at DESC LIMIT 10`,
    id, like, like, like).all();
  const v = await svcListView(env, id, 1, results, "🔎 نتیجه‌ی جستجو. یکی را انتخاب کن:");
  return send(env, id, v.text, { reply_markup: v.kb });
}

// ---------- کیف پول ----------

async function sendWallet(env, from) {
  await touchUser(env, from);
  const s = await getSettings(env);
  const [me, invited, bought] = await Promise.all([
    db(env, "SELECT balance, earned FROM users WHERE user_id = ?", from.id).first(),
    db(env, "SELECT COUNT(*) AS n FROM referrals WHERE referrer_id = ?", from.id).first(),
    db(env, "SELECT COUNT(*) AS n FROM ref_earnings WHERE referrer_id = ?", from.id).first(),
  ]);
  const text =
    "💰 کیف پول\n\n" +
    `موجودی: ${toman(me.balance)}\n` +
    `مجموع پورسانت دریافتی: ${toman(me.earned)}\n` +
    `👥 دعوت‌شده‌ها: ${fa(invited.n)}\n🛒 خریدهای دوستان: ${fa(bought.n)}\n\n` +
    `🎁 ${rewardText(s)}\n\n` +
    "🛒 موجودی کیف پول فقط برای خرید سرویس است و قابل برداشت نیست.\n" +
    "➕ می‌توانی آن را کارت‌به‌کارت شارژ کنی و برای خریدهای بعدی خرج کنی. اگر موجودی کم بود، مبلغ سفارش را کارت‌به‌کارت پرداخت کن.";
  const rows = [
    [{ text: "➕ شارژ کیف پول", callback_data: "wallet:topup" }],
    [{ text: "🛍 خرید سرویس", callback_data: "menu:buy" }],
    [{ text: "🎁 لینک دعوت من", callback_data: "menu:invite" }],
  ];
  return send(env, from.id, text, { reply_markup: { inline_keyboard: rows } });
}

// ---------- کالبک‌ها ----------

function editAny(env, cb, text, reply_markup) {
  const hasMedia = cb.message.photo || cb.message.document;
  return tg(env, hasMedia ? "editMessageCaption" : "editMessageText", {
    chat_id: cb.message.chat.id,
    message_id: cb.message.message_id,
    ...(hasMedia ? { caption: text.slice(0, 1000) } : { text: text.slice(0, 4000) }),
    reply_markup,
  });
}

async function onCallback(cb, env) {
  const key = MENU_CB_KEY[String(cb.data || "")];
  if (key && (await menuKeyOff(env, key))) return answer(env, cb, "این بخش فعلاً غیرفعال است.", true);
  const r = await onCallbackInner(cb, env);
  await admSyncCb(cb, env, String(cb.data || "").slice(0, 64)).catch((e) => console.error("adm sync failed:", String(e)));
  return r;
}
async function onCallbackInner(cb, env) {
  const id = cb.from.id;
  const data = String(cb.data || "").slice(0, 64);
  if (!cb.message) return answer(env, cb);
  if (data === "gate:check") return onGateCheck(cb, env);
  if (data === "menu:appcode") return handleAppCodeRequest(env, cb);
  if (/^(menu|cat|buy|order|my|rc|wallet|cp|sv|tk|crypto|cc):/.test(data)) {
    if (data !== "menu:admin" && !isAdmin(env, id)) {
      if (!(await requireChannelMember(env, id, cb))) return;
    }
    return onMenuCallback(cb, env, data);
  }
  if (data.startsWith("ua:")) return userPanelCb(cb, env, data);
  if (data.startsWith("sa:")) return superCallback(cb, env, data);
  if (data.startsWith("radm:")) return repAdminCallback(cb, env, data);
  if (data.startsWith("rep:")) {
    if (!isAdmin(env, id) && !(await requireChannelMember(env, id, cb))) return;
    return repCallback(cb, env, data);
  }
  if (!isAdmin(env, id)) return answer(env, cb, "دسترسی نداری.", true);
  if (data.startsWith("plan:")) return planCallback(cb, env, data);
  if (data.startsWith("ord:")) return orderCallback(cb, env, data);
  if (data.startsWith("adm:")) return adminCallback(cb, env, data);
  if (data.startsWith("vf:")) return verifyCallback(cb, env, data);
  if (data.startsWith("tu:")) return topupCallback(cb, env, data);
  if (data.startsWith("tka:")) return ticketAdminCallback(cb, env, data);
  if (data.startsWith("bc:")) return broadcastCallback(cb, env, data);
  return answer(env, cb, "درخواست نامعتبر است.", true);
}

async function onMenuCallback(cb, env, data) {
  const id = cb.from.id;
  const chat = cb.message.chat.id;
  const mid = cb.message.message_id;
  const edit = (text, kb) => tg(env, "editMessageText", { chat_id: chat, message_id: mid, text, reply_markup: kb });
  const back = (to) => ({ inline_keyboard: [[{ text: "↩️ بازگشت", callback_data: to }]] });
  const [kind, arg, arg2] = data.split(":");

  if (data === "menu:new") {
    await answer(env, cb);
    return send(env, id, WELCOME, { reply_markup: mainMenu(env, isAdmin(env, id), id) });
  }

  if (data === "menu:home") {
    await edit(WELCOME, mainMenu(env, isAdmin(env, id), id));
    return answer(env, cb);
  }

  if (data === "menu:buy") {
    const cats = await getCategories(env, true);
    if (!cats.length) {
      await edit("فعلاً بسته‌ای برای فروش نیست.", back("menu:home"));
      return answer(env, cb);
    }
    const rows = cats.map((c) => [{ text: catLabel(c), callback_data: `cat:${c.key}` }]);
    rows.push([{ text: "↩️ بازگشت", callback_data: "menu:home" }]);
    await edit("نوع سرویس را انتخاب کن:", { inline_keyboard: rows });
    return answer(env, cb);
  }

  if (kind === "cat") {
    const cat = await getCategory(env, arg);
    if (!cat || !cat.active) return answer(env, cb, "این دسته دیگر موجود نیست.", true);
    const { results } = await db(env, "SELECT * FROM plans WHERE category = ? AND active = 1 ORDER BY unlimited, gb, days", cat.key).all();
    if (!results.length) {
      await edit(`${catLabel(cat)}\n\nفعلاً بسته‌ای در این دسته نیست.`, back("menu:buy"));
      return answer(env, cb);
    }
    const rows = results.map((p) => [{ text: `${planBadge(p)}${planTitle(p)} · ${fa(p.price)} تومان`, callback_data: `buy:${p.plan_id}` }]);
    rows.push([{ text: "↩️ بازگشت", callback_data: "menu:buy" }]);
    await edit(`${catLabel(cat)}${cat.note ? "\n" + cat.note : ""}\n\nبسته‌ی موردنظرت را انتخاب کن:`, { inline_keyboard: rows });
    return answer(env, cb);
  }

  if (kind === "buy") {
    const plan = await db(env, "SELECT * FROM plans WHERE plan_id = ? AND active = 1", toInt(arg)).first();
    const cat = plan && (await getCategory(env, plan.category));
    if (!plan || !cat || !cat.active) return answer(env, cb, "این بسته دیگر موجود نیست.", true);
    const tags = (plan.is_best ? "\n🔥 پرفروش‌ترین" : "") + (plan.is_popular ? "\n⭐ محبوب‌ترین" : "");
    await edit(
      `📦 ${cat.name} · ${planTitle(plan)}${tags}\n📋 ${planShort(plan)} · ${catLabel(cat)}\n💰 مبلغ: ${toman(plan.price)}\n\nبرای ادامه، ثبت سفارش را بزن. اگر کد تخفیف داری قبلش دکمه‌ی کد تخفیف را بزن.`,
      { inline_keyboard: [
        [{ text: "✅ ثبت سفارش", callback_data: `order:${plan.plan_id}` }],
        [{ text: "🏷 کد تخفیف دارم", callback_data: `cp:${plan.plan_id}` }],
        [{ text: "↩️ بازگشت", callback_data: `cat:${cat.key}` }],
      ] });
    return answer(env, cb);
  }

  if (kind === "order") {
    const r = await createOrder(env, cb.from, arg, arg2);
    if (r.error) return answer(env, cb, r.error, true);
    return answer(env, cb, "سفارش ثبت شد. پیام پرداخت برایت ارسال شد.");
  }

  // کاربر کد تخفیف دارد
  if (kind === "cp") {
    const plan = await db(env, "SELECT plan_id FROM plans WHERE plan_id = ? AND active = 1", toInt(arg)).first();
    if (!plan) return answer(env, cb, "این بسته دیگر موجود نیست.", true);
    await setState(env, id, "cp", String(plan.plan_id));
    await answer(env, cb);
    return send(env, id, "🏷 کد تخفیفت را بفرست.\nاگر کدی نداری همان دکمه‌ی «ثبت سفارش» را بزن.\nبرای انصراف: /cancel");
  }

  // سرویس‌های من: لیست، جزئیات، جستجو
  if (kind === "sv") return svcCallback(env, cb, arg, arg2);

  // تیکت پشتیبانی: لیست، جدید، جزئیات، پاسخ، بستن
  if (kind === "tk") return ticketCallback(cb, env, arg, arg2);

  // پرداخت سفارش از کیف پول
  if (kind === "crypto") return cryptoChoose(env, cb, arg);
  if (kind === "cc") return cryptoQuote(env, cb, arg, arg2);
  if (kind === "my" && arg === "wp") {
    const r = await payOrderWithWallet(env, cb.from, arg2);
    if (!r.ok) return answer(env, cb, r.error, true);
    await tg(env, "editMessageReplyMarkup", { chat_id: chat, message_id: mid, reply_markup: { inline_keyboard: [] } });
    return answer(env, cb, "پرداخت شد.");
  }

  if (kind === "my" && arg === "tc") {
    const r = await db(env, "UPDATE topups SET status = 'cancelled' WHERE id = ? AND user_id = ? AND status = 'awaiting_receipt'", toInt(arg2), id).run();
    if (!r.meta?.changes) return answer(env, cb, "این درخواست قابل لغو نیست.", true);
    await tg(env, "editMessageReplyMarkup", { chat_id: chat, message_id: mid, reply_markup: { inline_keyboard: [] } });
    return answer(env, cb, "درخواست شارژ لغو شد.");
  }

  if (kind === "my" && arg === "cx") {
    const r = await db(env,
      "UPDATE orders SET status = 'cancelled' WHERE order_id = ? AND user_id = ? AND status = 'awaiting_receipt'", String(arg2), id).run();
    if (!r.meta?.changes) return answer(env, cb, "این سفارش قابل لغو نیست.", true);
    await tg(env, "editMessageReplyMarkup", { chat_id: chat, message_id: mid, reply_markup: { inline_keyboard: [] } });
    return answer(env, cb, "سفارش لغو شد.");
  }

  if (kind === "rc") {
    const st = await getState(env, id);
    if (!st || st.kind !== "rc") return answer(env, cb, "مهلت انتخاب تمام شده؛ رسید را دوباره بفرست.", true);
    let info;
    try { info = JSON.parse(st.payload); } catch { await clearState(env, id); return answer(env, cb, "خطا. رسید را دوباره بفرست.", true); }
    await clearState(env, id);
    await tg(env, "editMessageReplyMarkup", { chat_id: chat, message_id: mid, reply_markup: { inline_keyboard: [] } });
    await answer(env, cb);
    return /^t\d+$/.test(arg) ? attachTopupReceipt(env, cb.from, Number(arg.slice(1)), info) : attachReceipt(env, cb.from, arg, info);
  }

  if (data === "menu:verify") { await answer(env, cb); return sendVerifyPrompt(env, cb.from.id); }
  if (data === "menu:trial") { await answer(env, cb); return sendTrial(env, cb.from); }
  if (data === "menu:orders") { await answer(env, cb); return myOrders(env, id); }
  if (data === "menu:invite") { await answer(env, cb); return sendInvite(env, cb.from); }
  if (data === "menu:info") { await answer(env, cb); return sendInfo(env, cb.from); }
  if (data === "menu:wallet") { await answer(env, cb); return sendWallet(env, cb.from); }
  if (data === "menu:help") { await answer(env, cb); return send(env, id, isAdmin(env, id) ? ADMIN_HELP : USER_HELP); }
  if (data === "menu:tickets") { await answer(env, cb); const v = await ticketListView(env, id); return send(env, id, v.text, { reply_markup: v.kb }); }
  if (data === "wallet:topup") return startTopup(env, cb);
  if (data === "menu:admin") {
    if (!isAdmin(env, id)) return answer(env, cb, "دسترسی نداری.", true);
    await answer(env, cb);
    return sendAdminPanel(env, id);
  }
  return answer(env, cb, "درخواست نامعتبر است.", true);
}

async function sendInvite(env, from) {
  const id = from.id;
  const [{ code, link }, s] = await Promise.all([refLink(env, from), getSettings(env)]);
  if (!link) return send(env, id, "فعلاً نمی‌توانم لینک بسازم. کمی بعد دوباره امتحان کن.");
  const share =
    "https://t.me/share/url?url=" + encodeURIComponent(link) +
    "&text=" + encodeURIComponent("با AnderX vpn-bot اتصال پرسرعت و پایدار داشته باش.");
  return send(env, id,
    `🎁 لینک دعوت اختصاصی تو:\n\n${link}\n\nکد دعوت: ${code}\n\n💰 ${rewardText(s)}\nهر کسی با این لینک وارد ربات شود، به‌عنوان دعوت‌شده‌ی تو ثبت می‌شود.`,
    { reply_markup: { inline_keyboard: [[{ text: "📤 اشتراک‌گذاری", url: share }]] } });
}

async function sendInfo(env, from) {
  await touchUser(env, from);
  const [orders, svc, invited, me, spent, topN] = await Promise.all([
    db(env, "SELECT COUNT(*) AS n FROM orders WHERE user_id = ?", from.id).first(),
    db(env, "SELECT COUNT(*) AS n FROM orders WHERE user_id = ? AND status = 'delivered' AND hidden = 0", from.id).first(),
    db(env, "SELECT COUNT(*) AS n FROM referrals WHERE referrer_id = ?", from.id).first(),
    db(env, "SELECT balance, earned FROM users WHERE user_id = ?", from.id).first(),
    db(env, "SELECT COALESCE(SUM(price_amount), 0) AS n, COUNT(*) AS c FROM orders WHERE user_id = ? AND status = 'delivered'", from.id).first(),
    db(env, "SELECT COUNT(*) AS n FROM topups WHERE user_id = ? AND status = 'approved'", from.id).first(),
  ]);
  const name = [from.first_name, from.last_name].filter(Boolean).join(" ") || "—";
  const t = new Date().toLocaleString("fa-IR", { timeZone: "Asia/Tehran", dateStyle: "medium", timeStyle: "short" });
  const text =
    "👤 <b>مشخصات شما</b>\n" +
    "<blockquote>" +
    `🆔 شناسه: <code>${from.id}</code>\n` +
    `📛 نام کاربری: ${from.username ? "@" + esc(from.username) : "ندارد"}\n` +
    `🙂 نام: ${esc(name)}\n` +
    `🔗 کد معرف شما: <code>${from.id}</code>` +
    "</blockquote>\n\n" +
    "📊 <b>تراکنش‌ها</b>\n" +
    "<blockquote>" +
    `🧾 تعداد سفارش‌ها: ${fa(orders.n)}\n` +
    `👥 تعداد زیرمجموعه: ${fa(invited.n)}\n` +
    `🟢 سرویس‌های من: ${fa(svc.n)}\n` +
    `💳 مجموع خرید: ${toman(spent.n)}\n` +
    `🔄 تعداد تراکنش‌ها: ${fa(spent.c + topN.n)}\n` +
    `🎁 مجموع پورسانت دریافتی: ${toman(me?.earned || 0)}` +
    "</blockquote>\n\n" +
    `💰 <b>موجودی: ${toman(me?.balance || 0)}</b>\n\n` +
    `🕒 <i>${esc(t)}</i>`;
  return sendHtml(env, from.id, text, { reply_markup: { inline_keyboard: [
    [{ text: "➕ شارژ کیف پول", callback_data: "wallet:topup" }, { text: "📦 سرویس‌های من", callback_data: "menu:orders" }],
    [{ text: "🎁 دعوت دوستان", callback_data: "menu:invite" }],
    [{ text: "↩️ بازگشت", callback_data: "menu:home" }],
  ] } });
}

// ---------- تأیید و ارسال لینک (ادمین) ----------

async function orderCallback(cb, env, data) {
  const [, action, oid] = data.split(":");
  const o = await getOrder(env, oid);
  if (!o) return answer(env, cb, "سفارش پیدا نشد.", true);

  if (action === "ok" || action === "no") {
    const approved = action === "ok";
    const r = await db(env,
      "UPDATE orders SET status = ?, decided_by = ?, decided_at = ? WHERE order_id = ? AND status = 'pending'",
      approved ? "approved" : "rejected", cb.from.id, now(), String(oid)).run();
    if (!r.meta?.changes) return answer(env, cb, "این سفارش قبلاً بررسی شده.", true);

    await editAny(env, cb,
      `${orderCaption(o)}\n\n${approved ? "✅ تأیید شد" : "❌ رد شد"} توسط ${cb.from.first_name || cb.from.id}`,
      approved
        ? { inline_keyboard: [[{ text: "📨 ارسال لینک ساب", callback_data: `ord:link:${oid}` }]] }
        : { inline_keyboard: [] });
    const s = await getSettings(env);
    await send(env, o.user_id, approved
      ? `✅ پرداخت سفارش ${oid} تأیید شد. لینک سرویس به‌زودی برایت ارسال می‌شود.`
      : `❌ پرداخت سفارش ${oid} تأیید نشد. اگر اشتباه شده، با پشتیبانی تماس بگیر.${s.support ? "\n📞 " + s.support : ""}`);
    if (approved) {
      if (await autoDeliver(env, oid)) {
        await editAny(env, cb, `${orderCaption(o)}\n\n✅ تأیید شد و لینک از انبار خودکار تحویل داده شد`, { inline_keyboard: [] });
        return answer(env, cb, "تحویل خودکار انجام شد.");
      }
      return answer(env, cb, "تحویل خودکار انجام نشد (انبار خالی یا خطای پنل)؛ لینک را دستی بفرست.", true);
    }
    return answer(env, cb, "ثبت شد.");
  }

  if (action === "stock") {
    if (o.status !== "approved") return answer(env, cb, "این سفارش در انتظار تحویل نیست.", true);
    const done = await deliverFromStockFor(env, String(oid));
    if (done) return answer(env, cb, "از مخزن تحویل داده شد.");
    return answer(env, cb, "انبار این بسته خالی است؛ لینک را دستی بفرست.", true);
  }

  if (action === "link") {
    if (o.status !== "approved") return answer(env, cb, "این سفارش در انتظار لینک نیست.", true);
    await setState(env, cb.from.id, "link", String(oid));
    await send(env, cb.from.id,
      `لینک ساب سفارش ${oid} را همین‌جا بفرست.\n(vless:// vmess:// trojan:// ss:// hysteria2:// یا https://)\nبرای لغو: /cancel`);
    return answer(env, cb, "لینک را بفرست.");
  }
  return answer(env, cb, "درخواست نامعتبر است.", true);
}

const LINK_RE = /^(vless|vmess|trojan|ss|ssr|hysteria2|hy2|tuic|https?):\/\/\S+$/i;

async function deliverLink(env, adminId, oid, link) {
  link = link.trim();
  if (link.length < 8 || link.length > 2000 || !LINK_RE.test(link)) {
    return send(env, adminId, "این شبیه لینک ساب نیست (بدون فاصله و با پیشوندهایی مثل vless:// یا https:// باشد). دوباره بفرست یا /cancel بزن.");
  }
  const ts = now();
  const r = await db(env,
    `UPDATE orders SET status = 'delivered', subscription_link = ?, delivered_at = ?, ${EXP_SQL} WHERE order_id = ? AND status = 'approved'`,
    link, ts, ts, String(oid)).run();
  await clearState(env, adminId);
  if (!r.meta?.changes) return send(env, adminId, "این سفارش دیگر در انتظار لینک نیست.");

  const o = await getOrder(env, oid);
  await sendDelivery(env, o, link);
  try { await creditReferral(env, o); } catch (e) { console.error("credit failed:", (e && e.stack) || e); }
  return send(env, adminId, `✅ لینک برای سفارش ${oid} ارسال شد.`);
}

async function creditReferral(env, o) {
  const s = await getSettings(env);
  if (s.ref_enabled !== "1") return;
  const ref = await db(env, "SELECT referrer_id FROM referrals WHERE user_id = ?", o.user_id).first();
  if (!ref || ref.referrer_id === o.user_id) return;
  if (s.ref_first_only === "1") {
    const prev = await db(env, "SELECT 1 FROM orders WHERE user_id = ? AND status = 'delivered' AND order_id <> ? LIMIT 1", o.user_id, String(o.order_id)).first();
    if (prev) return;
  }
  const v = Number(s.ref_value);
  const amount = s.ref_mode === "percent" ? Math.floor(((o.price_amount || 0) * v) / 100) : v;
  if (!(amount > 0)) return;
  try {
    await env.DB.batch([
      db(env, "INSERT INTO ref_earnings (order_id, referrer_id, buyer_id, amount, created_at) VALUES (?, ?, ?, ?, ?)",
        String(o.order_id), ref.referrer_id, o.user_id, amount, now()),
      db(env, "UPDATE users SET balance = balance + ?, earned = earned + ? WHERE user_id = ?", amount, amount, ref.referrer_id),
    ]);
  } catch (e) {
    if (/UNIQUE|constraint/i.test(String(e))) return;
    throw e;
  }
  await send(env, ref.referrer_id, `💰 دوستی که دعوت کرده بودی خرید کرد!\n${toman(amount)} به کیف پولت اضافه شد.\n(/wallet)`);
}




// ---------- پرداخت ارزی (ترون / تتر / گرام) ----------

const COIN_INFO = {
  trx: { name: "ترون (TRX)", id: "tron", wallet: "wallet_trx" },
  usdt: { name: "تتر (USDT)", id: "tether", wallet: "wallet_usdt" },
  ton: { name: "گرام (TON)", id: "the-open-network", wallet: "wallet_ton" },
};
const QUOTE_TTL_MS = 15 * 60 * 1000;
async function fetchJson(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(7000), headers: { Accept: "application/json" } });
  if (!r.ok) throw new Error(url + " " + r.status);
  return r.json();
}

const _rateCache = {};
const cachedFetch = async (key, ttlMs, fn) => {
  const c = _rateCache[key];
  if (c && Date.now() - c.at < ttlMs) return c.val;
  const val = await fn();
  _rateCache[key] = { at: Date.now(), val };
  return val;
};

// دلار به تومان از بازار تتر ایران (نوبیتکس). اگر در دسترس نبود، عدد دستی ادمین
async function usdIrtRate(env) {
  try {
    const v = await cachedFetch("usdirt", 120000, async () => {
      const j = await fetchJson("https://api.nobitex.ir/v3/orderbook/USDTIRT");
      const ask = Number((j.asks || [])[0]?.[0]);
      if (!(ask > 0)) throw new Error("nobitex empty");
      return ask / 10;
    });
    if (v > 0) return v;
  } catch (e) { console.error("usd rate nobitex:", String(e)); }
  const s = await getSettings(env);
  return Number(s.usd_irt) || 0;
}

// قیمت دلاری TRX و TON. چند منبع، اولی که جواب بدهد استفاده می‌شود
const PRICE_SRC = {
  trx: [
    ["binance", "https://api.binance.com/api/v3/ticker/price?symbol=TRXUSDT", (j) => j.price],
    ["bybit", "https://api.bybit.com/v5/market/tickers?category=spot&symbol=TRXUSDT", (j) => j.result.list[0].lastPrice],
    ["okx", "https://www.okx.com/api/v5/market/ticker?instId=TRX-USDT", (j) => j.data[0].last],
    ["gate", "https://api.gateio.ws/api/v4/spot/tickers?currency_pair=TRX_USDT", (j) => j[0].last],
    ["kucoin", "https://api.kucoin.com/api/v1/market/orderbook/level1?symbol=TRX-USDT", (j) => j.data.price],
    ["coingecko", "https://api.coingecko.com/api/v3/simple/price?ids=tron&vs_currencies=usd", (j) => j.tron.usd],
  ],
  ton: [
    ["binance", "https://api.binance.com/api/v3/ticker/price?symbol=TONUSDT", (j) => j.price],
    ["bybit", "https://api.bybit.com/v5/market/tickers?category=spot&symbol=TONUSDT", (j) => j.result.list[0].lastPrice],
    ["okx", "https://www.okx.com/api/v5/market/ticker?instId=TON-USDT", (j) => j.data[0].last],
    ["gate", "https://api.gateio.ws/api/v4/spot/tickers?currency_pair=TON_USDT", (j) => j[0].last],
    ["kucoin", "https://api.kucoin.com/api/v1/market/orderbook/level1?symbol=TON-USDT", (j) => j.data.price],
    ["coingecko", "https://api.coingecko.com/api/v3/simple/price?ids=the-open-network&vs_currencies=usd", (j) => j["the-open-network"].usd],
  ],
};

async function coinUsd(coin) {
  return cachedFetch("coin:" + coin, 120000, async () => {
    for (const [name, url, pick] of PRICE_SRC[coin] || []) {
      try {
        const p = Number(pick(await fetchJson(url)));
        if (p > 0) return p;
        console.error("price", coin, name, "empty");
      } catch (e) {
        console.error("price", coin, name, String(e));
      }
    }
    throw new Error("no price for " + coin);
  });
}

async function cryptoChoose(env, cb, oid) {
  const id = cb.from.id;
  const o = await getOrder(env, oid);
  if (!o || o.user_id !== id || o.status !== "awaiting_receipt") return answer(env, cb, "این سفارش قابل پرداخت ارزی نیست.", true);
  const s = await getSettings(env);
  const rows = [];
  for (const [k, c] of Object.entries(COIN_INFO)) {
    if (s[c.wallet]) rows.push([{ text: c.name, callback_data: `cc:${k}:${oid}` }]);
  }
  if (!rows.length) return answer(env, cb, "هیچ ولتی برای پرداخت ارزی تنظیم نشده.", true);
  rows.push([{ text: "↩️ بازگشت", callback_data: "menu:orders" }]);
  await answer(env, cb);
  return send(env, id,
    `🪙 پرداخت ارزی سفارش ${oid}\nمبلغ سفارش: ${toman(o.price_amount)}\n\nارز موردنظرت را انتخاب کن. مبلغ ارز با قیمت لحظه‌ای محاسبه و ${fa(15)} دقیقه قفل می‌شود.`,
    { reply_markup: { inline_keyboard: rows } });
}

async function cryptoQuoteCore(env, id, coin, oid) {
  const info = COIN_INFO[coin];
  const o = await getOrder(env, oid);
  if (!info || !o || o.user_id !== id || o.status !== "awaiting_receipt") return { error: "این سفارش دیگر قابل پرداخت نیست." };
  const s = await getSettings(env);
  const wallet = s[info.wallet];
  if (!wallet) return { error: "این ارز فعال نیست." };
  const usdIrt = await usdIrtRate(env);
  if (!(usdIrt > 0)) return { error: "نرخ دلار در دسترس نیست. کمی بعد دوباره امتحان کن." };
  let amount;
  try {
    const perUsd = coin === "usdt" ? 1 : await coinUsd(coin);
    if (!(perUsd > 0)) return { error: "قیمت این ارز در دسترس نیست." };
    amount = (Number(o.price_amount) / usdIrt / perUsd).toFixed(2);
  } catch (e) {
    return { error: "دریافت قیمت ارز ناموفق بود. کمی بعد دوباره امتحان کن." };
  }
  await db(env, "UPDATE orders SET pay_method = 'crypto', pay_coin = ?, pay_amount = ?, pay_quote_at = ? WHERE order_id = ? AND user_id = ? AND status = 'awaiting_receipt'", coin, amount, now(), String(oid), id).run();
  return { coin, info, wallet, amount };
}

async function cryptoQuote(env, cb, coin, oid) {
  const r = await cryptoQuoteCore(env, cb.from.id, coin, oid);
  if (r.error) return answer(env, cb, r.error, true);
  await setState(env, cb.from.id, "tx", String(oid));
  await answer(env, cb);
  return send(env, cb.from.id,
    `🪙 <b>پرداخت ${esc(r.info.name)}</b>\n\n` +
    `مبلغ دقیق: <code>${esc(r.amount)} ${r.coin.toUpperCase()}</code>\n` +
    `آدرس ولت:\n<code>${esc(r.wallet)}</code>\n\n` +
    `⏳ این قیمت ${fa(15)} دقیقه معتبر است.\n` +
    `بعد از پرداخت، <b>هش تراکنش (TXID)</b> را همین‌جا بفرست. عکس رسید هم می‌توانی بفرستی.\n` +
    `برای انصراف: /cancel`,
    { parse_mode: "HTML" });
}

async function cryptoTxidCore(env, id, oid, text) {
  const t = String(text || "").trim();
  if (!/^[A-Za-z0-9]{20,100}$/.test(t)) return { error: "TXID معتبر نیست. هش تراکنش را دقیق بفرست یا /cancel بزن." };
  const o = await getOrder(env, oid);
  if (!o || o.user_id !== id || o.pay_method !== "crypto" || o.status !== "awaiting_receipt") return { error: "این سفارش دیگر در انتظار پرداخت ارزی نیست." };
  const r = await db(env, "UPDATE orders SET status = 'pending', txid = ? WHERE order_id = ? AND user_id = ? AND status = 'awaiting_receipt'", t, String(oid), id).run();
  if (!r.meta?.changes) return { error: "این سفارش دیگر در انتظار نیست." };
  return { order: await getOrder(env, oid), txid: t };
}

async function notifyCryptoReceipt(env, order, t) {
  const quoted = order.pay_quote_at ? jdt(order.pay_quote_at) : "—";
  const caption = orderCaption(order) +
    `\n\n🪙 پرداخت ارزی: ${order.pay_amount} ${String(order.pay_coin || "").toUpperCase()}` +
    `\n🔗 TXID: ${t}\n🕒 زمان قیمت قفل‌شده: ${quoted}`;
  const kb = { inline_keyboard: [[
    { text: "✅ تأیید پرداخت", callback_data: `ord:ok:${order.order_id}` },
    { text: "❌ رد", callback_data: `ord:no:${order.order_id}` },
  ]] };
  await Promise.all(adminIds(env).map((a) => send(env, a, `💱 رسید ارزی جدید\n\n${caption}`, { reply_markup: kb })));
}

async function cryptoTxid(env, from, oid, text) {
  const id = from.id;
  const r = await cryptoTxidCore(env, id, oid, text);
  if (r.error) {
    if (/TXID/.test(r.error)) return send(env, id, r.error);
    await clearState(env, id);
    return send(env, id, r.error);
  }
  await clearState(env, id);
  await notifyCryptoReceipt(env, r.order, r.txid);
  return send(env, id, `✅ TXID سفارش ${oid} ثبت شد و برای بررسی ارسال شد. بعد از تأیید، لینک سرویس برایت می‌آید.`);
}

// ---------- احراز هویت با شماره تلفن ----------

const verifyApprover = (env) => Number(env.VERIFY_APPROVER_ID);

function normPhone(raw) {
  let d = toEn(String(raw || "")).replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.length === 11 && d.startsWith("09")) d = "98" + d.slice(1);
  return d.length >= 8 && d.length <= 15 ? d : null;
}

async function cardBlock(env, userId) {
  const s = await getSettings(env);
  if (!s.pay_info) return "";
  const u = await db(env, "SELECT verified, card_override FROM users WHERE user_id = ?", userId).first();
  if (u && (u.verified || u.card_override)) return `\n💳 ${s.pay_info}\n`;
  return "\n🔒 شماره کارت بعد از احراز هویت نمایش داده می‌شود. از منوی «🔐 احراز هویت» شماره‌ات را بفرست.\n";
}

async function sendVerifyPrompt(env, id) {
  const u = await db(env, "SELECT verified, verify_status FROM users WHERE user_id = ?", id).first();
  if (u && (u.verified || u.verify_status)) return;
  if (u && u.verified) return send(env, id, "✅ هویتت قبلاً تأیید شده است.", { reply_markup: mainMenu(env, isAdmin(env, id), id) });
  if (u && u.verify_status === "pending") return send(env, id, "⏳ درخواست احراز هویتت در انتظار بررسی است.");
  if (u && u.verify_status) return send(env, id, "⛔ درخواست احراز هویت تو قبلاً بررسی شده و دوباره ثبت نمی‌شود.");
  return send(env, id,
    "🔐 برای دیدن شماره کارت، شماره تلفنت را با دکمه‌ی زیر بفرست.\nفقط شماره‌ی خودت پذیرفته می‌شود.",
    { reply_markup: { keyboard: [[{ text: "📱 ارسال شماره", request_contact: true }]], resize_keyboard: true, one_time_keyboard: true } });
}

async function onContact(m, env) {
  const id = m.from.id;
  const c = m.contact;
  const admin = isAdmin(env, id);
  if (!admin && !(await requireChannelMember(env, id))) return;
  if (!c || Number(c.user_id) !== id) {
    return send(env, id, "فقط شماره‌ی خودت را با دکمه‌ی «📱 ارسال شماره» بفرست.", { reply_markup: { remove_keyboard: true } });
  }
  const phone = normPhone(c.phone_number);
  if (!phone) return send(env, id, "شماره معتبر نیست. دوباره تلاش کن.", { reply_markup: { remove_keyboard: true } });
  await touchUser(env, m.from);
  const done = async (text) => {
    await send(env, id, text, { reply_markup: { remove_keyboard: true } });
    return send(env, id, WELCOME, { reply_markup: mainMenu(env, admin, id) });
  };

  const u = await db(env, "SELECT verified, verify_status FROM users WHERE user_id = ?", id).first();
  if (u && (u.verified || u.verify_status)) return;
  if (u && u.verified) return done("✅ هویتت قبلاً تأیید شده است.");
  if (u && u.verify_status === "pending") return done("⏳ درخواست قبلی‌ات هنوز در انتظار بررسی است.");
  if (u && u.verify_status) return done("⛔ درخواست احراز هویت تو قبلاً بررسی شده و دوباره ثبت نمی‌شود.");

  // شماره‌ی غیرایرانی: تأیید خودکار
  if (!/^989\d{9}$/.test(phone)) {
    await db(env, "UPDATE users SET phone = ?, verified = 0, verify_status = 'rejected' WHERE user_id = ?", phone, id).run();
    return done("❌ احراز هویت فقط برای شماره‌های ایرانی است و این شماره تأیید نمی‌شود. با ارز دیجیتال هم می‌توانی خرید کنی.");
  }

  // شماره‌ی ایرانی: مرحله‌ی بعد شماره کارت و نام صاحب کارت است
  await db(env, "UPDATE users SET phone = ?, verified = 0, verify_status = NULL WHERE user_id = ?", phone, id).run();
  await setState(env, id, "vcard", phone);
  return send(env, id, "💳 شماره کارتی که از آن واریز می‌کنی را بفرست (۱۶ رقم).\n⚠️ حتماً از یک کارت ثابت واریز کن؛ در غیر این صورت تأیید نمی‌شود.", { reply_markup: { remove_keyboard: true } });
}

async function onVerifyCard(env, from, phone, text) {
  const card = toEn(String(text || "")).replace(/[\s-]/g, "");
  if (!/^\d{16}$/.test(card)) return send(env, from.id, "شماره کارت باید ۱۶ رقم باشد. دوباره بفرست یا /cancel بزن.");
  await setState(env, from.id, "vowner", `${phone}|${card}`);
  return send(env, from.id, "👤 نام و نام خانوادگی صاحب این کارت را بفرست (دقیقاً همان‌طور که روی کارت است).");
}

async function onVerifyOwner(env, from, payload, text) {
  const [phone, card] = String(payload).split("|");
  const owner = String(text || "").trim().slice(0, 80);
  if (owner.length < 3) return send(env, from.id, "نام صاحب کارت معتبر نیست. دوباره بفرست یا /cancel بزن.");
  const id = from.id;
  await clearState(env, id);
  await db(env, "UPDATE users SET pay_card = ?, card_owner = ?, verify_status = 'pending' WHERE user_id = ?", card, owner, id).run();
  const t = await createTicket(env, from, `🔐 درخواست احراز هویت\nشماره: +${phone}\nکارت: ${card}\nصاحب کارت: ${owner}\nآیدی: ${id}`);
  if (t.error) {
    await db(env, "UPDATE users SET verify_status = NULL WHERE user_id = ?", id).run();
    return send(env, id, t.error);
  }
  await db(env, "UPDATE users SET verify_ticket = ? WHERE user_id = ?", t.id, id).run();
  await send(env, verifyApprover(env),
    `🔐 درخواست احراز هویت\n\nکاربر: ${[from.first_name, from.last_name].filter(Boolean).join(" ") || "—"}\nآیدی: ${id}\nشماره: +${phone}\nکارت واریز: ${card}\nصاحب کارت: ${owner}\nتیکت: #${t.id}`,
    { reply_markup: { inline_keyboard: [[
      { text: "✅ تأیید", callback_data: `vf:ok:${id}` },
      { text: "❌ رد", callback_data: `vf:no:${id}` },
    ]] } });
  return send(env, id, "⏳ اطلاعات ثبت شد و برای بررسی ارسال شد. بعد از تأیید، شماره کارت برایت نمایش داده می‌شود.");
}

async function verifyCallback(cb, env, data) {
  if (cb.from.id !== verifyApprover(env)) return answer(env, cb, "این کار فقط برای ادمین مخصوص احراز هویت است.", true);
  const [, action, raw] = data.split(":");
  const uid = toInt(raw);
  const u = uid && (await db(env, "SELECT user_id, verify_status, verify_ticket FROM users WHERE user_id = ?", uid).first());
  if (!u || u.verify_status !== "pending") return answer(env, cb, "این درخواست در انتظار نیست.", true);
  const ok = action === "ok";
  const r = await db(env, "UPDATE users SET verified = ?, verify_status = ? WHERE user_id = ? AND verify_status = 'pending'",
    ok ? 1 : 0, ok ? "approved" : "rejected", uid).run();
  if (!r.meta?.changes) return answer(env, cb, "این درخواست قبلاً بررسی شده.", true);
  if (u.verify_ticket) {
    await db(env, "INSERT INTO ticket_messages (ticket_id, sender, text, created_at) VALUES (?, 'admin', ?, ?)",
      u.verify_ticket, ok ? "✅ هویت تأیید شد." : "❌ هویت تأیید نشد.", now()).run();
    await db(env, "UPDATE tickets SET status = 'answered', updated_at = ? WHERE ticket_id = ?", now(), u.verify_ticket).run();
  }
  await tg(env, "editMessageReplyMarkup", { chat_id: cb.message.chat.id, message_id: cb.message.message_id, reply_markup: { inline_keyboard: [] } });
  await send(env, uid, ok
    ? "✅ احراز هویت تأیید شد. حالا شماره کارت نمایش داده می‌شود."
    : "❌ احراز هویت تأیید نشد. اگر اشتباه شده، با پشتیبانی تماس بگیر.");
  return answer(env, cb, ok ? "تأیید شد." : "رد شد.");
}

// ---------- شارژ کیف پول (کارت‌به‌کارت + تأیید ادمین) ----------

async function startTopup(env, cb) {
  const id = cb.from.id;
  const s = await getSettings(env);
  await touchUser(env, cb.from);
  await setState(env, id, "tu");
  await answer(env, cb);
  return send(env, id, `➕ شارژ کیف پول\n\nمبلغ شارژ را به تومان بفرست (حداقل ${toman(s.min_topup)}).\nبرای انصراف: /cancel`);
}

async function topupAmount(env, from, text) {
  const id = from.id;
  const s = await getSettings(env);
  const amount = toInt(text);
  const min = Number(s.min_topup);
  if (!amount || amount < min || amount > 50_000_000) {
    return send(env, id, `مبلغ معتبر بفرست (بین ${toman(min)} تا ${toman(50_000_000)}) یا /cancel بزن.`);
  }
  if (await limited(env, `tu:${id}`, 8, 3600)) { await clearState(env, id); return send(env, id, "تعداد درخواست‌ها زیاد است. کمی بعد امتحان کن."); }
  await clearState(env, id);
  await db(env, "UPDATE topups SET status = 'cancelled' WHERE user_id = ? AND status = 'awaiting_receipt'", id).run();
  const r = await db(env, "INSERT INTO topups (user_id, amount, status, created_at) VALUES (?, ?, 'awaiting_receipt', ?)", id, amount, now()).run();
  const tid = r.meta.last_row_id;
  return send(env, id,
    `✅ درخواست شارژ ثبت شد.\n\n🔋 مبلغ: ${toman(amount)}\n` +
    (await cardBlock(env, id)) +
    `\nمبلغ را واریز کن و تصویر رسید را همین‌جا به‌صورت عکس بفرست. بعد از تأیید، به کیف پولت اضافه می‌شود.\n⏳ این درخواست تا ${fa(s.order_expiry_h)} ساعت معتبر است.`,
    { reply_markup: { inline_keyboard: [[{ text: "❌ لغو شارژ", callback_data: `my:tc:${tid}` }]] } });
}

async function attachTopupReceipt(env, from, tid, info) {
  const id = from.id;
  const dup = await Promise.all([
    db(env, "SELECT 1 FROM orders WHERE receipt_uid = ?", info.uid).first(),
    db(env, "SELECT 1 FROM topups WHERE receipt_uid = ?", info.uid).first(),
  ]);
  if (dup[0] || dup[1]) return send(env, id, "این رسید قبلاً ثبت شده است. رسید جدید بفرست.");
  const r = await db(env,
    "UPDATE topups SET receipt_uid = ?, receipt_fid = ?, status = 'pending' WHERE id = ? AND user_id = ? AND status = 'awaiting_receipt'",
    info.uid, info.id, tid, id).run();
  if (!r.meta?.changes) return send(env, id, "این درخواست شارژ دیگر در انتظار رسید نیست.");
  const t = await db(env, "SELECT * FROM topups WHERE id = ?", tid).first();
  const name = [from.first_name, from.last_name].filter(Boolean).join(" ") || "نامشخص";
  const caption =
    `🔋 رسید شارژ کیف پول #${t.id}\n\n👤 ${name}\n🆔 ${id}\n📛 ${from.username ? "@" + from.username : "بدون نام کاربری"}\n💰 مبلغ: ${toman(t.amount)}`+(await payCardText(env, id));
  const kb = { inline_keyboard: [[
    { text: "✅ تأیید و شارژ", callback_data: `tu:ok:${t.id}` },
    { text: "❌ رد", callback_data: `tu:no:${t.id}` },
  ]] };
  await Promise.all(adminIds(env).map((a) =>
    info.kind === "photo"
      ? tg(env, "sendPhoto", { chat_id: a, photo: info.id, caption, reply_markup: kb })
      : tg(env, "sendDocument", { chat_id: a, document: info.id, caption, reply_markup: kb })));
  return send(env, id, `✅ رسید شارژ ${toman(t.amount)} دریافت شد و برای بررسی ارسال شد. بعد از تأیید، موجودی کیف پولت زیاد می‌شود.`);
}

// تصمیم ادمین درباره‌ی شارژ (مشترک بین ربات و پنل وب)
async function decideTopup(env, tid, approve, adminId) {
  const t = tid && (await db(env, "SELECT * FROM topups WHERE id = ?", tid).first());
  if (!t) return { ok: false, error: "درخواست پیدا نشد." };
  const r = await db(env, "UPDATE topups SET status = ?, decided_by = ?, decided_at = ? WHERE id = ? AND status = 'pending'",
    approve ? "approved" : "rejected", adminId, now(), tid).run();
  if (!r.meta?.changes) return { ok: false, error: "این درخواست قبلاً بررسی شده." };
  if (approve) {
    await db(env, "UPDATE users SET balance = balance + ? WHERE user_id = ?", t.amount, t.user_id).run();
    const me = await db(env, "SELECT balance FROM users WHERE user_id = ?", t.user_id).first();
    await send(env, t.user_id, `✅ کیف پولت ${toman(t.amount)} شارژ شد.\n💰 موجودی فعلی: ${toman(me?.balance || 0)}`,
      { reply_markup: { inline_keyboard: [[{ text: "🛍 خرید سرویس", callback_data: "menu:buy" }]] } });
  } else {
    const sup = (await getSettings(env)).support;
    await send(env, t.user_id, `❌ رسید شارژ ${toman(t.amount)} تأیید نشد. اگر اشتباه شده، با پشتیبانی تماس بگیر.${sup ? "\n📞 " + sup : ""}`);
  }
  return { ok: true, topup: t };
}

async function topupCallback(cb, env, data) {
  const [, action, raw] = data.split(":");
  if (action !== "ok" && action !== "no") return answer(env, cb, "درخواست نامعتبر است.", true);
  const r = await decideTopup(env, toInt(raw), action === "ok", cb.from.id);
  if (!r.ok) return answer(env, cb, r.error, true);
  await editAny(env, cb, `${cb.message.caption || cb.message.text || ""}\n\n${action === "ok" ? "✅ شارژ شد" : "❌ رد شد"} توسط ${cb.from.first_name || cb.from.id}`, { inline_keyboard: [] });
  return answer(env, cb, "ثبت شد.");
}


// ---------- پیام تحویل سرویس ----------
async function sendDelivery(env, o, link) {
  const plan = o.plan_id ? await db(env, "SELECT gb, days, unlimited FROM plans WHERE plan_id = ?", o.plan_id).first() : null;
  const m = /^([a-z0-9]+):\/\//i.exec(link);
  const scheme = m ? m[1].toLowerCase() : "";
  const isSub = scheme === "http" || scheme === "https";
  const proto = isSub ? "V2Ray" : scheme.toUpperCase() || "V2Ray";
  const vol = plan ? (plan.unlimited ? "نامحدود" : `${fa(plan.gb)} گیگ`) : "—";
  const dur = plan ? (plan.days ? `${fa(plan.days)} روز` : "بدون محدودیت زمانی") : "—";
  const name = `AS-${String(o.order_id).slice(-5)}`;
  const text =
    "😍 <b>سفارش جدید شما</b>\n\n" +
    "<blockquote><b>📋 اطلاعات سرویس</b>\n" +
    `📡 پروتکل: ${esc(proto)}\n` +
    `🔮 نام سرویس: ${esc(name)}\n` +
    `🔋 حجم سرویس: ${vol}\n` +
    `⏰ مدت سرویس: ${dur}</blockquote>\n\n` +
    "<blockquote><b>🔗 لینک‌های اتصال</b>\n\n" +
    `🌐 ${isSub ? "subscription" : esc(scheme)} : <code>${esc(link)}</code></blockquote>\n\n` +
    "<i>با لمس کردن هر یک از لینک‌ها، خودکار کپی می‌شود</i>";
  return sendHtml(env, o.user_id, text, {
    reply_markup: { inline_keyboard: [[{ text: "↩️ برگرد به منوی اصلی", callback_data: "menu:new" }]] },
  });
}



// ---------- تست رایگان (از انبار لینک؛ هر نفر فقط یک‌بار) ----------
// لینک‌های تست در همان انبار لینک نگهداری می‌شوند با plan_id = 0 (در پنل وب: «🎁 تست رایگان»).
// جدول trials کلید اصلی user_id دارد؛ یعنی هر اکانت تلگرام فقط یک ردیف (= یک تست) می‌تواند داشته باشد.

async function trialClaim(env, from) {
  const s = await getSettings(env);
  if (s.trial_enabled !== "1") return { error: "تست رایگان فعلاً غیرفعال است." };
  if (from.id > 0) await touchUser(env, from);
  const mine = () => db(env, "SELECT COALESCE(st.link, t.link) AS link FROM trials t LEFT JOIN stock st ON st.id = t.stock_id WHERE t.user_id = ?", from.id).first();

  const prev = await mine();
  if (prev) return { already: true, link: prev.link, info: s.trial_info };
  if (await limited(env, `trial:${from.id}`, 5, 60)) return { error: "درخواست‌ها زیاد است. کمی صبر کن." };

  const ts = now();
  if (String(s.trial_source || "stock").indexOf("panel:") === 0) return trialFromPanel(env, s, from);
  // برداشتن اتمیک یک لینک آزاد (فقط اگر این کاربر هنوز تست نگرفته باشد)
  const st = await db(env,
    `UPDATE stock SET status = 'sold', user_id = ?, sold_at = ?
     WHERE id = (SELECT id FROM stock WHERE plan_id = 0 AND status = 'free' ORDER BY id LIMIT 1) AND status = 'free'
       AND NOT EXISTS (SELECT 1 FROM trials WHERE user_id = ?)
     RETURNING id, link`,
    from.id, ts, from.id).first();
  if (!st) return { error: "فعلاً ظرفیت تست رایگان تمام شده. بعداً دوباره سر بزن 🙏", empty: true };

  const fullName = [from.first_name, from.last_name].filter(Boolean).join(" ").slice(0, 100);
  try {
    await db(env, "INSERT INTO trials (user_id, stock_id, username, full_name, created_at) VALUES (?, ?, ?, ?, ?)",
      from.id, st.id, from.username || null, fullName, ts).run();
  } catch (e) {
    // هم‌زمانی: همین کاربر هم‌زمان دو درخواست زده؛ لینک اضافه برمی‌گردد به انبار
    await db(env, "UPDATE stock SET status = 'free', user_id = NULL, sold_at = NULL WHERE id = ?", st.id).run();
    if (/UNIQUE|constraint/i.test(String(e))) {
      const p2 = await mine();
      if (p2) return { already: true, link: p2.link, info: s.trial_info };
    }
    throw e;
  }

  try {
    const left = await db(env, "SELECT COUNT(*) AS n FROM stock WHERE plan_id = 0 AND status = 'free'").first();
    if (left.n === 0) {
      await Promise.all(adminIds(env).map((a) => send(env, a, "⚠️ لینک‌های تست رایگان تمام شد. برای افزودن: پنل وب ← انبار لینک ← «🎁 تست رایگان»")));
    }
  } catch (e) { console.error("trial alert failed:", (e && e.stack) || e); }
  return { ok: true, link: st.link, info: s.trial_info };
}

// تست از پنل: یک کاربر تستی جدید در PasarGuard با حجم، مدت و گروه‌های تنظیم‌شده
async function trialAdminAlert(env, text) {
  await Promise.all(adminIds(env).map(async (a) => { try { await send(env, a, text); } catch {} }));
}
async function trialFromPanel(env, s, from) {
  const unavailable = { error: "تست رایگان موقتاً در دسترس نیست. بعداً دوباره امتحان کن 🙏" };
  const pid = Number(String(s.trial_source).slice("panel:".length));
  const p = await db(env, "SELECT * FROM panels WHERE id = ? AND active = 1", pid).first();
  if (!p) { await trialAdminAlert(env, "⚠️ پنل منبع تست رایگان پیدا نشد یا غیرفعال است. از پنل وب ← تنظیمات ← منبع تست رایگان را عوض کن."); return unavailable; }
  const groups = (() => { try { return JSON.parse(s.trial_groups || "[]").map(Number).filter(Number.isInteger); } catch { return []; } })();
  if (!groups.length) { await trialAdminAlert(env, "⚠️ هیچ گروهی برای تست رایگان انتخاب نشده. از پنل وب ← تنظیمات ← منبع تست رایگان گروه بزن."); return unavailable; }
  let c;
  try { c = await panelCreds(env, p); }
  catch { await trialAdminAlert(env, "⚠️ رمز پنل تست قابل خواندن نیست؛ پنل را در پنل وب ویرایش کن."); return unavailable; }
  const uname = ("tr" + from.id).replace(/[^a-zA-Z0-9_]/g, "").slice(0, 32);
  const gb = Number(s.trial_gb || 0), days = Number(s.trial_days || 0);
  let link = "", reason = "";
  try {
    const u = await pgFetch(c, "POST", "/api/user", {
      username: uname,
      status: "active",
      group_ids: groups,
      data_limit: gb > 0 ? Math.round(gb * 1073741824) : null,
      expire: days > 0 ? Math.floor(Date.now() / 1000) + days * 86400 : null,
    });
    link = panelSubLink(p, u);
  } catch (e) {
    reason = String((e && e.message) || e);
    try { link = panelSubLink(p, await pgFetch(c, "GET", "/api/user/" + encodeURIComponent(uname))); } catch { link = ""; }
  }
  if (!link) { console.error("trial panel failed:", reason); await trialAdminAlert(env, "⚠️ ساخت تست رایگان در پنل ناموفق بود: " + (reason || "لینک برنگشت.")); return unavailable; }
  const fullName = [from.first_name, from.last_name].filter(Boolean).join(" ").slice(0, 100);
  try {
    await db(env, "INSERT INTO trials (user_id, stock_id, username, full_name, created_at, link) VALUES (?, 0, ?, ?, ?, ?)",
      from.id, uname, fullName, now(), link).run();
  } catch (e) {
    if (/UNIQUE|constraint/i.test(String(e))) {
      const p2 = await db(env, "SELECT link FROM trials WHERE user_id = ?", from.id).first();
      if (p2) return { already: true, link: p2.link, info: s.trial_info };
    }
    throw e;
  }
  return { ok: true, link, info: s.trial_info };
}

async function sendTrial(env, from) {
  const r = await trialClaim(env, from);
  const kb = { inline_keyboard: [
    [{ text: "🛍 خرید سرویس", callback_data: "menu:buy" }],
    [{ text: "↩️ برگرد به منوی اصلی", callback_data: "menu:new" }],
  ] };
  if (r.error) return send(env, from.id, `${r.error}`, { reply_markup: kb });
  const m = /^([a-z0-9]+):\/\//i.exec(r.link);
  const scheme = m ? m[1].toLowerCase() : "";
  const isSub = scheme === "http" || scheme === "https";
  const text =
    (r.already ? "ℹ️ تست رایگانت را قبلاً گرفته‌ای (هر نفر یک‌بار). این همان کانفیگ تستِ توست:\n\n" : "🎁 <b>تست رایگان شما آماده است!</b>\n\n") +
    "<blockquote><b>📋 اطلاعات تست</b>\n" +
    `${r.info ? "🔋 " + esc(r.info) : "🔋 حجم و مدت تست محدود است"}\n` +
    `📡 پروتکل: ${esc(isSub ? "V2Ray" : scheme.toUpperCase() || "V2Ray")}</blockquote>\n\n` +
    `<blockquote><b>🔗 لینک اتصال</b>\n\n🌐 ${isSub ? "subscription" : esc(scheme)} : <code>${esc(r.link)}</code></blockquote>\n\n` +
    "<i>با لمس لینک، خودکار کپی می‌شود. اگر از کیفیت راضی بودی از «خرید سرویس» ادامه بده 💎</i>";
  return sendHtml(env, from.id, text, { reply_markup: kb });
}
// ====================================================================
// شارژ کیف پول از مینی‌اپ — همان منطق دکمه‌ی «شارژ کیف پول» در ربات
// ====================================================================

async function topupFromMini(request, env) {
  const AR = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { ...JSON_H, ...SEC_H, ...corsHeaders(request, env) } });
  try {
    const user = await userFromInitData(request.headers.get("Authorization"), env);
    if (!user) return AR({ ok: false, error: "unauthorized" }, 401);
    await ensureSchema(env);
    if (await limited(env, `api:tu:${user.id}`, 5, 600)) return AR({ ok: false, error: "تعداد درخواست‌ها زیاد است. کمی بعد امتحان کن." }, 429);

    const raw = await request.text();
    if (raw.length > 300) return AR({ ok: false, error: "درخواست نامعتبر است." }, 413);
    let body;
    try { body = JSON.parse(raw); } catch { return AR({ ok: false, error: "درخواست نامعتبر است." }, 400); }

    const s = await getSettings(env);
    const amount = toInt(String(body.amount ?? ""));
    const min = Number(s.min_topup);
    if (!amount || amount < min || amount > 50_000_000) {
      return AR({ ok: false, error: `مبلغ باید بین ${toman(min)} و ${toman(50_000_000)} باشد.` }, 400);
    }
    if (!s.pay_info) return AR({ ok: false, error: "شماره کارت هنوز تنظیم نشده است." }, 400);

    await topupAmount(env, user, String(amount)); // همان پیام ربات: شماره کارت + عکس رسید
    return AR({ ok: true });
  } catch (e) {
    console.error("topup failed:", (e && e.stack) || e);
    return AR({ ok: false, error: "خطای سرور" }, 500);
  }
}

// ---------- تیکت پشتیبانی ----------

async function createTicket(env, from, text) {
  await touchUser(env, from);
  const open = await db(env, "SELECT COUNT(*) AS n FROM tickets WHERE user_id = ? AND status <> 'closed'", from.id).first();
  if (open.n >= TICKET_MAX_OPEN) return { error: `تو همین الان ${fa(TICKET_MAX_OPEN)} تیکت باز داری. اول منتظر پاسخ بمون یا یکی‌شون رو ببند.` };
  const ts = now();
  const fullName = [from.first_name, from.last_name].filter(Boolean).join(" ").slice(0, 100);
  const subject = text.length > 60 ? text.slice(0, 60) + "…" : text;
  let id = null;
  for (let i = 0; i < 4 && !id; i++) {
    const code = randomCode();
    try {
      await db(env, "INSERT INTO tickets (ticket_id, user_id, username, full_name, subject, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'open', ?, ?)",
        code, from.id, from.username || null, fullName, subject, ts, ts).run();
      id = code;
    } catch (e) { if (!/UNIQUE|constraint/i.test(String(e))) throw e; }
  }
  if (!id) return { error: "ثبت تیکت ناموفق بود. دوباره امتحان کن." };
  await db(env, "INSERT INTO ticket_messages (ticket_id, sender, text, created_at) VALUES (?, 'user', ?, ?)", id, text, ts).run();
  await notifyAdminsTicket(env, id, from, text, true);
  return { id };
}

async function ticketAddMessage(env, ticketId, userId, text, sender) {
  const t = await db(env, "SELECT * FROM tickets WHERE ticket_id = ? AND user_id = ?", ticketId, userId).first();
  if (!t) return { error: "تیکت پیدا نشد." };
  if (t.status === "closed") return { error: "این تیکت بسته شده؛ برای ادامه یک تیکت جدید بزن." };
  const ts = now();
  await db(env, "INSERT INTO ticket_messages (ticket_id, sender, text, created_at) VALUES (?, ?, ?, ?)", ticketId, sender, text, ts).run();
  await db(env, "UPDATE tickets SET status = 'open', updated_at = ? WHERE ticket_id = ?", ts, ticketId).run();
  await notifyAdminsTicket(env, ticketId, { id: userId, username: t.username, first_name: t.full_name }, text, false);
  return { ok: true };
}

async function notifyAdminsTicket(env, ticketId, from, text, isNew) {
  const name = from.first_name || (await db(env, "SELECT full_name FROM tickets WHERE ticket_id = ?", ticketId).first())?.full_name || "کاربر";
  const header = isNew ? `🎫 تیکت جدید #${ticketId}` : `✉️ پیام جدید در تیکت #${ticketId}`;
  const caption = `${header}\n\n👤 ${name}${from.username ? " (@" + from.username + ")" : ""}\n🆔 ${from.id}\n\n${text}`.slice(0, 3900);
  const kb = { inline_keyboard: [[
    { text: "✍️ پاسخ", callback_data: `tka:r:${ticketId}` },
    { text: "✅ بستن", callback_data: `tka:x:${ticketId}` },
  ]] };
  await Promise.all(adminIds(env).map((a) => send(env, a, caption, { reply_markup: kb })));
}

async function sendTicketAnswerToUser(env, ticketId, text) {
  const t = await getTicket(env, ticketId);
  if (!t) return;
  return send(env, t.user_id, `✍️ پاسخ پشتیبانی برای تیکت #${ticketId}:\n\n${text}`, {
    reply_markup: { inline_keyboard: [[{ text: "↩️ مشاهده و پاسخ", callback_data: `tk:v:${ticketId}` }]] },
  });
}

const getTicket = (env, id) => db(env, "SELECT * FROM tickets WHERE ticket_id = ?", String(id)).first();

async function ticketListView(env, userId) {
  const { results } = await db(env, "SELECT ticket_id, subject, status, updated_at FROM tickets WHERE user_id = ? ORDER BY updated_at DESC LIMIT 15", userId).all();
  const rows = results.map((t) => {
    const icon = t.status === "closed" ? "⚪️" : t.status === "answered" ? "🟢" : "🟡";
    return [{ text: `${icon} #${t.ticket_id} · ${t.subject}`, callback_data: `tk:v:${t.ticket_id}` }];
  });
  rows.push([{ text: "➕ ثبت تیکت جدید", callback_data: "tk:new" }]);
  rows.push([{ text: "↩️ برگرد به منوی اصلی", callback_data: "menu:home" }]);
  const text = results.length
    ? "🎫 تیکت‌های پشتیبانی\n\n🟡 باز   🟢 پاسخ داده شد   ⚪️ بسته"
    : "هنوز تیکتی ثبت نکرده‌ای.";
  return { text, kb: { inline_keyboard: rows } };
}

async function ticketDetailView(env, ticket) {
  const { results: msgs } = await db(env, "SELECT sender, text, created_at FROM ticket_messages WHERE ticket_id = ? ORDER BY id", ticket.ticket_id).all();
  const lines = [`🎫 تیکت #${ticket.ticket_id} — ${TICKET_STATUS_FA[ticket.status] || ticket.status}`, ""];
  for (const m of msgs) lines.push(`${m.sender === "admin" ? "👨‍💻 پشتیبانی" : "👤 تو"}:\n${m.text}\n`);
  const rows = [];
  if (ticket.status !== "closed") {
    rows.push([{ text: "✍️ ارسال پیام", callback_data: `tk:r:${ticket.ticket_id}` }]);
    rows.push([{ text: "✅ بستن تیکت", callback_data: `tk:x:${ticket.ticket_id}` }]);
  }
  rows.push([{ text: "📋 همه‌ی تیکت‌ها", callback_data: "tk:l" }]);
  return { text: lines.join("\n").slice(0, 4000), kb: { inline_keyboard: rows } };
}

async function ticketCallback(cb, env, arg, arg2) {
  const id = cb.from.id;
  if (arg === "l") { const v = await ticketListView(env, id); await answer(env, cb); return send(env, id, v.text, { reply_markup: v.kb }); }
  if (arg === "new") {
    const open = await db(env, "SELECT COUNT(*) AS n FROM tickets WHERE user_id = ? AND status <> 'closed'", id).first();
    if (open.n >= TICKET_MAX_OPEN) return answer(env, cb, `حداکثر ${TICKET_MAX_OPEN} تیکت باز مجاز است.`, true);
    await setState(env, id, "tknew");
    await answer(env, cb);
    return send(env, id, "🎫 موضوع و توضیح مشکلت رو در یک پیام بنویس و بفرست.\nبرای انصراف: /cancel");
  }
  if (arg === "v") {
    const t = await getTicket(env, arg2);
    if (!t || (t.user_id !== id && !isAdmin(env, id))) return answer(env, cb, "این تیکت پیدا نشد.", true);
    const v = await ticketDetailView(env, t);
    await answer(env, cb);
    return send(env, id, v.text, { reply_markup: v.kb });
  }
  if (arg === "r") {
    const t = await getTicket(env, arg2);
    if (!t || t.user_id !== id || t.status === "closed") return answer(env, cb, "این تیکت قابل پاسخ نیست.", true);
    await setState(env, id, "tkreply", String(arg2));
    await answer(env, cb);
    return send(env, id, "پیامت رو بفرست.\nبرای انصراف: /cancel");
  }
  if (arg === "x") {
    const r = await db(env, "UPDATE tickets SET status = 'closed', updated_at = ? WHERE ticket_id = ? AND user_id = ? AND status <> 'closed'", now(), arg2, id).run();
    if (!r.meta?.changes) return answer(env, cb, "این تیکت قابل بستن نیست.", true);
    return answer(env, cb, "تیکت بسته شد.");
  }
  return answer(env, cb, "درخواست نامعتبر است.", true);
}

async function ticketCreateFromText(env, from, text) {
  await clearState(env, from.id);
  const r = await createTicket(env, from, text.trim().slice(0, 1500));
  if (r.error) return send(env, from.id, r.error);
  return send(env, from.id, `✅ تیکت #${r.id} ثبت شد. به‌زودی پشتیبانی پاسخ می‌ده.`, {
    reply_markup: { inline_keyboard: [[{ text: "📋 تیکت‌های من", callback_data: "tk:l" }]] },
  });
}

async function ticketReplyFromText(env, from, ticketId, text, isAdmin) {
  await clearState(env, from.id);
  text = text.trim().slice(0, 1500);
  if (!text) return send(env, from.id, "متن خالی است.");
  if (isAdmin) {
    const t = await getTicket(env, ticketId);
    if (!t) return send(env, from.id, "تیکت پیدا نشد.");
    const ts = now();
    await db(env, "INSERT INTO ticket_messages (ticket_id, sender, text, created_at) VALUES (?, 'admin', ?, ?)", ticketId, text, ts).run();
    await db(env, "UPDATE tickets SET status = 'answered', updated_at = ? WHERE ticket_id = ?", ts, ticketId).run();
    await sendTicketAnswerToUser(env, ticketId, text);
    await admSyncKey(env, `ticket:${ticketId}`, `✍️ پاسخ داده شد توسط ${from.first_name || from.id}`, "ticket-reply").catch(() => {});
    return send(env, from.id, `✅ پاسخ برای تیکت #${ticketId} ارسال شد.`);
  }
  const r = await ticketAddMessage(env, ticketId, from.id, text, "user");
  if (r.error) return send(env, from.id, r.error);
  return send(env, from.id, "✅ پیام ارسال شد.");
}

async function ticketAdminCallback(cb, env, data) {
  const [, action, id] = data.split(":");
  if (action === "r") {
    await setState(env, cb.from.id, "tkadm", String(id));
    await answer(env, cb);
    return send(env, cb.from.id, `✍️ پاسخت رو برای تیکت #${id} بفرست.\nبرای انصراف: /cancel`);
  }
  if (action === "x") {
    const r = await db(env, "UPDATE tickets SET status = 'closed', updated_at = ? WHERE ticket_id = ?", now(), id).run();
    if (!r.meta?.changes) return answer(env, cb, "تیکت پیدا نشد.", true);
    const t = await getTicket(env, id);
    if (t) await send(env, t.user_id, `ℹ️ تیکت #${id} توسط پشتیبانی بسته شد.`);
    return answer(env, cb, "بسته شد.");
  }
  return answer(env, cb, "درخواست نامعتبر است.", true);
}

async function sendTicketQueue(env, id) {
  const { results } = await db(env, "SELECT ticket_id, subject, status, user_id, username, full_name FROM tickets WHERE status <> 'closed' ORDER BY updated_at LIMIT 15").all();
  if (!results.length) return send(env, id, "✅ تیکت بازی وجود ندارد.");
  for (const t of results) {
    await send(env, id, `🎫 #${t.ticket_id} · ${TICKET_STATUS_FA[t.status]}\n👤 ${t.full_name || "—"}${t.username ? " (@" + t.username + ")" : ""}\n📝 ${t.subject}`, {
      reply_markup: { inline_keyboard: [[
        { text: "✍️ پاسخ", callback_data: `tka:r:${t.ticket_id}` },
        { text: "✅ بستن", callback_data: `tka:x:${t.ticket_id}` },
      ]] },
    });
  }
}

// ---------- پیام همگانی ----------

async function startBroadcast(env, id) {
  const n = await db(env, "SELECT COUNT(*) AS n FROM users").first();
  await setState(env, id, "bcnew");
  return send(env, id,
    `📢 پیام همگانی\n\nهر نوع پیام (متن، استیکر، عکس، ویدیو، فایل و...) رو همین‌جا بفرست؛ عیناً همون برای همه‌ی ${fa(n.n)} کاربر ربات ارسال می‌شه.\nبرای انصراف: /cancel`);
}

async function broadcastCapture(env, m) {
  await clearState(env, m.from.id);
  const n = await db(env, "SELECT COUNT(*) AS n FROM users").first();
  const r = await db(env,
    "INSERT INTO broadcasts (kind, from_chat_id, from_message_id, total, status, created_at, created_by) VALUES ('copy', ?, ?, ?, 'draft', ?, ?)",
    m.chat.id, m.message_id, n.n, now(), m.from.id).run();
  const bid = r.meta.last_row_id;
  return send(env, m.from.id, `همین پیام بالا برای همه‌ی ${fa(n.n)} کاربر ربات ارسال بشه؟`, {
    reply_markup: { inline_keyboard: [[
      { text: "✅ بله، برای همه بفرست", callback_data: `bc:go:${bid}` },
      { text: "❌ انصراف", callback_data: `bc:no:${bid}` },
    ]] },
  });
}

async function broadcastCallback(cb, env, data) {
  const [, action, raw] = data.split(":");
  const bid = toInt(raw);
  const b = bid && (await db(env, "SELECT * FROM broadcasts WHERE id = ?", bid).first());
  if (!b) return answer(env, cb, "این درخواست پیدا نشد.", true);
  const chatId = cb.message.chat.id, msgId = cb.message.message_id;

  if (action === "no") {
    if (b.status === "draft") await db(env, "UPDATE broadcasts SET status = 'cancelled' WHERE id = ?", b.id).run();
    await tg(env, "editMessageReplyMarkup", { chat_id: chatId, message_id: msgId, reply_markup: { inline_keyboard: [] } });
    return answer(env, cb, "لغو شد.");
  }

  if (action === "stop") {
    await db(env, "UPDATE broadcasts SET status = 'cancelled' WHERE id = ? AND status = 'sending'", b.id).run();
    await bcProgressEdit(env, b.id, "⏹ ارسال متوقف شد.");
    if (!(b.prog_chat_id === chatId && b.prog_msg_id === msgId)) await tg(env, "editMessageText", { chat_id: chatId, message_id: msgId, text: await bcProgressText(env, b.id, "⏹ ارسال متوقف شد."), reply_markup: { inline_keyboard: [] } });
    return answer(env, cb, "متوقف شد.");
  }

  if (action === "more") {
    if (b.status !== "sending") return answer(env, cb, b.status === "done" ? "ارسال تمام شده است." : "این ارسال فعال نیست.", true);
    await bcKick(env, b.id, chatId);
    return answer(env, cb, "ارسال خودکار ادامه دارد.");
  }

  if (action !== "go") return answer(env, cb, "درخواست نامعتبر است.", true);
  if (b.status !== "draft") return answer(env, cb, "این پیام قبلاً پردازش شده.", true);

  // تبدیل اتمیک draft به sending؛ اگر دو بار زده شود فقط یک‌بار شروع می‌شود
  const started = await db(env, "UPDATE broadcasts SET status = 'sending' WHERE id = ? AND status = 'draft'", b.id).run();
  if (!started.meta?.changes) return answer(env, cb, "این پیام قبلاً پردازش شده.", true);
  await tg(env, "editMessageReplyMarkup", { chat_id: chatId, message_id: msgId, reply_markup: { inline_keyboard: [] } });
  await answer(env, cb, "شروع شد؛ وقتی تمام شد خبرت می‌کنم.");
  await bcKick(env, b.id, chatId);
}

// ارسال پیام همگانی: دسته‌ای و قابل‌ادامه
// روی پلن رایگان Cloudflare هر اجرا حداکثر ۵۰ درخواست بیرونی دارد، پس هر اجرا فقط یک دسته (پیش‌فرض ۳۵ نفر) می‌فرستد.
// پیشرفت در جدول broadcasts ذخیره می‌شود و کران (هر دقیقه) یا دکمه‌ی «ادامه» دسته‌ی بعدی را می‌فرستد.
// روی پلن Paid می‌شود متغیر BROADCAST_CHUNK را بزرگ‌تر گذاشت (مثلاً 500).
const bcChunkSize = (env) => {
  const n = Number(env.BROADCAST_CHUNK);
  return Number.isInteger(n) && n >= 1 ? Math.min(n, 90) : 40;
};
const bcSleep = (ms) => new Promise((res) => setTimeout(res, ms));
const bcParseErrors = (s) => { try { const o = JSON.parse(s || "{}"); return o && typeof o === "object" ? o : {}; } catch { return {}; } };

// یک ارسال؛ خروجی: { ok } یا { ok:false, code, desc } یا { stop:true, wait } وقتی باید دسته را همین‌جا متوقف کرد (سقف درخواست یا ۴۲۹)
async function bcSendOne(env, b, uid) {
  const isCopy = b.kind === "copy";
  const body = isCopy
    ? { chat_id: uid, from_chat_id: b.from_chat_id, message_id: b.from_message_id }
    : { chat_id: uid, text: b.content, parse_mode: "HTML" };
  try {
    const r = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${isCopy ? "copyMessage" : "sendMessage"}`, {
      method: "POST", headers: JSON_H, body: JSON.stringify(body), signal: AbortSignal.timeout(10000),
    });
    const j = await r.json().catch(() => null);
    if (j && j.ok) return { ok: true };
    const code = Number(j && j.error_code) || r.status || 0;
    if (code === 429) return { ok: false, stop: true, wait: Math.min(Math.max(Number(j && j.parameters && j.parameters.retry_after) || 1, 1), 60) * 1000 };
    return { ok: false, code, desc: String((j && j.description) || "") };
  } catch (e) {
    const msg = String((e && e.message) || e);
    if (/subrequest/i.test(msg)) return { ok: false, stop: true, wait: 0 };
    return { ok: false, code: 0, desc: msg };
  }
}

function bcErrKey(r) {
  if (r.code === 403) return "403";
  if (r.code === 400 && /chat not found|user is deactivated|PEER_ID_INVALID/i.test(r.desc || "")) return "gone";
  if (!r.code) return "net";
  return "other";
}
const BC_ERR_FA = {
  "403": "بلاک کرده یا هرگز این ربات را استارت نزده",
  gone: "حساب پیدا نشد یا حذف شده",
  net: "خطای شبکه",
  other: "سایر خطاها (مثلاً متن نامعتبر)",
};

async function bcProgressText(env, bid, head) {
  const b = await db(env, "SELECT * FROM broadcasts WHERE id = ?", bid).first();
  const left = await db(env, "SELECT COUNT(*) AS n FROM users WHERE user_id > ? AND bc_blocked = 0", b.last_user_id || 0).first();
  return `📢 پیام همگانی #${b.id}\n${head}\n\n✅ موفق: ${fa(b.sent)}\n❌ ناموفق: ${fa(b.failed)}\n⏳ باقی‌مانده: ${fa(b.status === "sending" ? left.n + bcParseIds(b.retry_ids).length : 0)} کاربر`;
}
const bcKeyboard = (id) => [[{ text: "⏹ توقف", callback_data: `bc:stop:${id}` }]];

function bcFinalText(b, sent, failed, errs) {
  const lines = [`📢 پیام همگانی تمام شد.`, `✅ ارسال موفق: ${fa(sent)}`, `❌ ناموفق: ${fa(failed)}`];
  for (const k of Object.keys(BC_ERR_FA)) if (errs[k]) lines.push(`   • ${BC_ERR_FA[k]}: ${fa(errs[k])}`);
  const skipped = Math.max(0, (b.total || 0) - sent - failed);
  if (skipped) lines.push(`⏭ ردشده (در ارسال‌های قبلی بلاک/غیرقابل‌دسترس بودند): ${fa(skipped)}`);
  return lines.join("\n");
}

const bcParseIds = (x) => { try { const a = JSON.parse(x || "[]"); return Array.isArray(a) ? a.map(Number).filter((n) => Number.isInteger(n) && n > 0) : []; } catch { return []; } };

// یک دسته را می‌فرستد. خروجی: { done, busy, sent, failed, total } (sent/failed تجمعی)
// هر کاربر فقط وقتی «انجام‌شده» حساب می‌شود که نتیجه‌ی قطعی گرفته باشد (موفق یا خطای دائمی).
// کسی که ۴۲۹ یا سقف درخواست گرفته در retry_ids ذخیره می‌شود و دسته‌ی بعد اول او را می‌فرستد؛
// بنابراین هیچ‌کس دوبار پیام نمی‌گیرد و هیچ‌کس جا نمی‌افتد.
async function bcProcess(env, bid) {
  await ensureSchema(env);
  const t0 = Date.now();
  const claim = await db(env, "UPDATE broadcasts SET lock_until = ? WHERE id = ? AND status = 'sending' AND lock_until <= ?", t0 + 60000, bid, t0).run();
  if (!claim.meta?.changes) {
    const cur = await db(env, "SELECT * FROM broadcasts WHERE id = ?", bid).first();
    return { busy: !!cur && cur.status === "sending", done: !!cur && cur.status === "done", sent: cur?.sent || 0, failed: cur?.failed || 0, total: cur?.total || 0 };
  }
  const b = await db(env, "SELECT * FROM broadcasts WHERE id = ?", bid).first();
  const size = bcChunkSize(env);
  let last = b.last_user_id || 0;
  const retry = bcParseIds(b.retry_ids);
  const fetchLimit = Math.max(0, size - retry.length);
  const fresh = fetchLimit
    ? (await env.DB.prepare("SELECT user_id FROM users WHERE user_id > ? AND bc_blocked = 0 ORDER BY user_id LIMIT ?").bind(last, fetchLimit).all()).results.map((r) => r.user_id)
    : [];
  const list = [...retry.map((id) => ({ id, retry: true })), ...fresh.map((id) => ({ id, retry: false }))];

  let sent = 0, failed = 0, stopped = false, wait = 0;
  const errs = bcParseErrors(b.errors);
  const blocked = [], doneIds = new Set(), deferred = new Set();
  const BATCH = 10, DELAY_MS = 350; // حدود ۱۵-۲۰ پیام در ثانیه؛ زیر سقف تلگرام
  for (let i = 0; i < list.length && !stopped; i += BATCH) {
    const batch = list.slice(i, i + BATCH);
    const res = await Promise.all(batch.map((u) => bcSendOne(env, b, u.id)));
    for (let k = 0; k < batch.length; k++) {
      const r = res[k], u = batch[k];
      if (!u.retry) last = Math.max(last, u.id); // کل این دسته بررسی شده؛ نشانگر از آن رد می‌شود
      if (r.stop) { stopped = true; wait = Math.max(wait, r.wait || 0); deferred.add(u.id); continue; }
      doneIds.add(u.id);
      if (r.ok) sent++;
      else {
        failed++;
        const key = bcErrKey(r);
        errs[key] = (errs[key] || 0) + 1;
        if (key === "403" || key === "gone") blocked.push(u.id);
      }
    }
    if (!stopped && i + BATCH < list.length) await bcSleep(DELAY_MS);
  }
  const retryNext = [...new Set([...retry.filter((id) => !doneIds.has(id)), ...deferred])];

  for (let i = 0; i < blocked.length; i += 90) { // سقف D1: ۱۰۰ پارامتر در هر کوئری
    const part = blocked.slice(i, i + 90);
    await db(env, `UPDATE users SET bc_blocked = 1 WHERE user_id IN (${part.map(() => "?").join(",")})`, ...part).run();
  }

  let done = false;
  if (!stopped && !retryNext.length) {
    if (fetchLimit && fresh.length < fetchLimit) done = true;
    else done = !(await db(env, "SELECT 1 AS x FROM users WHERE user_id > ? AND bc_blocked = 0 LIMIT 1", last).first());
  }
  const totalSent = (b.sent || 0) + sent, totalFailed = (b.failed || 0) + failed;
  const retryJson = JSON.stringify(retryNext);
  const upd = await db(env,
    "UPDATE broadcasts SET sent = ?, failed = ?, last_user_id = ?, errors = ?, retry_ids = ?, updated_at = ?, lock_until = ?, status = ? WHERE id = ? AND status = 'sending'",
    totalSent, totalFailed, last, JSON.stringify(errs), retryJson, now(), stopped ? Date.now() + wait : 0, done ? "done" : "sending", b.id).run();
  if (!upd.meta?.changes) { // در حین ارسال لغو شده؛ فقط شمارنده‌ها ذخیره شوند
    await db(env, "UPDATE broadcasts SET sent = ?, failed = ?, last_user_id = ?, errors = ?, retry_ids = ?, updated_at = ?, lock_until = 0 WHERE id = ?",
      totalSent, totalFailed, last, JSON.stringify(errs), retryJson, now(), b.id).run();
    await bcProgressEdit(env, b.id, "⏹ ارسال متوقف شد.");
    return { done: false, cancelled: true, sent: totalSent, failed: totalFailed, total: b.total || 0 };
  }
  if (done) {
    if (!(await bcProgressEdit(env, b.id, "✅ ارسال تمام شد."))) {
      const to = b.created_by || superAdminId(env);
      if (to) await send(env, to, bcFinalText(b, totalSent, totalFailed, errs));
    }
  } else {
    await bcProgressEdit(env, b.id, "⏳ در حال ارسال…");
  }
  return { done, sent: totalSent, failed: totalFailed, total: b.total || 0 };
}

// کران: اگر ارسالی نیمه‌کاره است، یک دسته‌ی دیگر بفرست
async function bcTick(env) {
  await ensureSchema(env);
  const row = await db(env, "SELECT id FROM broadcasts WHERE status = 'sending' AND lock_until <= ? ORDER BY id LIMIT 1", Date.now()).first();
  if (row) await bcContinue(env, row.id);
}

// پیام پیشرفت زنده را ویرایش می‌کند؛ در پایان ✅ و بدون دکمه می‌شود.
// خروجی false یعنی پیام پیشرفت وجود ندارد/پاک شده و فرستنده باید خودش خبر بدهد.
async function bcProgressEdit(env, bid, head) {
  const b = await db(env, "SELECT * FROM broadcasts WHERE id = ?", bid).first().catch(() => null);
  if (!b || !b.prog_chat_id || !b.prog_msg_id) return false;
  const j = await tgInner(env, "editMessageText", {
    chat_id: b.prog_chat_id, message_id: b.prog_msg_id,
    text: await bcProgressText(env, bid, head),
    reply_markup: { inline_keyboard: b.status === "sending" ? bcKeyboard(b.id) : [] },
  });
  if (!j.ok && /message to edit not found|message_id_invalid|chat not found/i.test(j.description || "")) {
    await db(env, "UPDATE broadcasts SET prog_chat_id = NULL, prog_msg_id = NULL WHERE id = ?", bid).run().catch(() => {});
    return false;
  }
  return !!j.ok;
}

// شروع/ازسرگیری ارسال: اگر پیام پیشرفت نیست می‌سازد، بعد یک دسته می‌فرستد و زنجیره را راه می‌اندازد.
async function bcKick(env, bid, chatId) {
  await ensureSchema(env);
  const b = await db(env, "SELECT * FROM broadcasts WHERE id = ?", bid).first();
  if (!b) return { done: false };
  if (chatId && !b.prog_msg_id) {
    const m = await send(env, chatId,
      await bcProgressText(env, bid, "⏳ ارسال شروع شد و خودکار ادامه پیدا می‌کند."),
      { reply_markup: { inline_keyboard: bcKeyboard(bid) } });
    if (m?.result?.message_id) {
      await db(env, "UPDATE broadcasts SET prog_chat_id = ?, prog_msg_id = ? WHERE id = ?",
        chatId, m.result.message_id, bid).run();
    }
  }
  return bcContinue(env, bid);
}

// یک دسته + زنجیره‌ی خودکار: اجرای بعدی از راه بایندینگ SELF (سرویس بایندینگ به همین Worker).
// fetch عمومی به خود Worker زنجیره را راه نمی‌اندازد؛ حتماً SELF لازم است.
// اگر SELF نباشد یا خطا بدهد، کران هر دقیقه (bcTick) ارسال را ادامه می‌دهد: ۴۰ نفر در دقیقه.
async function bcContinue(env, bid) {
  const r = await bcProcess(env, bid);
  if (r.done || r.busy || r.cancelled) return r;
  if (env.SELF && env.WEBHOOK_SECRET) {
    try {
      const res = await env.SELF.fetch("https://self/internal/bc-continue", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-bc-secret": env.WEBHOOK_SECRET },
        body: JSON.stringify({ id: bid }),
      });
      if (!res.ok) console.error("bc self-chain status:", res.status);
    } catch (e) {
      console.error("bc self-chain failed:", String(e));
    }
  }
  return r;
}

// هر دقیقه: هشدار انقضا (۶ ساعت قبل، فقط یک‌بار)، پنهان‌کردن سرویس‌های منقضی از لیست،
// و پاک‌سازی پیام‌های همگام‌سازی ادمین‌های قدیمی‌تر از ۷ روز.
// سرویس قطع نمی‌شود؛ فقط از «سرویس‌های من» و مینی‌اپ (هر دو hidden = 0 را نشان می‌دهند) می‌رود.
async function svcTick(env) {
  await ensureSchema(env);
  const t = now();
  const soon = new Date(Date.now() + 6 * 3600e3).toISOString().slice(0, 19);

  // هشدار: اول اتمیک علامت می‌خورد تا حتی با اجرای هم‌زمان کران، دوبار ارسال نشود
  const { results: warn } = await db(env,
    `SELECT order_id, user_id, plan_name, expires_at FROM orders
     WHERE status = 'delivered' AND hidden = 0 AND expiry_warned = 0
       AND expires_at IS NOT NULL AND expires_at > ? AND expires_at <= ?
     ORDER BY expires_at LIMIT 20`, t, soon).all();
  for (const o of warn) {
    const claim = await db(env,
      "UPDATE orders SET expiry_warned = 1 WHERE order_id = ? AND expiry_warned = 0", o.order_id).run();
    if (!claim.meta?.changes) continue;
    await send(env, o.user_id,
      `⏰ سرویس ${svcName(o)}${o.plan_name ? ` (${o.plan_name})` : ""} حدود ۶ ساعت دیگر منقضی می‌شود.\n` +
      `⏳ تاریخ انقضا: ${jdt(o.expires_at)}\n` +
      `برای ادامه‌ی اتصال، قبل از انقضا یک سرویس جدید بخر.`,
      { reply_markup: { inline_keyboard: [[{ text: "🛍 خرید سرویس", callback_data: "menu:buy" }]] } });
  }

  // پنهان‌سازی: تحویل‌شده‌ی منقضی + سفارش‌های منقضی/لغوشده‌ی هنوز قابل‌مشاهده
  // expires_at خالی (بدون محدودیت زمانی) دست نمی‌خورد.
  await db(env,
    `UPDATE orders SET hidden = 1 WHERE hidden = 0 AND (
       (status = 'delivered' AND expires_at IS NOT NULL AND expires_at <= ?)
       OR status IN ('expired', 'cancelled')
     )`, t).run();

  // پیام‌های تصمیم‌گیری ادمین‌ها فقط ۷ روز نگه داشته می‌شوند
  await db(env, "DELETE FROM admin_msgs WHERE ts < ?", Math.floor(Date.now() / 1000) - 7 * 86400).run();
}


// ---------- نمایندگی ----------
// درخواست نمایندگی (برند/راه ارتباط/فروش تقریبی/توضیح) ← تأیید فقط ادمین اصلی ←
// پنل نماینده: خرید گروهی از کیف پول با تخفیف نمایندگی (جای کد تخفیف)، سقف خرید روزانه،
// آمار فروش و سهم، تست سهمیه‌ای. مدیریت نمایندگان: ربات + مینی‌اپ + پنل وب، فقط ادمین اصلی.

const _repSchemas = new WeakSet();
let _repIds = new Set(); // آیدی نمایندگان فعال برای mainMenu هم‌زمان (بدون کوئری)
let _repIdsAt = 0;

async function ensureRep(env) {
  if (_repSchemas.has(env.DB)) return;
  await repMigrate(env);
  _repSchemas.add(env.DB);
}

async function repMigrate(env) {
  const run = (sql) => env.DB.prepare(sql).run().catch((e) => console.error("rep migrate:", String(e), sql.slice(0, 80)));
  await run(`CREATE TABLE IF NOT EXISTS rep_requests (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, username TEXT, full_name TEXT, brand TEXT NOT NULL, contact TEXT NOT NULL, sales TEXT NOT NULL, note TEXT, status TEXT NOT NULL DEFAULT 'pending', created_at TEXT, decided_by INTEGER, decided_at TEXT)`);
  await run(`CREATE TABLE IF NOT EXISTS reps (user_id INTEGER PRIMARY KEY, brand TEXT NOT NULL DEFAULT '', contact TEXT NOT NULL DEFAULT '', discount INTEGER NOT NULL DEFAULT 0, daily_limit INTEGER NOT NULL DEFAULT 20, bulk_max INTEGER NOT NULL DEFAULT 10, active INTEGER NOT NULL DEFAULT 1, trial_enabled INTEGER NOT NULL DEFAULT 0, trial_limit INTEGER NOT NULL DEFAULT 0, trial_period TEXT NOT NULL DEFAULT 'forever', created_at TEXT, updated_at TEXT)`);
  await addMissingColumns(env, "reps", {
    discount: "INTEGER NOT NULL DEFAULT 0",
    daily_limit: "INTEGER NOT NULL DEFAULT 20",
    bulk_max: "INTEGER NOT NULL DEFAULT 10",
    active: "INTEGER NOT NULL DEFAULT 1",
    trial_enabled: "INTEGER NOT NULL DEFAULT 0",
    trial_limit: "INTEGER NOT NULL DEFAULT 0",
    trial_period: "TEXT NOT NULL DEFAULT 'forever'",
  });
  await run(`CREATE TABLE IF NOT EXISTS rep_trials (id INTEGER PRIMARY KEY AUTOINCREMENT, rep_user_id INTEGER NOT NULL, synthetic_id INTEGER, link TEXT, created_at TEXT)`);
  await run(`CREATE UNIQUE INDEX IF NOT EXISTS uq_rep_req_pending ON rep_requests(user_id) WHERE status = 'pending'`);
  await run(`CREATE INDEX IF NOT EXISTS idx_rep_req_status ON rep_requests(status, created_at)`);
  await run(`CREATE INDEX IF NOT EXISTS idx_rep_trials_rep ON rep_trials(rep_user_id, created_at)`);
  await refreshRepIds(env, true).catch(() => {});
}

async function refreshRepIds(env, force = false) {
  if (!force && Date.now() - _repIdsAt < 60000) return _repIds;
  const { results } = await env.DB.prepare("SELECT user_id FROM reps WHERE active = 1").all();
  _repIds = new Set(results.map((r) => r.user_id));
  _repIdsAt = Date.now();
  return _repIds;
}

// اعتبارسنجی فرم نمایندگی؛ خروجی مقدار تمیز است یا "" یعنی نامعتبر.
// toEn همیشه رشته برمی‌گرداند (ارقام فارسی/عربی ← انگلیسی) و روی آن Number نمی‌زنیم.
function repNameOk(raw) {
  const s = toEn(String(raw ?? "")).replace(/\s+/g, " ").trim();
  if (s.length < 3 || s.length > 40) return "";
  if ((s.match(/[A-Za-z\u0600-\u06FF]/g) || []).length < 3) return "";
  if (/https?:|www\.|t\.me|@/i.test(s)) return "";
  if (/[^A-Za-z0-9\u0600-\u06FF\s\u200c.\-]/.test(s)) return "";
  if (/(.)\1{3,}/.test(s.replace(/\s/g, ""))) return "";
  return s;
}

function repContactOk(raw) {
  const s = toEn(String(raw ?? "")).trim();
  let m = s.match(/^@([A-Za-z][A-Za-z0-9_]{4,31})$/);
  if (m) return "@" + m[1];
  m = s.match(/^(?:https?:\/\/)?(?:t\.me|telegram\.me)\/([A-Za-z][A-Za-z0-9_]{4,31})\/?$/i);
  if (m) return "@" + m[1];
  m = s.replace(/[\s\-()]/g, "").match(/^(?:\+98|0098|98|0)?(9\d{9})$/);
  if (m) return "0" + m[1];
  if (s.length <= 80 && /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(s)) return s.toLowerCase();
  return "";
}

const repSalesOk = (raw) => {
  const s = cleanText(toEn(String(raw ?? "")), 60);
  return s && /\d/.test(s) ? s : "";
};

async function getRep(env, uid) {
  await ensureRep(env);
  return db(env, "SELECT * FROM reps WHERE user_id = ? AND active = 1", uid).first();
}

const repDay = () => now().slice(0, 10);
const repMonth = () => now().slice(0, 7);

// خریدهای امروز نماینده که سقف روزانه را مصرف می‌کنند (لغو/منقضی/ردشده آزاد می‌شود)
async function repCapUsed(env, uid) {
  const r = await db(env,
    "SELECT COUNT(*) AS n FROM orders WHERE user_id = ? AND substr(created_at, 1, 10) = ? AND status NOT IN ('cancelled','expired','rejected')",
    uid, repDay()).first();
  return r.n;
}

async function repStats(env, uid) {
  await ensureRep(env);
  const q = (where, ...a) => db(env,
    `SELECT COUNT(*) AS n, COALESCE(SUM(price_amount), 0) AS sum FROM orders
     WHERE user_id = ? AND status = 'delivered' ${where}`, uid, ...a).first();
  const at = "substr(COALESCE(delivered_at, created_at), 1, ";
  const [today, month, total, all] = await Promise.all([
    q(`AND ${at}10) = ?`, repDay()),
    q(`AND ${at}7) = ?`, repMonth()),
    q(""),
    db(env, "SELECT COUNT(*) AS n, COALESCE(SUM(price_amount), 0) AS sum FROM orders WHERE status = 'delivered'").first(),
  ]);
  return {
    today, month, total, all,
    share: total.n && all.n ? Math.round((total.n / all.n) * 1000) / 10 : 0,
    share_sum: total.sum && all.sum ? Math.round((total.sum / all.sum) * 1000) / 10 : 0,
  };
}

const repUnitPrice = (plan, rep) =>
  Math.max(plan.price - Math.floor((plan.price * rep.discount) / 100), Math.min(plan.price, 1000));

// ثبت درخواست نمایندگی (مشترک ربات و مینی‌اپ) + اطلاع به همه‌ی ادمین‌ها
async function repApply(env, from, f) {
  await ensureRep(env);
  await touchUser(env, from);
  if (await getRep(env, from.id)) return { error: "تو همین الان نماینده‌ای؛ از «👑 پنل نمایندگی» استفاده کن." };
  const brand = repNameOk(f?.brand);
  if (!brand) return { error: "نام برند معتبر نیست (۳ تا ۴۰ حرف، بدون لینک و نشانه).", field: "brand" };
  const contact = repContactOk(f?.contact);
  if (!contact) return { error: "راه ارتباط معتبر نیست؛ @آیدی تلگرام، لینک t.me، موبایل یا ایمیل بفرست.", field: "contact" };
  const sales = repSalesOk(f?.sales);
  if (!sales) return { error: "فروش تقریبی را با عدد بنویس (مثلاً: ماهی ۲۰ تا).", field: "sales" };
  const note = cleanText(f?.note || "", 300);
  const fullName = [from.first_name, from.last_name].filter(Boolean).join(" ").slice(0, 100);
  let id;
  try {
    const r = await db(env,
      "INSERT INTO rep_requests (user_id, username, full_name, brand, contact, sales, note, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)",
      from.id, from.username || null, fullName, brand, contact, sales, note || null, now()).run();
    id = r.meta.last_row_id;
  } catch (e) {
    if (/UNIQUE|constraint/i.test(String(e))) return { error: "درخواست نمایندگی‌ات همین الان در انتظار بررسی است." };
    throw e;
  }
  const text =
    `🤝 درخواست نمایندگی جدید #${id}\n\n` +
    `👤 ${fullName || "—"}${from.username ? " (@" + from.username + ")" : ""} · ${from.id}\n` +
    `🏷 برند: ${brand}\n📞 راه ارتباط: ${contact}\n📈 فروش تقریبی: ${sales}` +
    (note ? `\n📝 توضیح: ${note}` : "") +
    `\n\nتأیید/رد فقط با ادمین اصلی است؛ پیش‌فرض‌ها: تخفیف ۰٪، سقف روزانه ۲۰، خرید گروهی حداکثر ۱۰.`;
  await Promise.all(adminIds(env).map((a) => send(env, a, text, {
    reply_markup: { inline_keyboard: [[
      { text: "✅ تأیید نمایندگی", callback_data: `radm:reqok:${id}` },
      { text: "❌ رد درخواست", callback_data: `radm:reqno:${id}` },
    ]] },
  }).catch(() => {})));
  return { ok: true, id };
}

// تأیید/رد درخواست؛ actor = 0 یعنی پنل وب (معادل ادمین اصلی)
async function repDecide(env, actor, reqId, approve) {
  await ensureRep(env);
  if (actor !== 0 && actor !== superAdminId(env)) return { ok: false, error: "تأیید نمایندگی فقط با ادمین اصلی است." };
  const req = await db(env, "SELECT * FROM rep_requests WHERE id = ?", toInt(reqId)).first();
  if (!req) return { ok: false, error: "درخواست پیدا نشد." };
  const r = await db(env,
    "UPDATE rep_requests SET status = ?, decided_by = ?, decided_at = ? WHERE id = ? AND status = 'pending'",
    approve ? "approved" : "rejected", actor, now(), req.id).run();
  if (!r.meta?.changes) return { ok: false, error: "این درخواست قبلاً بررسی شده است." };
  if (approve) {
    // پیش‌فرض‌ها ۰٪ / ۲۰ / ۱۰؛ اگر قبلاً نماینده بوده و حذف شده، تنظیمات قبلی‌اش می‌ماند
    await db(env,
      `INSERT INTO reps (user_id, brand, contact, discount, daily_limit, bulk_max, active, trial_enabled, trial_limit, trial_period, created_at, updated_at)
       VALUES (?, ?, ?, 0, 20, 10, 1, 0, 0, 'forever', ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET brand = excluded.brand, contact = excluded.contact, active = 1, updated_at = excluded.updated_at`,
      req.user_id, req.brand, req.contact, now(), now()).run();
    await refreshRepIds(env, true).catch(() => {});
    await send(env, req.user_id,
      "🎉 درخواست نمایندگی‌ات تأیید شد!\n\nاز منوی اصلی «👑 پنل نمایندگی» را بزن: خرید گروهی از کیف پول، آمار فروش و سهمت آنجاست.\nتخفیف نمایندگی روی همه‌ی خریدهایت خودکار اعمال می‌شود و جای کد تخفیف را می‌گیرد.").catch(() => {});
  } else {
    await send(env, req.user_id, "❌ درخواست نمایندگی‌ات تأیید نشد. اگر اشتباه شده، با پشتیبانی تماس بگیر.").catch(() => {});
  }
  return { ok: true, approved: !!approve, user_id: req.user_id };
}

const repInt = (v, min, max) => {
  if (v === undefined || v === null || String(v).trim() === "") return undefined;
  const n = toInt(v);
  return n === null || n < min || n > max ? null : n;
};

// ویرایش تنظیمات نماینده (تخفیف/سقف روزانه/سقف خرید گروهی/فعال)؛ فقط فیلدهای فرستاده‌شده
async function repUpdate(env, actor, uid, f) {
  await ensureRep(env);
  if (actor !== 0 && actor !== superAdminId(env)) return { ok: false, error: "تغییر تنظیمات نماینده فقط با ادمین اصلی است." };
  const target = toInt(uid);
  if (!target || !(await db(env, "SELECT user_id FROM reps WHERE user_id = ?", target).first()))
    return { ok: false, error: "نماینده پیدا نشد." };
  const vals = {
    discount: repInt(f?.discount, 0, 90),
    daily_limit: repInt(f?.daily_limit, 0, 1000),
    bulk_max: repInt(f?.bulk_max, 1, 20),
    active: f?.active === undefined ? undefined : (f.active === true || f.active === 1 || f.active === "1" ? 1 : 0),
  };
  const sets = [], args = [];
  for (const [k, v] of Object.entries(vals)) {
    if (v === null) return { ok: false, error: "مقدار نامعتبر است (تخفیف ۰ تا ۹۰، سقف روزانه ۰ تا ۱۰۰۰، خرید گروهی ۱ تا ۲۰)." };
    if (v !== undefined) { sets.push(`${k} = ?`); args.push(v); }
  }
  if (!sets.length) return { ok: false, error: "چیزی برای ذخیره نیست." };
  await db(env, `UPDATE reps SET ${sets.join(", ")}, updated_at = ? WHERE user_id = ?`, ...args, now(), target).run();
  await refreshRepIds(env, true).catch(() => {});
  return { ok: true, rep: await db(env, "SELECT * FROM reps WHERE user_id = ?", target).first() };
}

// تنظیم تست سهمیه‌ای نماینده: اجازه گرفتن تست + تعداد + دوره‌ی سهمیه
async function repTrialUpdate(env, actor, uid, f) {
  await ensureRep(env);
  if (actor !== 0 && actor !== superAdminId(env)) return { ok: false, error: "تغییر تنظیمات تست فقط با ادمین اصلی است." };
  const target = toInt(uid);
  if (!target || !(await db(env, "SELECT user_id FROM reps WHERE user_id = ?", target).first()))
    return { ok: false, error: "نماینده پیدا نشد." };
  const limit = repInt(f?.trial_limit, 0, 1000);
  if (limit === null) return { ok: false, error: "تعداد تست مجاز باید بین ۰ تا ۱۰۰۰ باشد." };
  const period = f?.trial_period === undefined ? undefined : String(f.trial_period);
  if (period !== undefined && !["forever", "daily", "monthly"].includes(period))
    return { ok: false, error: "دوره‌ی سهمیه‌ی تست نامعتبر است." };
  const sets = [], args = [];
  if (f?.trial_enabled !== undefined) {
    sets.push("trial_enabled = ?");
    args.push(f.trial_enabled === true || f.trial_enabled === 1 || f.trial_enabled === "1" ? 1 : 0);
  }
  if (limit !== undefined) { sets.push("trial_limit = ?"); args.push(limit); }
  if (period !== undefined) { sets.push("trial_period = ?"); args.push(period); }
  if (!sets.length) return { ok: false, error: "چیزی برای ذخیره نیست." };
  await db(env, `UPDATE reps SET ${sets.join(", ")}, updated_at = ? WHERE user_id = ?`, ...args, now(), target).run();
  return { ok: true, rep: await db(env, "SELECT * FROM reps WHERE user_id = ?", target).first() };
}

async function repDelete(env, actor, uid) {
  await ensureRep(env);
  if (actor !== 0 && actor !== superAdminId(env)) return { ok: false, error: "حذف نماینده فقط با ادمین اصلی است." };
  const target = toInt(uid);
  const r = target && (await db(env, "DELETE FROM reps WHERE user_id = ?", target).run());
  if (!r?.meta?.changes) return { ok: false, error: "نماینده پیدا نشد." };
  await refreshRepIds(env, true).catch(() => {});
  await send(env, target, "ℹ️ نمایندگی تو توسط مدیریت حذف شد. سرویس‌ها و موجودی کیف پولت سر جایش است؛ خرید بعدی مثل کاربر عادی حساب می‌شود.").catch(() => {});
  return { ok: true };
}

// پیام همگانی فقط برای نمایندگان فعال (متن ساده؛ برای تعداد زیاد سقف ساب‌ریکوئست را ببین)
async function repBroadcast(env, actor, text) {
  await ensureRep(env);
  if (actor !== 0 && actor !== superAdminId(env)) return { ok: false, error: "ارسال به نمایندگان فقط با ادمین اصلی است." };
  const body = String(text || "").trim();
  if (!body || body.length > 3500) return { ok: false, error: "متن پیام خالی یا خیلی طولانی است (حداکثر ۳۵۰۰ کاراکتر)." };
  const { results } = await env.DB.prepare("SELECT user_id FROM reps WHERE active = 1 ORDER BY user_id").all();
  let sent = 0, failed = 0;
  for (let i = 0; i < results.length; i += 10) {
    const batch = results.slice(i, i + 10);
    const rs = await Promise.all(batch.map((x) =>
      send(env, x.user_id, `📢 پیام مدیریت برای نمایندگان:\n\n${body}`).catch(() => ({ ok: false }))));
    for (const r of rs) r?.ok ? sent++ : failed++;
    if (i + 10 < results.length) await bcSleep(350);
  }
  return { ok: true, sent, failed, total: results.length };
}

async function repAdminData(env) {
  await ensureRep(env);
  const [reqs, reps] = await Promise.all([
    env.DB.prepare("SELECT * FROM rep_requests WHERE status = 'pending' ORDER BY created_at LIMIT 50").all(),
    env.DB.prepare(
      `SELECT r.*, u.full_name AS name, u.username, u.balance FROM reps r
       LEFT JOIN users u ON u.user_id = r.user_id ORDER BY r.created_at`).all(),
  ]);
  const items = [];
  for (const rep of reps.results) items.push({ ...rep, stats: await repStats(env, rep.user_id) });
  for (const it of items) { it.today = it.stats.today.n; it.month = it.stats.month.n; it.total = it.stats.total.n; it.share = it.stats.share; }
  return { requests: reqs.results, pending: reqs.results, reps: items };
}

// عملیات مشترک مدیریت نمایندگان: ربات، مینی‌اپ و پنل وب
// decide: {id=شماره درخواست, approve} | update/delete/trialupdate: {id=آیدی نماینده, ...} | bcast: {text}
async function repAdminAction(env, actor, body) {
  const a = String(body?.action || "");
  if (a === "decide") return repDecide(env, actor, body.id, body.approve === true || body.approve === 1 || body.approve === "1");
  if (a === "update") return repUpdate(env, actor, body.id ?? body.user_id, body);
  if (a === "trialupdate") return repTrialUpdate(env, actor, body.id ?? body.user_id, body);
  if (a === "delete") return repDelete(env, actor, body.id ?? body.user_id);
  if (a === "bcast") return repBroadcast(env, actor, body.text);
  return { ok: false, error: "عملیات نامعتبر است." };
}

// خرید گروهی نماینده از کیف پول: حلقه‌ی ترتیبی روی createOrder (سقف روزانه داخل خودش است)
async function repBulkBuy(env, from, planIdRaw, qtyRaw) {
  const rep = await getRep(env, from.id);
  if (!rep) return { error: "نماینده نیستی." };
  const qty = toInt(qtyRaw);
  if (!qty || qty < 1) return { error: "تعداد معتبر نیست." };
  if (qty > rep.bulk_max) return { error: `حداکثر خرید هم‌زمان ${fa(rep.bulk_max)} عدد است.` };
  const used = await repCapUsed(env, from.id);
  if (used + qty > rep.daily_limit)
    return { error: `سقف خرید روزانه نمایندگی شما تمام شده است (باقی‌مانده‌ی امروز: ${fa(Math.max(0, rep.daily_limit - used))} عدد).` };
  const planId = toInt(planIdRaw);
  const plan = planId && (await db(env, "SELECT * FROM plans WHERE plan_id = ? AND active = 1", planId).first());
  const cat = plan && (await getCategory(env, plan.category));
  if (!plan || !cat || !cat.active) return { error: "بسته‌ی انتخاب‌شده معتبر نیست یا دیگر فعال نیست." };
  const unit = repUnitPrice(plan, rep);
  const me = await db(env, "SELECT balance FROM users WHERE user_id = ?", from.id).first();
  if ((me?.balance || 0) < unit * qty)
    return { error: `موجودی کیف پول کافی نیست. مبلغ کل ${toman(unit * qty)} و موجودی تو ${toman(me?.balance || 0)} است.` };
  const orders = [];
  let error = "";
  for (let i = 0; i < qty; i++) {
    const r = await createOrder(env, from, plan.plan_id, null, true, { skipRate: true, quiet: true });
    if (r.error) { error = r.error; break; }
    const o = await getOrder(env, r.orderId);
    orders.push({ id: r.orderId, name: r.name, price: r.price, final: r.finalPrice, delivered: !!r.delivered, link: o?.status === "delivered" ? o.subscription_link : null });
  }
  return {
    ok: !error, error: error || undefined, orders, unit,
    total: orders.reduce((s, o) => s + (o.final || 0), 0),
  };
}

// ---------- تست سهمیه‌ای نماینده ----------
async function repTrialInfo(env, rep) {
  if (!rep) return null;
  const where = rep.trial_period === "daily" ? "AND substr(created_at, 1, 10) = ?"
    : rep.trial_period === "monthly" ? "AND substr(created_at, 1, 7) = ?" : "";
  const arg = rep.trial_period === "daily" ? repDay() : rep.trial_period === "monthly" ? repMonth() : null;
  const r = await db(env,
    `SELECT COUNT(*) AS n FROM rep_trials WHERE rep_user_id = ? AND link IS NOT NULL ${where}`,
    rep.user_id, ...(arg ? [arg] : [])).first();
  return {
    enabled: !!rep.trial_enabled, limit: rep.trial_limit, period: rep.trial_period,
    used: r.n, remaining: rep.trial_enabled ? Math.max(0, rep.trial_limit - r.n) : 0,
  };
}

const REP_PERIOD_FA = { forever: "همیشگی", daily: "روزانه", monthly: "ماهانه" };

// هر تست با آیدی مصنوعی منفی (-rep_trials.id) از trialClaim گرفته می‌شود تا
// محدودیت «هر نفر یک تست» و مسیر انبار/پنل دست نخورد؛ سهمیه این‌جا کنترل می‌شود.
async function repTrialClaim(env, from, qtyRaw) {
  const rep = await getRep(env, from.id);
  if (!rep) return { error: "نماینده نیستی." };
  const info = await repTrialInfo(env, rep);
  if (!info.enabled || !info.limit) return { error: "گرفتن تست برای نمایندگی تو فعال نیست." };
  const qty = toInt(qtyRaw);
  if (!qty || qty < 1) return { error: "تعداد معتبر نیست." };
  if (qty > info.remaining)
    return { error: `سهمیه‌ی تستت تمام شده است (باقی‌مانده: ${fa(info.remaining)} از ${fa(info.limit)}، دوره: ${REP_PERIOD_FA[info.period]}).` };
  if (await limited(env, `repTrial:${from.id}`, 5, 60)) return { error: "درخواست‌ها زیاد است. کمی صبر کن." };
  const links = [];
  let error = "";
  for (let i = 0; i < qty; i++) {
    const ins = await db(env, "INSERT INTO rep_trials (rep_user_id, created_at) VALUES (?, ?)", from.id, now()).run();
    const rid = ins.meta.last_row_id;
    const synth = -rid;
    await db(env, "UPDATE rep_trials SET synthetic_id = ? WHERE id = ?", synth, rid).run();
    let r;
    try {
      r = await trialClaim(env, { id: synth, username: from.username || null, first_name: rep.brand || "نماینده", last_name: "" });
    } catch (e) {
      await db(env, "DELETE FROM rep_trials WHERE id = ?", rid).run();
      throw e;
    }
    if (r.error || !r.link) {
      await db(env, "DELETE FROM rep_trials WHERE id = ?", rid).run(); // سهمیه مصرف نشد
      error = r.error || "تست در دسترس نیست.";
      break;
    }
    await db(env, "UPDATE rep_trials SET link = ? WHERE id = ?", r.link, rid).run();
    links.push(r.link);
  }
  const after = await repTrialInfo(env, rep);
  return { ok: !error, error: error || undefined, links, remaining: after.remaining };
}

// ---------- فرم درخواست نمایندگی (ربات؛ ۴ فیلد، توضیح قابل رد کردن) ----------
const REP_FORM_PROMPTS = {
  1: "🤝 درخواست نمایندگی\n\n۱ از ۴ — نام برندت را بفرست (۳ تا ۴۰ حرف، بدون لینک).\nبرای انصراف: /cancel",
  2: "۲ از ۴ — راه ارتباطت را بفرست: @آیدی تلگرام، لینک t.me، شماره موبایل یا ایمیل.",
  3: "۳ از ۴ — فروش تقریبی‌ات چقدر است؟ با عدد بنویس (مثلاً: ماهی ۲۰ تا).",
  4: "۴ از ۴ — اگر توضیحی داری بفرست، وگرنه دکمه‌ی «رد کردن» را بزن.",
};

async function repFormStart(env, from) {
  if (await getRep(env, from.id)) return repPanel(env, from);
  await ensureRep(env);
  const pend = await db(env, "SELECT id FROM rep_requests WHERE user_id = ? AND status = 'pending'", from.id).first();
  if (pend) return send(env, from.id, "⏳ درخواست نمایندگی‌ات در انتظار بررسی مدیریت است؛ نتیجه همین‌جا خبر داده می‌شود.");
  await setState(env, from.id, "repform", JSON.stringify({ step: 1 }));
  return send(env, from.id, REP_FORM_PROMPTS[1]);
}

async function repFormFinish(env, from, f) {
  await clearState(env, from.id);
  const r = await repApply(env, from, f);
  if (r.error) return send(env, from.id, r.error, { reply_markup: mainMenu(env, isAdmin(env, from.id), from.id) });
  return send(env, from.id, "✅ درخواست نمایندگی‌ات ثبت شد و برای مدیریت ارسال شد.\nنتیجه‌ی بررسی همین‌جا بهت خبر داده می‌شود.",
    { reply_markup: mainMenu(env, isAdmin(env, from.id), from.id) });
}

async function repFormText(env, m, st, text) {
  const from = m.from;
  let f;
  try { f = JSON.parse(st.payload || "{}"); } catch { f = { step: 1 }; }
  const again = (msg) => send(env, from.id, `${msg}\n\n${REP_FORM_PROMPTS[f.step] || ""}`,
    f.step === 4 ? { reply_markup: { inline_keyboard: [[{ text: "⏭ رد کردن توضیح", callback_data: "rep:skip" }]] } } : {});
  if (f.step === 1) {
    const brand = repNameOk(text);
    if (!brand) return again("نام برند معتبر نیست (۳ تا ۴۰ حرف، حداقل ۳ حرف، بدون لینک و نشانه‌ی اضافه).");
    f = { step: 2, brand };
  } else if (f.step === 2) {
    const contact = repContactOk(text);
    if (!contact) return again("راه ارتباط معتبر نیست؛ @آیدی تلگرام، لینک t.me، موبایل (۰۹…) یا ایمیل بفرست.");
    f = { ...f, step: 3, contact };
  } else if (f.step === 3) {
    const sales = repSalesOk(text);
    if (!sales) return again("فروش تقریبی را با عدد بنویس (مثلاً: ماهی ۲۰ تا).");
    f = { ...f, step: 4, sales };
    await setState(env, from.id, "repform", JSON.stringify(f));
    return send(env, from.id, REP_FORM_PROMPTS[4],
      { reply_markup: { inline_keyboard: [[{ text: "⏭ رد کردن توضیح", callback_data: "rep:skip" }]] } });
  } else if (f.step === 4) {
    return repFormFinish(env, from, { ...f, note: text.trim() === "-" ? "" : text });
  } else {
    await clearState(env, from.id);
    return send(env, from.id, "از دکمه‌های منو استفاده کن 👇", { reply_markup: mainMenu(env, isAdmin(env, from.id), from.id) });
  }
  await setState(env, from.id, "repform", JSON.stringify(f));
  return send(env, from.id, REP_FORM_PROMPTS[f.step]);
}

// ---------- پنل نماینده (ربات) ----------
async function repPanelView(env, from) {
  const rep = await getRep(env, from.id);
  if (!rep) return null;
  const [stats, used, me, trial] = await Promise.all([
    repStats(env, from.id), repCapUsed(env, from.id),
    db(env, "SELECT balance FROM users WHERE user_id = ?", from.id).first(),
    repTrialInfo(env, rep),
  ]);
  const text =
    `👑 پنل نمایندگی${rep.brand ? " · " + rep.brand : ""}\n\n` +
    `🏷 تخفیف نمایندگی: ${fa(rep.discount)}٪ (روی همه‌ی خریدها، جای کد تخفیف)\n` +
    `💰 موجودی کیف پول: ${toman(me?.balance || 0)}\n` +
    `🧾 خرید امروز: ${fa(used)} از سقف ${fa(rep.daily_limit)} (باقی‌مانده ${fa(Math.max(0, rep.daily_limit - used))})\n` +
    `📦 خرید گروهی: حداکثر ${fa(rep.bulk_max)} عدد در هر بار\n` +
    (trial.enabled ? `🎁 تست سهمیه‌ای: ${fa(trial.remaining)} باقی‌مانده از ${fa(trial.limit)} (${REP_PERIOD_FA[trial.period]})\n` : "") +
    `\n📊 آمار فروش (تحویل‌شده)\n` +
    `امروز: ${fa(stats.today.n)} عدد · ${toman(stats.today.sum)}\n` +
    `این ماه: ${fa(stats.month.n)} عدد · ${toman(stats.month.sum)}\n` +
    `کل: ${fa(stats.total.n)} عدد · ${toman(stats.total.sum)}\n` +
    `سهم تو از فروش کل: ${fa(stats.share)}٪ تعداد · ${fa(stats.share_sum)}٪ مبلغ`;
  const rows = [
    [{ text: "🛒 خرید گروهی از کیف پول", callback_data: "rep:bulk" }],
    [{ text: "🛍 خرید تکی (با تخفیف نمایندگی)", callback_data: "menu:buy" }],
  ];
  if (trial.enabled && trial.limit) rows.push([{ text: `🎁 گرفتن تست (${fa(trial.remaining)} باقی‌مانده)`, callback_data: "rep:trial" }]);
  rows.push([{ text: "💰 کیف پول و شارژ", callback_data: "menu:wallet" }, { text: "🔄 بروزرسانی", callback_data: "rep:panel" }]);
  rows.push([{ text: "↩️ منوی اصلی", callback_data: "menu:home" }]);
  return { text, kb: { inline_keyboard: rows } };
}

async function repPanel(env, from) {
  const v = await repPanelView(env, from);
  if (!v) return repFormStart(env, from);
  return send(env, from.id, v.text, { reply_markup: v.kb });
}

const repQtyRows = (max, cb) => {
  const rows = [];
  for (let i = 1; i <= max; i += 5)
    rows.push(Array.from({ length: Math.min(5, max - i + 1) }, (_, k) => ({ text: fa(i + k), callback_data: cb(i + k) })));
  return rows;
};

async function repCallback(cb, env, data) {
  const from = cb.from, id = from.id;
  const parts = data.split(":");
  const act = parts[1];
  const edit = (text, kb) => editAny(env, cb, text, kb);

  if (act === "apply") { await answer(env, cb); return repFormStart(env, from); }
  if (act === "skip") {
    const st = await getState(env, id);
    if (!st || st.kind !== "repform") return answer(env, cb, "فرمی در جریان نیست.", true);
    let f; try { f = JSON.parse(st.payload || "{}"); } catch { f = {}; }
    if (f.step !== 4) return answer(env, cb, "اول فیلدهای قبلی را کامل کن.", true);
    await answer(env, cb);
    return repFormFinish(env, from, { ...f, note: "" });
  }
  if (act === "panel") {
    const v = await repPanelView(env, from);
    if (!v) { await answer(env, cb); return repFormStart(env, from); }
    await edit(v.text, v.kb);
    return answer(env, cb);
  }

  const rep = await getRep(env, id);
  if (!rep) return answer(env, cb, "نماینده نیستی؛ اول درخواست نمایندگی بده.", true);

  if (act === "bulk") {
    const cats = await getCategories(env, true);
    const rows = cats.map((c) => [{ text: catLabel(c), callback_data: `rep:cat:${c.key}` }]);
    rows.push([{ text: "↩️ پنل نمایندگی", callback_data: "rep:panel" }]);
    await edit("🛒 خرید گروهی\nنوع سرویس را انتخاب کن:", { inline_keyboard: rows });
    return answer(env, cb);
  }
  if (act === "cat") {
    const cat = await getCategory(env, parts[2]);
    if (!cat || !cat.active) return answer(env, cb, "این دسته دیگر موجود نیست.", true);
    const { results } = await db(env, "SELECT * FROM plans WHERE category = ? AND active = 1 ORDER BY unlimited, gb, days", cat.key).all();
    const rows = results.map((p) => [{
      text: `${planBadge(p)}${planTitle(p)} · ${fa(repUnitPrice(p, rep))} تومان${rep.discount ? " (با تخفیف نمایندگی)" : ""}`,
      callback_data: `rep:plan:${p.plan_id}`,
    }]);
    rows.push([{ text: "↩️ بازگشت", callback_data: "rep:bulk" }]);
    await edit(`🛒 خرید گروهی · ${catLabel(cat)}\nبسته را انتخاب کن:`, { inline_keyboard: rows });
    return answer(env, cb);
  }
  if (act === "plan") {
    const plan = await db(env, "SELECT * FROM plans WHERE plan_id = ? AND active = 1", toInt(parts[2])).first();
    if (!plan) return answer(env, cb, "این بسته دیگر موجود نیست.", true);
    const left = rep.daily_limit - (await repCapUsed(env, id));
    if (left <= 0) return answer(env, cb, "سقف خرید روزانه نمایندگی شما تمام شده است", true);
    const max = Math.min(rep.bulk_max, left);
    const rows = repQtyRows(max, (q) => `rep:buy:${plan.plan_id}:${q}`);
    rows.push([{ text: "↩️ بازگشت", callback_data: `rep:cat:${plan.category}` }]);
    await edit(`📦 ${planTitle(plan)}\n💰 قیمت هر عدد برای تو: ${toman(repUnitPrice(plan, rep))}${rep.discount ? ` (قیمت عادی ${toman(plan.price)})` : ""}\nچند عدد؟ (حداکثر ${fa(max)})`,
      { inline_keyboard: rows });
    return answer(env, cb);
  }
  if (act === "buy") {
    const plan = await db(env, "SELECT * FROM plans WHERE plan_id = ? AND active = 1", toInt(parts[2])).first();
    const qty = toInt(parts[3]);
    if (!plan || !qty) return answer(env, cb, "درخواست نامعتبر است.", true);
    const unit = repUnitPrice(plan, rep);
    const me = await db(env, "SELECT balance FROM users WHERE user_id = ?", id).first();
    await edit(
      `🛒 تأیید خرید گروهی\n\n📦 ${planTitle(plan)} × ${fa(qty)}\n💰 هر عدد: ${toman(unit)}\n🧾 مبلغ کل از کیف پول: ${toman(unit * qty)}\n💳 موجودی تو: ${toman(me?.balance || 0)}`,
      { inline_keyboard: [
        [{ text: "✅ پرداخت از کیف پول و تحویل", callback_data: `rep:go:${plan.plan_id}:${qty}` }],
        [{ text: "↩️ بازگشت", callback_data: `rep:plan:${plan.plan_id}` }],
      ] });
    return answer(env, cb);
  }
  if (act === "go") {
    await answer(env, cb, "در حال خرید و تحویل…");
    const r = await repBulkBuy(env, from, parts[2], parts[3]);
    if (!r.orders?.length) return send(env, id, `❌ ${r.error || "خرید انجام نشد."}`,
      { reply_markup: { inline_keyboard: [[{ text: "👑 پنل نمایندگی", callback_data: "rep:panel" }]] } });
    const lines = r.orders.map((o, i) =>
      `${fa(i + 1)}. کد ${o.id}${o.link ? `\n<code>${esc(o.link)}</code>` : " · ⏳ در انتظار تحویل"}`);
    return sendHtml(env, id,
      `✅ ${fa(r.orders.length)} سرویس خریداری شد · مبلغ کل ${toman(r.total)}\n\n${lines.join("\n\n")}` +
      (r.error ? `\n\n⚠️ ادامه‌ی خرید متوقف شد: ${esc(r.error)}` : ""),
      { reply_markup: { inline_keyboard: [[{ text: "👑 پنل نمایندگی", callback_data: "rep:panel" }]] } });
  }
  if (act === "trial") {
    const info = await repTrialInfo(env, rep);
    if (!info.enabled || !info.limit) return answer(env, cb, "گرفتن تست برای نمایندگی تو فعال نیست.", true);
    if (!info.remaining) return answer(env, cb, "سهمیه‌ی تستت تمام شده است.", true);
    const qtys = [1, 2, 3, 5, 10].filter((q) => q <= info.remaining);
    if (!qtys.includes(info.remaining) && info.remaining <= 20) qtys.push(info.remaining);
    const rows = [qtys.map((q) => ({ text: `${fa(q)} تست`, callback_data: `rep:trialgo:${q}` }))];
    rows.push([{ text: "↩️ پنل نمایندگی", callback_data: "rep:panel" }]);
    await edit(`🎁 گرفتن تست\nسهمیه: ${fa(info.remaining)} باقی‌مانده از ${fa(info.limit)} (${REP_PERIOD_FA[info.period]})\nچند تست می‌خواهی؟`,
      { inline_keyboard: rows });
    return answer(env, cb);
  }
  if (act === "trialgo") {
    await answer(env, cb, "در حال ساخت تست…");
    const r = await repTrialClaim(env, from, parts[2]);
    if (!r.links?.length) return send(env, id, `❌ ${r.error || "تست ساخته نشد."}`);
    return sendHtml(env, id,
      `🎁 ${fa(r.links.length)} تست آماده است (باقی‌مانده‌ی سهمیه: ${fa(r.remaining)}):\n\n` +
      r.links.map((l, i) => `${fa(i + 1)}. <code>${esc(l)}</code>`).join("\n\n") +
      (r.error ? `\n\n⚠️ ادامه متوقف شد: ${esc(r.error)}` : ""),
      { reply_markup: { inline_keyboard: [[{ text: "👑 پنل نمایندگی", callback_data: "rep:panel" }]] } });
  }
  return answer(env, cb, "درخواست نامعتبر است.", true);
}

// ---------- مدیریت نمایندگان (ربات؛ فقط ادمین اصلی) ----------
async function repAdminListView(env) {
  const d = await repAdminData(env);
  const rows = [];
  for (const r of d.requests)
    rows.push([{ text: `🤝 درخواست #${r.id} · ${r.brand} · ${r.user_id}`, callback_data: `radm:req:${r.id}` }]);
  for (const r of d.reps)
    rows.push([{ text: `👑 ${r.brand || r.name || "نماینده"} · ${r.user_id} · تخفیف ${fa(r.discount)}٪${r.active ? "" : " (غیرفعال)"}`, callback_data: `radm:rep:${r.user_id}` }]);
  rows.push([{ text: "📢 پیام به همه‌ی نمایندگان", callback_data: "radm:bcast" }]);
  rows.push([{ text: "↩️ پنل مدیریت", callback_data: "adm:home" }]);
  const text = "👑 مدیریت نمایندگان\n\n" +
    `🤝 درخواست در انتظار: ${fa(d.requests.length)}\n👑 نماینده: ${fa(d.reps.length)}` +
    (d.requests.length || d.reps.length ? "\n\nبرای بررسی یا ویرایش، یکی را انتخاب کن:" : "\n\nفعلاً درخواستی نیست.");
  return { text, kb: { inline_keyboard: rows } };
}

async function repAdminDetailView(env, uid) {
  await ensureRep(env);
  const rep = await db(env, "SELECT * FROM reps WHERE user_id = ?", uid).first();
  if (!rep) return null;
  const [stats, u, trial] = await Promise.all([
    repStats(env, uid),
    db(env, "SELECT full_name, username, balance FROM users WHERE user_id = ?", uid).first(),
    repTrialInfo(env, rep),
  ]);
  const text =
    `👑 نماینده ${uid}\n` +
    `🏷 برند: ${rep.brand || "—"} · 📞 ${rep.contact || "—"}\n` +
    `👤 ${u?.full_name || "—"}${u?.username ? " (@" + u.username + ")" : ""} · موجودی ${toman(u?.balance || 0)}\n` +
    `وضعیت: ${rep.active ? "🟢 فعال" : "🔴 غیرفعال"}\n\n` +
    `🏷 تخفیف نمایندگی: ${fa(rep.discount)}٪\n🧾 سقف خرید روزانه: ${fa(rep.daily_limit)}\n📦 سقف خرید گروهی: ${fa(rep.bulk_max)}\n` +
    `🎁 تست: ${trial.enabled ? "فعال" : "غیرفعال"} · سهمیه ${fa(rep.trial_limit)} (${REP_PERIOD_FA[rep.trial_period]}) · باقی‌مانده ${fa(trial.remaining)}\n\n` +
    `📊 فروش تحویل‌شده: امروز ${fa(stats.today.n)} · این ماه ${fa(stats.month.n)} · کل ${fa(stats.total.n)} عدد (${toman(stats.total.sum)}) · سهم ${fa(stats.share)}٪`;
  const kb = { inline_keyboard: [
    [{ text: "✏️ تخفیف ٪", callback_data: `radm:set:${uid}:discount` }, { text: "✏️ سقف روزانه", callback_data: `radm:set:${uid}:daily_limit` }],
    [{ text: "✏️ سقف خرید گروهی", callback_data: `radm:set:${uid}:bulk_max` }, { text: rep.active ? "🔴 غیرفعال کردن" : "🟢 فعال کردن", callback_data: `radm:tog:${uid}` }],
    [{ text: trial.enabled ? "🎁 بستن اجازه‌ی تست" : "🎁 اجازه گرفتن تست", callback_data: `radm:ttog:${uid}` }, { text: "✏️ تعداد تست مجاز", callback_data: `radm:set:${uid}:trial_limit` }],
    [{ text: `🔁 دوره سهمیه تست: ${REP_PERIOD_FA[rep.trial_period]}`, callback_data: `radm:tper:${uid}` }],
    [{ text: "🗑 حذف نماینده", callback_data: `radm:del:${uid}` }],
    [{ text: "↩️ لیست نمایندگان", callback_data: "radm:list" }],
  ] };
  return { text, kb };
}

const REP_SET_PROMPTS = {
  discount: "درصد تخفیف نمایندگی را بفرست (۰ تا ۹۰؛ ۰ یعنی بدون تخفیف).",
  daily_limit: "سقف خرید روزانه را بفرست (۰ تا ۱۰۰۰؛ ۰ یعنی خرید بسته است).",
  bulk_max: "سقف خرید گروهی در هر بار را بفرست (۱ تا ۲۰).",
  trial_limit: "تعداد تست مجاز در هر دوره را بفرست (۰ تا ۱۰۰۰).",
};

async function repAdminCallback(cb, env, data) {
  const actor = cb.from.id;
  if (actor !== superAdminId(env)) return answer(env, cb, "مدیریت نمایندگان فقط با ادمین اصلی است.", true);
  const parts = data.split(":");
  const act = parts[1];
  const edit = (text, kb) => editAny(env, cb, text, kb);
  const showList = async (toast) => {
    const v = await repAdminListView(env);
    await edit(v.text, v.kb);
    return answer(env, cb, toast || "");
  };
  const showDetail = async (uid, toast) => {
    const v = await repAdminDetailView(env, uid);
    if (!v) return showList("نماینده پیدا نشد.");
    await edit(v.text, v.kb);
    return answer(env, cb, toast || "");
  };

  if (act === "list") return showList();
  if (act === "req") {
    await ensureRep(env);
    const r = await db(env, "SELECT * FROM rep_requests WHERE id = ?", toInt(parts[2])).first();
    if (!r) return answer(env, cb, "درخواست پیدا نشد.", true);
    await edit(
      `🤝 درخواست نمایندگی #${r.id} (${r.status === "pending" ? "در انتظار" : r.status})\n\n👤 ${r.full_name || "—"}${r.username ? " (@" + r.username + ")" : ""} · ${r.user_id}\n🏷 برند: ${r.brand}\n📞 راه ارتباط: ${r.contact}\n📈 فروش تقریبی: ${r.sales}` +
      (r.note ? `\n📝 توضیح: ${r.note}` : ""),
      { inline_keyboard: r.status === "pending" ? [
        [{ text: "✅ تأیید (۰٪ / سقف ۲۰ / گروهی ۱۰)", callback_data: `radm:reqok:${r.id}` }],
        [{ text: "❌ رد درخواست", callback_data: `radm:reqno:${r.id}` }],
        [{ text: "↩️ لیست نمایندگان", callback_data: "radm:list" }],
      ] : [[{ text: "↩️ لیست نمایندگان", callback_data: "radm:list" }]] });
    return answer(env, cb);
  }
  if (act === "reqok" || act === "reqno") {
    const r = await repDecide(env, actor, parts[2], act === "reqok");
    if (!r.ok) return answer(env, cb, r.error, true);
    await edit(`${act === "reqok" ? "✅ نمایندگی تأیید شد" : "❌ درخواست رد شد"} (کاربر ${r.user_id}).`,
      { inline_keyboard: [[{ text: "👑 مدیریت نمایندگان", callback_data: "radm:list" }]] });
    return answer(env, cb, "ثبت شد.");
  }
  if (act === "rep") return showDetail(toInt(parts[2]));
  if (act === "set") {
    const uid = toInt(parts[2]), field = parts[3];
    if (!uid || !REP_SET_PROMPTS[field]) return answer(env, cb, "درخواست نامعتبر است.", true);
    await setState(env, actor, "repadm", JSON.stringify({ act: "set", uid, field }));
    await answer(env, cb);
    return send(env, actor, `${REP_SET_PROMPTS[field]}\nبرای انصراف: /cancel`);
  }
  if (act === "tog" || act === "ttog" || act === "tper") {
    const uid = toInt(parts[2]);
    await ensureRep(env);
    const rep = uid && (await db(env, "SELECT * FROM reps WHERE user_id = ?", uid).first());
    if (!rep) return answer(env, cb, "نماینده پیدا نشد.", true);
    const r = act === "tog"
      ? await repUpdate(env, actor, uid, { active: rep.active ? 0 : 1 })
      : act === "ttog"
        ? await repTrialUpdate(env, actor, uid, { trial_enabled: rep.trial_enabled ? 0 : 1 })
        : await repTrialUpdate(env, actor, uid, {
            trial_period: rep.trial_period === "forever" ? "daily" : rep.trial_period === "daily" ? "monthly" : "forever" });
    if (!r.ok) return answer(env, cb, r.error, true);
    return showDetail(uid, "ذخیره شد.");
  }
  if (act === "del") {
    const uid = toInt(parts[2]);
    await answer(env, cb);
    return send(env, actor, `نماینده‌ی ${uid} حذف شود؟ (سرویس‌ها و موجودی‌اش می‌ماند و به او خبر داده می‌شود)`,
      { reply_markup: { inline_keyboard: [
        [{ text: "🗑 بله، حذف شود", callback_data: `radm:delY:${uid}` }],
        [{ text: "↩️ انصراف", callback_data: `radm:rep:${uid}` }],
      ] } });
  }
  if (act === "delY") {
    const r = await repDelete(env, actor, parts[2]);
    if (!r.ok) return answer(env, cb, r.error, true);
    await answer(env, cb, "حذف شد.");
    const v = await repAdminListView(env);
    return send(env, actor, v.text, { reply_markup: v.kb });
  }
  if (act === "bcast") {
    await setState(env, actor, "repadm", JSON.stringify({ act: "bcast" }));
    await answer(env, cb);
    return send(env, actor, "📢 متن پیام برای همه‌ی نمایندگان فعال را بفرست.\nبرای انصراف: /cancel");
  }
  return answer(env, cb, "درخواست نامعتبر است.", true);
}

async function repAdminText(env, m, st, text) {
  const actor = m.from.id;
  let f;
  try { f = JSON.parse(st.payload || "{}"); } catch { f = {}; }
  if (f.act === "bcast") {
    const r = await repBroadcast(env, actor, text);
    if (!r.ok) return send(env, actor, `${r.error}\nدوباره بفرست یا /cancel بزن.`);
    await clearState(env, actor);
    const v = await repAdminListView(env);
    await send(env, actor, `✅ پیام برای نمایندگان ارسال شد: موفق ${fa(r.sent)} · ناموفق ${fa(r.failed)} از ${fa(r.total)}`);
    return send(env, actor, v.text, { reply_markup: v.kb });
  }
  if (f.act === "set" && REP_SET_PROMPTS[f.field]) {
    const r = f.field === "trial_limit"
      ? await repTrialUpdate(env, actor, f.uid, { trial_limit: text })
      : await repUpdate(env, actor, f.uid, { [f.field]: text });
    if (!r.ok) return send(env, actor, `${r.error}\nدوباره بفرست یا /cancel بزن.`);
    await clearState(env, actor);
    await send(env, actor, "✅ ذخیره شد.");
    const v = await repAdminDetailView(env, f.uid);
    return v && send(env, actor, v.text, { reply_markup: v.kb });
  }
  await clearState(env, actor);
  return send(env, actor, "از دکمه‌های منو استفاده کن 👇", { reply_markup: mainMenu(env, isAdmin(env, actor), actor) });
}

// ---------- API مینی‌اپ نماینده: GET وضعیت/آمار/پلن‌ها، POST apply|bulk|trial ----------
async function repApi(request, env, url, R) {
  const user = await userFromInitData(request.headers.get("Authorization"), env);
  if (!user) return R({ ok: false, error: "unauthorized" }, 401);
  await ensureRep(env);
  if (await limited(env, `api:rep:${user.id}`, 30, 60))
    return R({ ok: false, error: "تعداد درخواست‌ها زیاد است. کمی صبر کن." }, 429);
  if (request.method === "GET") {
    const [rep, pend, me, catalog] = await Promise.all([
      getRep(env, user.id),
      db(env, "SELECT id, brand, created_at FROM rep_requests WHERE user_id = ? AND status = 'pending'", user.id).first(),
      db(env, "SELECT balance FROM users WHERE user_id = ?", user.id).first(),
      publicCatalog(env),
    ]);
    return R({
      ok: true, is_rep: !!rep, pending: pend || null, balance: me?.balance || 0, catalog,
      rep: rep ? {
        brand: rep.brand, contact: rep.contact, discount: rep.discount,
        daily_limit: rep.daily_limit, bulk_max: rep.bulk_max,
        cap_used: await repCapUsed(env, user.id),
        stats: await repStats(env, user.id),
        trial: await repTrialInfo(env, rep),
      } : null,
    });
  }
  if (request.method !== "POST") return R({ ok: false, error: "درخواست نامعتبر است." }, 405);
  const raw = await request.text();
  if (raw.length > 4000) return R({ ok: false, error: "درخواست نامعتبر است." }, 413);
  let body;
  try { body = JSON.parse(raw); } catch { return R({ ok: false, error: "درخواست نامعتبر است." }, 400); }
  const a = String(body?.action || "");
  if (a === "apply") {
    const r = await repApply(env, user, body);
    return r.error ? R({ ok: false, error: r.error, field: r.field }, 400) : R({ ok: true, id: r.id });
  }
  if (a === "bulk") {
    const r = await repBulkBuy(env, user, body.plan_id, body.qty);
    // خرید ناقص هم ok برمی‌گردد تا لینک‌های تحویل‌شده در مینی‌اپ گم نشود
    if (r.error && !r.orders?.length) return R({ ok: false, error: r.error }, 400);
    return R({ ok: true, ...r });
  }
  if (a === "trial") {
    const r = await repTrialClaim(env, user, body.qty);
    if (r.error && !r.links?.length) return R({ ok: false, error: r.error }, 400);
    return R({ ok: true, ...r });
  }
  return R({ ok: false, error: "عملیات نامعتبر است." }, 400);
}

// ---------- API پنل وب: GET/POST /admin/api/reps (احراز هویت در handleAdmin انجام شده) ----------
// توجه: handleAdmin بدنه‌ی POST را قبلاً parse کرده؛ همان body را بگیر، request را دوباره نخوان.
async function repSiteApi(env, request, route, body, AR) {
  if (route !== "reps") return null;
  if (request.method === "POST" && body && ["menuget","menuset","miniset"].includes(body.action)) {
    await refreshMenuOff(env, true);
    if (body.action === "menuget") return AR({ ok: true,
      items: MENU_ITEMS.map(([key,label]) => ({ key, label, off: !!_menuOff[key] })),
      mini: MINI_ITEMS.map(([key,label]) => ({ key, label, off: !!_miniOff[key] })) });
    const list = body.action === "menuset" ? MENU_ITEMS : MINI_ITEMS;
    if (!list.some(([k]) => k === body.key)) return AR({ ok: false, error: "گزینه نامعتبر است." }, 400);
    await setSetting(env, (body.action === "menuset" ? "menu_off_" : "mini_off_") + body.key, body.off ? "1" : "0");
    await refreshMenuOff(env, true);
    return AR({ ok: true });
  }
  await ensureRep(env);
  if (request.method === "GET") return AR({ ok: true, ...(await repAdminData(env)) });
  if (request.method === "POST") {
    const r = await repAdminAction(env, 0, body || {});
    return AR(r, r.ok ? 200 : 400);
  }
  return AR({ ok: false, error: "درخواست نامعتبر است." }, 405);
}


// ---------- پنل مدیریت (داخل ربات) ----------

async function adminPanelView(env) {
  const s = await getSettings(env);
  const [users, orders, pending, approved, delivered, earned, free, tfree] = await Promise.all([
    env.DB.prepare("SELECT COUNT(*) AS n FROM users").first(),
    env.DB.prepare("SELECT COUNT(*) AS n FROM orders").first(),
    env.DB.prepare("SELECT COUNT(*) AS n FROM orders WHERE status = 'pending'").first(),
    env.DB.prepare("SELECT COUNT(*) AS n FROM orders WHERE status = 'approved'").first(),
    env.DB.prepare("SELECT COUNT(*) AS n FROM orders WHERE status = 'delivered'").first(),
    env.DB.prepare("SELECT COALESCE(SUM(amount), 0) AS n FROM ref_earnings").first(),
    env.DB.prepare("SELECT COUNT(*) AS n FROM stock WHERE status = 'free' AND plan_id > 0").first(),
    env.DB.prepare("SELECT COUNT(*) AS n FROM stock WHERE status = 'free' AND plan_id = 0").first(),
  ]);
  const on = s.ref_enabled === "1";
  const text =
    "⚙️ پنل مدیریت\n\n" +
    "📊 آمار\n" +
    `👥 کاربران: ${fa(users.n)}\n` +
    `🧾 سفارش‌ها: ${fa(orders.n)} · ✅ تحویل‌شده: ${fa(delivered.n)}\n` +
    `⏳ منتظر بررسی رسید: ${fa(pending.n)} · 📨 منتظر لینک: ${fa(approved.n)}\n` +
    `🗃 لینک آزاد در انبار: ${fa(free.n)} · 🆓 لینک تست: ${fa(tfree.n)}\n` +
    `💰 مجموع پورسانت ثبت‌شده: ${toman(earned.n)}\n\n` +
    "🎁 پورسانت دعوت\n" +
    `وضعیت: ${on ? "🟢 روشن" : "🔴 خاموش"}\n` +
    `مقدار: ${s.ref_mode === "percent" ? fa(s.ref_value) + "٪ از مبلغ خرید" : toman(s.ref_value) + " (ثابت)"}\n` +
    `محدودیت: ${s.ref_first_only === "1" ? "فقط خرید اول دوست" : "هر خرید دوست"}\n\n` +
    "🔧 تنظیمات\n" +
    `انقضای سفارش بدون رسید: ${fa(s.order_expiry_h)} ساعت\n` +
    `سقف سفارش باز هر کاربر: ${fa(s.max_open)}\n` +
    `اطلاعات پرداخت: ${s.pay_info ? "✅ تنظیم شده" : "❌ تنظیم نشده"}\n` +
    `پشتیبانی: ${s.support || "—"}\n\n` +
    "ℹ️ برای دیدن همه‌ی دستورها: /help";
  const kb = { inline_keyboard: [
    [
      { text: on ? "🔴 خاموش کردن پورسانت" : "🟢 روشن کردن پورسانت", callback_data: "adm:tg:ref_enabled" },
      { text: "✏️ مقدار پورسانت", callback_data: "adm:set:ref_value" },
    ],
    [
      { text: s.ref_mode === "percent" ? "🔁 تبدیل به مبلغ ثابت" : "🔁 تبدیل به درصدی", callback_data: "adm:mode" },
      { text: s.ref_first_only === "1" ? "♾ پورسانت هر خرید" : "1️⃣ فقط خرید اول", callback_data: "adm:tg:ref_first_only" },
    ],
    [
      { text: "⏱ انقضای سفارش", callback_data: "adm:set:order_expiry_h" },
    ],
    [
      { text: "🔢 سقف سفارش باز", callback_data: "adm:set:max_open" },
      { text: "💳 اطلاعات پرداخت", callback_data: "adm:set:pay_info" },
    ],
    [{ text: "📞 آیدی پشتیبانی", callback_data: "adm:set:support" }],
    [
      { text: `📋 صف سفارش‌ها (${fa(pending.n + approved.n)})`, callback_data: "adm:queue" },
    ],
    [{ text: `📢 پیام همگانی (${fa(users.n)} کاربر)`, callback_data: "adm:bcast" }],
    [
      { text: "📦 مدیریت بسته‌ها", callback_data: "adm:plans" },
      { text: "❓ راهنما", callback_data: "adm:help" },
    ],
    [{ text: "👑 مدیریت نمایندگان", callback_data: "radm:list" }],
    [{ text: "🔄 بروزرسانی", callback_data: "adm:home" }],
  ] };
  return { text, kb };
}

async function sendAdminPanel(env, id) {
  const { text, kb } = await adminPanelView(env);
  return send(env, id, text, { reply_markup: kb });
}

const SETTING_PROMPTS = {
  ref_value:
    "مقدار پورسانت را بفرست:\n• عدد ساده = مبلغ ثابت به تومان (مثال: 15000)\n• عدد با درصد = درصدی از مبلغ خرید (مثال: 10%)",
  order_expiry_h: "سفارش‌های بدون رسید بعد از چند ساعت منقضی شوند؟ (۱ تا ۷۲۰)",
  max_open: "حداکثر تعداد سفارش بدون رسید برای هر کاربر؟ (۱ تا ۲۰)",
  pay_info: "متن اطلاعات پرداخت را بفرست (مثلاً شماره کارت و نام صاحب حساب، حداکثر ۳۰۰ کاراکتر).\nبرای حذف: -",
  support: "آیدی یا لینک پشتیبانی را بفرست (مثلاً @your_support). برای حذف: -",
};

async function adminCallback(cb, env, data) {
  const [, action, arg] = data.split(":");
  const id = cb.from.id;

  if (action === "home" || action === "tg" || action === "mode") {
    if (action === "tg") {
      if (!["ref_enabled", "ref_first_only"].includes(arg)) return answer(env, cb, "درخواست نامعتبر است.", true);
      const s = await getSettings(env);
      await setSetting(env, arg, s[arg] === "1" ? "0" : "1");
    }
    if (action === "mode") {
      const s = await getSettings(env);
      const toPercent = s.ref_mode !== "percent";
      await setSetting(env, "ref_mode", toPercent ? "percent" : "fixed");
      if (toPercent && Number(s.ref_value) > 90) await setSetting(env, "ref_value", "10");
      if (!toPercent && Number(s.ref_value) < 100) await setSetting(env, "ref_value", "10000");
    }
    const { text, kb } = await adminPanelView(env);
    await tg(env, "editMessageText", { chat_id: cb.message.chat.id, message_id: cb.message.message_id, text, reply_markup: kb });
    return answer(env, cb, action === "home" ? "بروز شد." : "انجام شد.");
  }

  if (action === "set") {
    if (!SETTING_PROMPTS[arg]) return answer(env, cb, "درخواست نامعتبر است.", true);
    await setState(env, id, "set", arg);
    await answer(env, cb);
    return send(env, id, `${SETTING_PROMPTS[arg]}\n\nبرای انصراف: /cancel`);
  }

  if (action === "queue") { await answer(env, cb); return sendQueue(env, id); }
  if (action === "plans") { await answer(env, cb); return showPlans(env, id); }
  if (action === "bcast") { await answer(env, cb); return startBroadcast(env, id); }
  if (action === "help") { await answer(env, cb); return send(env, id, ADMIN_HELP); }
  return answer(env, cb, "درخواست نامعتبر است.", true);
}

async function applySetting(env, id, key, raw) {
  const text = raw.trim();
  const n = toInt(text);
  let msg = null;

  if (key === "ref_value") {
    const t = toEn(text).replace(/[,٬،\s]/g, "");
    const pm = t.match(/^(\d{1,3})[%٪]$/);
    if (pm) {
      const p = Number(pm[1]);
      if (p < 1 || p > 90) msg = "درصد باید بین ۱ تا ۹۰ باشد.";
      else { await setSetting(env, "ref_mode", "percent"); await setSetting(env, "ref_value", p); }
    } else if (n && n >= 1 && n <= 50_000_000) {
      await setSetting(env, "ref_mode", "fixed"); await setSetting(env, "ref_value", n);
    } else msg = "مقدار نامعتبر است. مثال: 15000 یا 10%";
  } else if (key === "order_expiry_h") {
    if (!n || n < 1 || n > 720) msg = "عددی بین ۱ تا ۷۲۰ بفرست."; else await setSetting(env, key, n);
  } else if (key === "max_open") {
    if (!n || n < 1 || n > 20) msg = "عددی بین ۱ تا ۲۰ بفرست."; else await setSetting(env, key, n);
  } else if (key === "pay_info") {
    if (text.length > 300) msg = "متن خیلی طولانی است (حداکثر ۳۰۰ کاراکتر)."; else await setSetting(env, key, text === "-" ? "" : text);
  } else if (key === "support") {
    if (text.length > 100) msg = "متن خیلی طولانی است."; else await setSetting(env, key, text === "-" ? "" : text);
  } else msg = "تنظیم نامعتبر است.";

  if (msg) return send(env, id, `${msg}\nدوباره بفرست یا /cancel بزن.`);
  await clearState(env, id);
  await send(env, id, "✅ ذخیره شد.");
  return sendAdminPanel(env, id);
}

async function quickSetRef(env, id, raw) {
  if (!raw) return send(env, id, "نحوه‌ی استفاده:\n/setref 15000 ← مبلغ ثابت (تومان)\n/setref 10% ← درصد از مبلغ خرید");
  return applySetting(env, id, "ref_value", raw);
}

async function sendQueue(env, id) {
  const { results: pend } = await env.DB.prepare("SELECT * FROM orders WHERE status = 'pending' ORDER BY created_at LIMIT 10").all();
  const { results: appr } = await env.DB.prepare("SELECT * FROM orders WHERE status = 'approved' ORDER BY created_at LIMIT 10").all();
  if (!pend.length && !appr.length) return send(env, id, "✅ صف خالی است؛ سفارشی در انتظار نیست.");
  for (const o of pend) {
    await send(env, id, `⏳ منتظر بررسی\n\n${orderCaption(o)}\n\n(عکس رسید در پیام اصلی ارسال‌شده برای ادمین‌هاست)`, {
      reply_markup: { inline_keyboard: [[
        { text: "✅ تأیید", callback_data: `ord:ok:${o.order_id}` },
        { text: "❌ رد", callback_data: `ord:no:${o.order_id}` },
      ]] },
    });
  }
  for (const o of appr) {
    await send(env, id, `📨 منتظر لینک${o.wallet_paid ? " (پرداخت با کیف پول)" : ""}\n\n🔢 ${o.order_id}\n📦 ${o.plan_name} · ${o.price}\n🆔 ${o.user_id}${o.username ? " · @" + o.username : ""}`, {
      reply_markup: { inline_keyboard: [[{ text: "📨 ارسال لینک ساب", callback_data: `ord:link:${o.order_id}` }]] },
    });
  }
}

// ---------- مدیریت بسته‌ها (ادمین) ----------

async function plansView(env) {
  const [{ results }, cats] = await Promise.all([
    env.DB.prepare("SELECT * FROM plans ORDER BY unlimited, gb, days LIMIT 40").all(),
    getCategories(env),
  ]);
  if (!results.length) return { text: "هنوز بسته‌ای ثبت نشده.\n\nافزودن: /addplan vip 50 150000\nنامحدود ۳۰ روزه: /addplan vip unlimited 300000 30\nکلید دسته‌ها: /cats" };
  const lines = ["📦 بسته‌های فروش\n"];
  const rows = [];
  const known = new Set(cats.map((c) => c.key));
  const groups = [...cats.map((c) => [catLabel(c) + (c.active ? "" : " (مخفی)"), results.filter((r) => r.category === c.key)]),
    ["بدون دسته", results.filter((r) => !known.has(r.category))]];
  for (const [title, list] of groups) {
    if (!list.length) continue;
    lines.push(`▪️ ${title}`);
    for (const r of list) {
      lines.push(`${r.active ? "🟢" : "⚪️"} #${r.plan_id} · ${planBadge(r)}${planTitle(r)} · ${fa(r.price)} تومان`);
      rows.push([
        { text: `${r.active ? "⏸ مخفی" : "▶️ نمایش"} #${r.plan_id}`, callback_data: `plan:toggle:${r.plan_id}` },
        { text: `🗑 حذف #${r.plan_id}`, callback_data: `plan:del:${r.plan_id}` },
      ]);
    }
    lines.push("");
  }
  lines.push("🟢 = نمایش در مینی‌اپ و ربات   ⚪️ = مخفی   🔥 = پرفروش   ⭐ = محبوب\nافزودن: /addplan vip 50 150000 (حجم، قیمت، و اختیاری: مدت به روز)\nنامحدود ۳۰ روزه: /addplan vip unlimited 300000 30\nویرایش: /editplan 3 60 200000 30\nبرچسب: /badge 3 best (یا popular یا off)\nدسته‌ها: /cats (مدیریت کامل در پنل وب)");
  return { text: lines.join("\n"), reply_markup: { inline_keyboard: rows } };
}

async function showPlans(env, id) {
  const { text, reply_markup } = await plansView(env);
  return send(env, id, text, reply_markup ? { reply_markup } : {});
}

const ADD_USAGE =
  "نحوه‌ی استفاده:\n/addplan دسته حجم قیمت [مدت‌به‌روز]\n\nمثال:\n/addplan vip 50 150000 ← ۵۰ گیگ بدون محدودیت زمانی\n/addplan vip 50 150000 30 ← ۵۰ گیگ، ۳۰ روزه\n/addplan vip unlimited 300000 30 ← نامحدود، ۳۰ روزه\n\n" +
  "دسته: کلید دسته (لیست کلیدها: /cats)\nحجم به گیگابایت (یا unlimited / نامحدود)، قیمت به تومان، مدت به روز (نگذاری یا 0 = بدون محدودیت زمانی).";
const EDIT_USAGE =
  "نحوه‌ی استفاده:\n/editplan شماره حجم قیمت [مدت‌به‌روز]\n\nمثال:\n/editplan 3 60 200000 ← حجم و قیمت (مدت قبلی می‌ماند)\n/editplan 3 60 200000 30 ← با مدت ۳۰ روز\n/editplan 3 60 200000 0 ← برداشتن محدودیت زمانی\n/editplan 3 unlimited 300000 30 ← نامحدود، ۳۰ روزه\n\nشماره‌ی بسته را از /plans ببین.";
const MAX_PRICE = 100_000_000;

async function addPlan(env, id, args) {
  if (args.length < 3 || args.length > 4) return send(env, id, ADD_USAGE);
  const cat = await resolveCategory(env, args[0]);
  const vol = parseVolume(args[1]);
  const price = toInt(args[2]);
  const days = args.length === 4 ? toInt(args[3]) : 0;
  if (!cat) return send(env, id, "دسته‌ای با این کلید یا نام پیدا نشد.\n\n" + (await catsText(env)));
  if (!vol || !price || price > MAX_PRICE || days === null || days > MAX_DAYS) return send(env, id, "مقدارها معتبر نیست.\n\n" + ADD_USAGE);
  const res = await db(env, "INSERT INTO plans (category, gb, price, days, unlimited) VALUES (?, ?, ?, ?, ?)", cat.key, vol.gb, price, days, vol.unlimited).run();
  const p = { gb: vol.gb, unlimited: vol.unlimited, days };
  return send(env, id,
    `✅ بسته اضافه شد و در مینی‌اپ نمایش داده می‌شود.\n\n#${res.meta.last_row_id} · ${catLabel(cat)}\n${planTitle(p)} · ${toman(price)}${days ? "" : "\n(بدون محدودیت زمانی)"}`);
}

async function editPlan(env, id, args) {
  if (args.length < 3 || args.length > 4) return send(env, id, EDIT_USAGE);
  const pid = toInt(args[0]);
  const vol = parseVolume(args[1]);
  const price = toInt(args[2]);
  if (!pid || !vol || !price || price > MAX_PRICE) return send(env, id, "مقدارها معتبر نیست.\n\n" + EDIT_USAGE);
  const cur = await db(env, "SELECT days FROM plans WHERE plan_id = ?", pid).first();
  if (!cur) return send(env, id, "بسته‌ای با این شماره پیدا نشد.");
  const days = args.length === 4 ? toInt(args[3]) : cur.days || 0;
  if (days === null || days > MAX_DAYS) return send(env, id, "مدت معتبر نیست.\n\n" + EDIT_USAGE);
  await db(env, "UPDATE plans SET gb = ?, price = ?, days = ?, unlimited = ? WHERE plan_id = ?", vol.gb, price, days, vol.unlimited, pid).run();
  return send(env, id, `✅ بسته #${pid} ویرایش شد.\n${planTitle({ gb: vol.gb, unlimited: vol.unlimited, days })} · ${toman(price)}`);
}

async function planCallback(cb, env, data) {
  const [, action, raw] = data.split(":");
  const refresh = async (note) => {
    const { text, reply_markup } = await plansView(env);
    await tg(env, "editMessageText", {
      chat_id: cb.message.chat.id,
      message_id: cb.message.message_id,
      text,
      reply_markup: reply_markup || { inline_keyboard: [] },
    });
    return answer(env, cb, note);
  };
  if (action === "back") return refresh();

  const pid = toInt(raw);
  if (!pid) return answer(env, cb, "درخواست نامعتبر است.", true);

  if (action === "toggle") {
    await db(env, "UPDATE plans SET active = 1 - active WHERE plan_id = ?", pid).run();
    return refresh("انجام شد.");
  }
  if (action === "del") {
    await tg(env, "editMessageText", {
      chat_id: cb.message.chat.id,
      message_id: cb.message.message_id,
      text: `🗑 بسته #${pid} حذف شود؟\n(سفارش‌های قبلی تغییری نمی‌کنند. اگر فقط می‌خواهی ناپدید شود، «مخفی» را بزن.)`,
      reply_markup: { inline_keyboard: [[
        { text: "✅ بله، حذف شود", callback_data: `plan:delok:${pid}` },
        { text: "↩️ انصراف", callback_data: "plan:back:0" },
      ]] },
    });
    return answer(env, cb);
  }
  if (action === "delok") {
    await db(env, "DELETE FROM plans WHERE plan_id = ?", pid).run();
    return refresh("حذف شد.");
  }
  return answer(env, cb, "درخواست نامعتبر است.", true);
}

// ---------- پنل‌های ساخت کانفیگ (مرحله ۱: اتصال PasarGuard) ----------
// رمز پنل‌ها رمز‌شده (AES-GCM) در D1 ذخیره می‌شود؛ کلید از PANEL_SECRET (اختیاری) یا BOT_TOKEN ساخته می‌شود.

const _pgTok = new Map();

async function panelKey(env) {
  const namespace = env.PANEL_KEY_NAMESPACE || "anderx-panel";
  const raw = new TextEncoder().encode(namespace + ":" + String(env.PANEL_SECRET || env.BOT_TOKEN || ""));
  return crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", raw), "AES-GCM", false, ["encrypt", "decrypt"]);
}
const _b64e = (u8) => btoa(String.fromCharCode(...u8));
const _b64d = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function encSecret(env, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await panelKey(env), new TextEncoder().encode(text)));
  return _b64e(iv) + "." + _b64e(ct);
}
async function decSecret(env, packed) {
  const [iv, ct] = String(packed).split(".");
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: _b64d(iv) }, await panelKey(env), _b64d(ct));
  return new TextDecoder().decode(pt);
}

function normalizePanelUrl(u) {
  let x;
  try { x = new URL(String(u || "").trim()); } catch { return null; }
  if (!/^https?:$/.test(x.protocol) || x.username || x.password) return null;
  const path = x.pathname.replace(/\/+$/, "").replace(/\/dashboard$/i, "");
  return x.origin + path;
}

// c = { id, base, username, pass }  (id=null یعنی تست بدون کش)
async function pgLogin(c, force) {
  const hit = c.id != null ? _pgTok.get(c.id) : null;
  if (!force && hit && hit.exp > Date.now()) return hit.tok;
  let r;
  try {
    r = await fetch(c.base + "/api/admin/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body: new URLSearchParams({ username: c.username, password: c.pass }),
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    throw new Error("اتصال به پنل برقرار نشد. آدرس/پورت را بررسی کن (بهتر است پنل پشت دامنه با SSL و پورت ۴۴۳ باشد).");
  }
  if (r.status === 401 || r.status === 403 || r.status === 422) throw new Error("نام کاربری یا رمز ادمین پنل اشتباه است.");
  if (!r.ok) throw new Error(`ورود به پنل ناموفق بود (کد ${r.status}). مطمئن شو آدرس پنل PasarGuard است.`);
  const j = await r.json().catch(() => null);
  if (!j || !j.access_token) throw new Error("پاسخ پنل معتبر نیست؛ آدرس پنل را بررسی کن.");
  if (c.id != null) _pgTok.set(c.id, { tok: j.access_token, exp: Date.now() + 20 * 60 * 1000 });
  return j.access_token;
}

function pgErrText(j, status, path) {
  const d = j && (j.detail ?? j.error ?? j.message);
  const at = path ? ` [${path}]` : "";
  if (typeof d === "string" && d) return `پنل${at} (کد ${status}): ${d.slice(0, 200)}`;
  if (d && typeof d === "object") { try { return `پنل${at} (کد ${status}): ${JSON.stringify(d).slice(0, 200)}`; } catch {} }
  return `خطای پنل${at} (کد ${status})`;
}

async function pgFetch(c, method, path, body) {
  let tok = await pgLogin(c, false);
  for (let t = 0; t < 2; t++) {
    let r;
    try {
      r = await fetch(c.base + path, {
        method,
        headers: { Authorization: "Bearer " + tok, Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(15000),
      });
    } catch { throw new Error("ارتباط با پنل قطع شد."); }
    if (r.status === 401 && t === 0) { tok = await pgLogin(c, true); continue; }
    const j = await r.json().catch(() => null);
    if (!r.ok) throw Object.assign(new Error(pgErrText(j, r.status, path)), { status: r.status });
    return j;
  }
}

// گروه‌ها: PasarGuard هر کاربر را فقط با group_ids به اینباندها وصل می‌کند
// تشخیص خودکار: ۱) لیست گروه‌ها  ۲) گروه‌های کاربران موجود  ۳) اگر هیچ‌کدام نشد، ورود دستی
// گروه‌های پنل با نام واقعی. اول لیست گروه‌ها؛ اگر دسترسی نبود، گروه‌های کاربران موجود (فقط شناسه).
// ids = گروه‌های فعال (برای ذخیره‌ی خودکار)، groups = همه‌ی گروه‌ها برای نمایش و انتخاب در پنل وب.
async function pgDiscoverGroups(c) {
  try {
    const groups = (await pgGroups(c)).filter((x) => Number.isInteger(x.id));
    if (groups.length) return { groups, ids: groups.filter((x) => !x.disabled).map((x) => x.id), source: "groups" };
  } catch (e) { if (e.status !== 403 && e.status !== 404) throw e; }
  try {
    const j = await pgFetch(c, "GET", "/api/users?limit=100");
    const users = Array.isArray(j) ? j : Array.isArray(j?.users) ? j.users : [];
    const set = new Set();
    for (const u of users) {
      const list = Array.isArray(u.group_ids) ? u.group_ids : Array.isArray(u.groups) ? u.groups.map((x) => x?.id) : [];
      for (const id of list) if (Number.isInteger(id)) set.add(id);
    }
    const ids = [...set];
    if (ids.length) return { groups: ids.map((id) => ({ id, name: "گروه #" + id, disabled: false, inbounds: 0 })), ids, source: "users" };
  } catch (e) { if (e.status !== 403 && e.status !== 404) throw e; }
  return { groups: [], ids: [], source: null };
}
async function pgDiscoverGroupIds(c) {
  const d = await pgDiscoverGroups(c);
  return { ids: d.ids, source: d.source };
}

// گروه‌های دستی که ادمین وارد کرده (مثلاً "1,3,5")
function parseGroupIds(s) {
  return [...new Set(String(s || "").split(/[,\s،]+/).map((x) => Number(x)).filter((x) => Number.isInteger(x) && x > 0))];
}

// برای ساخت کاربر: اول گروه‌های ذخیره‌شده، اگر نبود تشخیص خودکار و ذخیره
async function panelGroupIds(env, p, c) {
  try { const saved = JSON.parse(p.group_ids || "[]"); if (saved.length) return saved; } catch {}
  const d = await pgDiscoverGroupIds(c || (await panelCreds(env, p)));
  if (d.ids.length) await env.DB.prepare("UPDATE panels SET group_ids = ? WHERE id = ?").bind(JSON.stringify(d.ids), p.id).run();
  return d.ids;
}
async function pgGroups(c) {
  const j = await pgFetch(c, "GET", "/api/groups");
  const arr = Array.isArray(j) ? j : Array.isArray(j?.groups) ? j.groups : [];
  return arr.map((g) => ({
    id: g.id,
    name: String(g.name ?? ""),
    disabled: !!g.is_disabled,
    inbounds: Array.isArray(g.inbound_tags) ? g.inbound_tags.length : 0,
  }));
}

const panelCreds = async (env, p) => ({ id: p.id, base: p.base_url, username: p.username, pass: await decSecret(env, p.password) });

async function adminPanels(env, request, route, q, body, AR) {
  if (route !== "panels") return null;
  const M = request.method;
  const fail = (msg, st = 400) => AR({ ok: false, error: msg }, st);

  if (M === "GET") {
    const { results } = await env.DB.prepare("SELECT id, type, name, base_url, username, active, created_at FROM panels ORDER BY id").all();
    return AR({ ok: true, items: results });
  }
  if (M !== "POST") return null;

  const a = String(body.action || "");
  const clean = () => ({
    name: String(body.name || "").trim(),
    url: normalizePanelUrl(body.url),
    username: String(body.username || "").trim(),
    password: String(body.password || ""),
  });

  if (a === "add") {
    const type = String(body.type || "");
    if (type === "sanaei" || type === "rebecca") return fail("این پنل هنوز پشتیبانی نمی‌شود (به‌زودی).");
    if (type !== "pasarguard") return fail("نوع پنل نامعتبر است.");
    const v = clean();
    if (!v.name || v.name.length > 40) return fail("نام پنل را وارد کن (حداکثر ۴۰ کاراکتر).");
    if (!v.url) return fail("آدرس پنل معتبر نیست؛ مثل https://panel.example.org");
    if (!v.username || v.username.length > 64 || !v.password || v.password.length > 200) return fail("نام کاربری و رمز ادمین پنل را وارد کن.");
    const cnt = await env.DB.prepare("SELECT COUNT(*) AS n FROM panels").first();
    if (Number(cnt?.n || 0) >= 10) return fail("حداکثر ۱۰ پنل می‌شود اضافه کرد.");
    let found = { ids: [], source: null };
    const manual = parseGroupIds(body.group_ids);
    try {
      const c = { id: null, base: v.url, username: v.username, pass: v.password };
      await pgLogin(c, true); // ورود باید موفق باشد
      if (!manual.length) found = await pgDiscoverGroupIds(c); // خطای دسترسی، ذخیره را متوقف نمی‌کند
    } catch (e) { return fail(e.message, 502); }
    const ids = manual.length ? manual : found.ids;
    await env.DB.prepare("INSERT INTO panels (type, name, base_url, username, password, active, created_at, group_ids) VALUES ('pasarguard', ?, ?, ?, ?, 1, ?, ?)")
      .bind(v.name, v.url, v.username, await encSecret(env, v.password), now(), JSON.stringify(ids)).run();
    return AR({ ok: true, groups: ids.length ? ids.length : null, group_ids: ids, group_source: manual.length ? "manual" : found.source, needs_manual: !ids.length });
  }

  const id = toInt(body.id);
  const p = id ? await env.DB.prepare("SELECT * FROM panels WHERE id = ?").bind(id).first() : null;
  if (!p) return fail("پنل پیدا نشد.", 404);

  if (a === "toggle") {
    await env.DB.prepare("UPDATE panels SET active = 1 - active WHERE id = ?").bind(id).run();
    return AR({ ok: true });
  }
  if (a === "delete") {
    await env.DB.prepare("DELETE FROM panels WHERE id = ?").bind(id).run();
    _pgTok.delete(id);
    return AR({ ok: true });
  }
  if (a === "test") {
    try {
      const c = await panelCreds(env, p);
      const manual = parseGroupIds(body.group_ids);
      if (manual.length) {
        await env.DB.prepare("UPDATE panels SET group_ids = ? WHERE id = ?").bind(JSON.stringify(manual), id).run();
        return AR({ ok: true, groups: manual.map((id) => ({ id, name: "#" + id, disabled: false, inbounds: 0 })), group_ids: manual, group_source: "manual" });
      }
      const d = await pgDiscoverGroups(c);
      if (d.ids.length) await env.DB.prepare("UPDATE panels SET group_ids = ? WHERE id = ?").bind(JSON.stringify(d.ids), id).run();
      return AR({ ok: true, groups: d.groups, group_ids: d.ids, group_source: d.source, needs_manual: !d.ids.length,
        hint: d.ids.length ? null : "این ادمین اجازه‌ی خواندن گروه‌ها و کاربران را ندارد. شناسه‌ی گروه‌ها را از PasarGuard بگیر و دستی وارد کن (مثلاً 1,3)." });
    } catch (e) { return fail(e.message, 502); }
  }
  if (a === "edit") {
    const v = clean();
    if (!v.name || v.name.length > 40) return fail("نام پنل را وارد کن (حداکثر ۴۰ کاراکتر).");
    if (!v.url) return fail("آدرس پنل معتبر نیست.");
    if (!v.username || v.username.length > 64 || v.password.length > 200) return fail("نام کاربری معتبر نیست.");
    const old = await panelCreds(env, p);
    const c = { id: null, base: v.url, username: v.username, pass: v.password || old.pass };
    const manual = parseGroupIds(body.group_ids);
    try { await pgLogin(c, true); } catch (e) { return fail(e.message, 502); }
    await env.DB.prepare("UPDATE panels SET name = ?, base_url = ?, username = ?, password = ?, group_ids = ? WHERE id = ?")
      .bind(v.name, v.url, v.username, v.password ? await encSecret(env, v.password) : p.password, manual.length ? JSON.stringify(manual) : p.group_ids, id).run();
    _pgTok.delete(id);
    return AR({ ok: true });
  }
  return fail("درخواست نامعتبر است.");
}

// ---------- مسیرهای اضافه‌ی پنل وب: انبار لینک + کد تخفیف + تیکت ----------

async function adminExtra(env, request, route, q, body, AR) {
  const M = request.method;

  if (M === "GET" && route === "stock") {
    const st = q.get("status") === "sold" ? "sold" : "free";
    const pRaw = (q.get("plan") || "").trim();
    const pf = pRaw === "0" ? 0 : toInt(pRaw); // 0 = لینک‌های تست رایگان
    const where = ["s.status = ?"];
    /** @type {(string|number)[]} */
    const args = [st];
    if (pf !== null) { where.push("s.plan_id = ?"); args.push(pf); }
    const [items, sum, tcnt] = await Promise.all([
      db(env,
        `SELECT s.id, s.plan_id, s.link, s.status, s.order_id, s.user_id, s.sold_at,
           COALESCE(o.username, t.username) AS username, COALESCE(o.full_name, t.full_name) AS full_name
         FROM stock s LEFT JOIN orders o ON o.order_id = s.order_id LEFT JOIN trials t ON t.stock_id = s.id
         WHERE ${where.join(" AND ")} ORDER BY ${st === "sold" ? "s.sold_at DESC" : "s.id"} LIMIT 200`, ...args).all(),
      env.DB.prepare(
        `SELECT p.plan_id AS id, p.category, p.gb, p.days, p.unlimited,
           (SELECT COUNT(*) FROM stock s WHERE s.plan_id = p.plan_id AND s.status = 'free') AS free,
           (SELECT COUNT(*) FROM stock s WHERE s.plan_id = p.plan_id AND s.status = 'sold') AS sold
         FROM plans p ORDER BY p.category, p.unlimited, p.gb, p.days`).all(),
      env.DB.prepare(
        `SELECT (SELECT COUNT(*) FROM stock WHERE plan_id = 0 AND status = 'free') AS free,
                (SELECT COUNT(*) FROM stock WHERE plan_id = 0 AND status = 'sold') AS sold`).first(),
    ]);
    // اولین ردیف خلاصه: لینک‌های تست رایگان (id = 0)
    const summary = [{ id: 0, category: "", gb: 0, days: 0, unlimited: 0, free: tcnt.free, sold: tcnt.sold, trial: true }, ...sum.results];
    return AR({ ok: true, items: items.results, summary });
  }

  if (M === "POST" && route === "stock") {
    const a = String(body.action || "");
    if (a === "add") {
      const rawPid = String(body.plan_id ?? "").trim();
      const pid = rawPid === "0" ? 0 : toInt(rawPid); // 0 = لینک‌های تست رایگان
      const plan = pid === 0 ? { plan_id: 0 } : pid && (await db(env, "SELECT plan_id FROM plans WHERE plan_id = ?", pid).first());
      if (!plan) return AR({ ok: false, error: "بسته پیدا نشد." }, 404);
      const lines = [...new Set(String(body.links || "").split(/\r?\n/).map((x) => x.trim()).filter(Boolean))].slice(0, 500);
      if (!lines.length) return AR({ ok: false, error: "لینکی وارد نشده است." }, 400);
      const good = lines.filter((l) => l.length >= 8 && l.length <= 2000 && LINK_RE.test(l));
      const invalid = lines.length - good.length;
      let added = 0;
      for (let i = 0; i < good.length; i += 50) {
        const res = await env.DB.batch(good.slice(i, i + 50).map((l) =>
          db(env, "INSERT OR IGNORE INTO stock (plan_id, link, status, created_at) VALUES (?, ?, 'free', ?)", pid, l, now())));
        added += res.reduce((n, r) => n + (r.meta?.changes || 0), 0);
      }
      return AR({ ok: true, added, dup: good.length - added, invalid });
    }
    if (a === "delete") {
      const sid = toInt(body.id);
      if (!sid) return AR({ ok: false, error: "شماره نامعتبر است." }, 400);
      const r = await db(env, "DELETE FROM stock WHERE id = ? AND status = 'free'", sid).run();
      return r.meta?.changes ? AR({ ok: true }) : AR({ ok: false, error: "فقط لینک‌های فروخته‌نشده حذف می‌شوند." }, 400);
    }
    return AR({ ok: false, error: "درخواست نامعتبر است." }, 400);
  }

  if (M === "GET" && route === "topups") {
    const onlyPending = q.get("status") === "pending";
    const { results } = await env.DB.prepare(
      `SELECT t.id, t.user_id, t.amount, t.status, t.created_at, t.decided_at, (t.receipt_fid IS NOT NULL) AS has_receipt,
         (SELECT full_name FROM orders o WHERE o.user_id = t.user_id ORDER BY created_at DESC LIMIT 1) AS full_name,
         (SELECT username FROM orders o WHERE o.user_id = t.user_id ORDER BY created_at DESC LIMIT 1) AS username
       FROM topups t ${onlyPending ? "WHERE t.status = 'pending'" : "WHERE t.status <> 'awaiting_receipt'"} ORDER BY t.id DESC LIMIT 100`).all();
    return AR({ ok: true, items: results });
  }
  if (M === "POST" && route === "topup") {
    const a = String(body.action || "");
    if (a !== "approve" && a !== "reject") return AR({ ok: false, error: "درخواست نامعتبر است." }, 400);
    const r = await decideTopup(env, toInt(body.id), a === "approve", 0);
    return r.ok ? AR({ ok: true }) : AR(r, 400);
  }

  if (M === "GET" && route === "coupons") {
    await db(env, "UPDATE coupons SET active = 0 WHERE active = 1 AND expires_at IS NOT NULL AND expires_at <= ?", now()).run();
    const { results } = await env.DB.prepare(
      `SELECT c.id, c.code, c.kind, c.value, c.max_uses, c.max_per_user, c.expires_at, c.active, c.created_at, c.plan_id,
         (SELECT COUNT(*) FROM coupon_uses cu JOIN orders o ON o.order_id = cu.order_id
          WHERE cu.code = c.code AND o.status NOT IN ('cancelled','expired','rejected')) AS used
       FROM coupons c ORDER BY c.id DESC LIMIT 200`).all();
    return AR({ ok: true, items: results.map((c) => ({ ...c, expired: isCouponExpired(c) })) });
  }

  if (M === "POST" && route === "coupon") {
    const a = String(body.action || "");
    const parseCouponPlan = async () => {
      const pRaw = String(body.plan_id ?? "").trim();
      if (pRaw === "" || pRaw === "0") return { planId: null };
      const pid = toInt(pRaw);
      if (!pid) return { error: "بسته‌ی انتخاب‌شده نامعتبر است.", status: 400 };
      const pl = await db(env, "SELECT plan_id FROM plans WHERE plan_id = ?", pid).first();
      if (!pl) return { error: "بسته‌ی انتخاب‌شده پیدا نشد.", status: 404 };
      return { planId: pid };
    };
    if (a === "add") {
      let code = normCoupon(body.code);
      if (!code) code = randomCode().slice(0, 8).replace(/\d/g, (d) => "ABCDEFGHJK"[d]);
      if (!/^[A-Z0-9_-]{2,20}$/.test(code)) return AR({ ok: false, error: "کد فقط حروف انگلیسی، عدد، - و _ باشد (۲ تا ۲۰ کاراکتر)." }, 400);
      const kind = body.kind === "fixed" ? "fixed" : "percent";
      let value;
      if (kind === "percent") {
        const rawVal = toEn(String(body.value ?? "")).replace(/[،,]/g, ".").replace(/[%٪\s]/g, "").trim();
        const n = rawVal === "" ? NaN : Number(rawVal);
        if (!Number.isFinite(n) || n <= 0 || n > 90)
          return AR({ ok: false, error: "درصد باید بیشتر از ۰ و حداکثر ۹۰ باشد (مثلاً 20 یا 67.20)." }, 400);
        value = Math.round(n * 100) / 100;
      } else {
        value = toInt(body.value);
        if (!value || value > 1_000_000)
          return AR({ ok: false, error: "مبلغ تخفیف باید بین ۱ تا ۱٬۰۰۰٬۰۰۰ تومان باشد." }, 400);
      }
      const mRaw = String(body.max_uses ?? "").trim();
      const max = mRaw === "" ? 0 : toInt(mRaw);
      if (max === null || max > 1_000_000) return AR({ ok: false, error: "تعداد استفاده نامعتبر است." }, 400);
      const mpuRaw = String(body.max_per_user ?? "").trim();
      const maxPerUser = mpuRaw === "" ? 1 : toInt(mpuRaw);
      if (maxPerUser === null || maxPerUser > 1_000_000) return AR({ ok: false, error: "محدودیت استفاده برای هر اکانت نامعتبر است." }, 400);
      const dRaw = String(body.days ?? "").trim();
      const days = dRaw === "" ? 0 : toInt(dRaw);
      if (days === null || days > 3650) return AR({ ok: false, error: "مدت اعتبار نامعتبر است." }, 400);
      const plRes = await parseCouponPlan();
      if (plRes.error) return AR({ ok: false, error: plRes.error }, plRes.status || 400);
      const exp = days ? new Date(Date.now() + days * 86400e3).toISOString().slice(0, 19) : null;
      try {
        await db(env, "INSERT INTO coupons (code, kind, value, max_uses, max_per_user, expires_at, active, created_at, plan_id) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)",
          code, kind, value, max, maxPerUser, exp, now(), plRes.planId).run();
      } catch (e) {
        if (/UNIQUE|constraint/i.test(String(e))) return AR({ ok: false, error: "این کد قبلاً ساخته شده است." }, 400);
        throw e;
      }
      return AR({ ok: true, code });
    }
    const cid = toInt(body.id);
    if (!cid) return AR({ ok: false, error: "شماره نامعتبر است." }, 400);
    if (a === "edit") {
      const plRes = await parseCouponPlan();
      if (plRes.error) return AR({ ok: false, error: plRes.error }, plRes.status || 400);
      await db(env, "UPDATE coupons SET plan_id = ? WHERE id = ?", plRes.planId, cid).run();
      return AR({ ok: true });
    }
    if (a === "toggle") {
      const c = await db(env, "SELECT * FROM coupons WHERE id = ?", cid).first();
      if (!c) return AR({ ok: false, error: "کد پیدا نشد." }, 404);
      if (!c.active && isCouponExpired(c)) return AR({ ok: false, error: "این کد منقضی شده و قابل فعال‌سازی نیست." }, 400);
      await db(env, "UPDATE coupons SET active = 1 - active WHERE id = ?", cid).run();
      return AR({ ok: true });
    }
    if (a === "delete") { await db(env, "DELETE FROM coupons WHERE id = ?", cid).run(); return AR({ ok: true }); }
    return AR({ ok: false, error: "درخواست نامعتبر است." }, 400);
  }

  // ---------- تیکت پشتیبانی (پنل وب) ----------
  if (M === "GET" && route === "tickets") {
    const st = q.get("status") || "open"; // open(باز/پاسخ‌داده‌شده) | closed | all
    const term = (q.get("q") || "").trim().slice(0, 60);
    const where = [], args = [];
    if (st === "open") where.push("status <> 'closed'");
    else if (st === "closed") where.push("status = 'closed'");
    if (term) {
      const n = toInt(term);
      where.push("(ticket_id = ? OR user_id = ? OR username LIKE ? ESCAPE '\\' OR full_name LIKE ? ESCAPE '\\')");
      args.push(toEn(term), n === null ? -1 : n, likeEsc(term.replace(/^@/, "")), likeEsc(term));
    }
    const { results } = await db(env,
      `SELECT ticket_id, user_id, username, full_name, subject, status, created_at, updated_at
       FROM tickets ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY updated_at DESC LIMIT 100`, ...args).all();
    return AR({
      ok: true,
      items: results.map((t) => ({
        id: t.ticket_id, user_id: t.user_id, username: t.username, full_name: t.full_name,
        subject: t.subject, status: t.status, status_text: TICKET_STATUS_FA[t.status] || t.status,
        created_at: t.created_at, updated_at: t.updated_at,
      })),
    });
  }

  if (M === "GET" && route === "ticket") {
    const t = await getTicket(env, q.get("id") || "");
    if (!t) return AR({ ok: false, error: "تیکت پیدا نشد." }, 404);
    const { results: msgs } = await db(env, "SELECT sender, text, created_at FROM ticket_messages WHERE ticket_id = ? ORDER BY id", t.ticket_id).all();
    return AR({
      ok: true,
      id: t.ticket_id, user_id: t.user_id, username: t.username, full_name: t.full_name,
      subject: t.subject, status: t.status, status_text: TICKET_STATUS_FA[t.status] || t.status,
      created_at: t.created_at, messages: msgs,
    });
  }

  if (M === "POST" && route === "ticket") {
    const a = String(body.action || "");
    const t = await getTicket(env, body.id);
    if (!t) return AR({ ok: false, error: "تیکت پیدا نشد." }, 404);
    if (a === "reply") {
      const text = String(body.text || "").trim().slice(0, 1500);
      if (!text) return AR({ ok: false, error: "متن پاسخ را وارد کن." }, 400);
      const ts = now();
      await db(env, "INSERT INTO ticket_messages (ticket_id, sender, text, created_at) VALUES (?, 'admin', ?, ?)", t.ticket_id, text, ts).run();
      await db(env, "UPDATE tickets SET status = 'answered', updated_at = ? WHERE ticket_id = ?", ts, t.ticket_id).run();
      await sendTicketAnswerToUser(env, t.ticket_id, text);
      return AR({ ok: true });
    }
    if (a === "close") {
      await db(env, "UPDATE tickets SET status = 'closed', updated_at = ? WHERE ticket_id = ?", now(), t.ticket_id).run();
      await send(env, t.user_id, `ℹ️ تیکت #${t.ticket_id} توسط پشتیبانی بسته شد.`);
      return AR({ ok: true });
    }
    return AR({ ok: false, error: "درخواست نامعتبر است." }, 400);
  }

  // ---------- پیام همگانی (پنل وب) ----------
  if (M === "POST" && route === "broadcast") {
    const text = String(body.text || "").trim();
    if (!text) return AR({ ok: false, error: "متن پیام را وارد کن." }, 400);
    if (text.length > 4000) return AR({ ok: false, error: "متن حداکثر ۴۰۰۰ کاراکتر باشد." }, 413);
    const n = await db(env, "SELECT COUNT(*) AS n FROM users").first();
    const r = await db(env,
      "INSERT INTO broadcasts (kind, content, total, status, created_at, created_by) VALUES ('text', ?, ?, 'sending', ?, 0)",
      text, n.n, now()).run();
    const b = await db(env, "SELECT * FROM broadcasts WHERE id = ?", r.meta.last_row_id).first();
    const result = await bcKick(env, b.id, superAdminId(env) || null);
    return AR({ ok: true, sent: result.sent, failed: result.failed, total: result.total, pending: !result.done });
  }

  return null;
}
