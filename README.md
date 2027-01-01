# AnderX vpn-bot

[English](#english) · [فارسی](#fa)

<a id="fa"></a>

<div dir="rtl" lang="fa">

## راهنمای فارسی

**AnderX vpn-bot** نسخهٔ ۴٫۰٫۰ یک ربات تلگرام و مینی‌اپ برای مدیریت عرضهٔ سرویس‌های VPN است. هدف آن مدیریت فروش و تحویل اشتراک، پشتیبانی و پیگیری سفارش در یک Worker است. برای عرضهٔ سرویس به لینک‌های آماده در انبار یا یک پنل PasarGuard تحت اختیار خود نیاز دارید. ربات سرور VPN را نصب نمی‌کند.

### امکانات و معماری

- ربات تلگرام کاتالوگ و سفارش‌ها، دریافت رسید، سرویس‌های من، کیف پول، کد تخفیف، دعوت دوستان، تست رایگان، تیکت پشتیبانی، قفل اختیاری عضویت در کانال رسمی و صدور کد تأیید موقت برنامه (با اعتبار ۳۰۰ ثانیه، دورهٔ انتظار ۱۲۰ ثانیه و ذخیرهٔ امن HMAC-SHA256) را ارائه می‌کند. مدیران از فرمان‌های نقش‌محور و ارسال همگانی دسته‌ای استفاده می‌کنند.
- مینی‌اپ در `/app` باز می‌شود. کاربر از داخل تلگرام کاتالوگ، پرداخت، سرویس‌ها، کیف پول، دعوت، تست و تیکت‌ها را می‌بیند. ابزارهای مدیریتی داخل مینی‌اپ بر اساس نقش فعال می‌شوند.
- پنل وب `/admin` برای مدیران دارای رمز مستقل است و سفارش، کاربر، بسته، انبار، تخفیف، پشتیبانی، تنظیمات و پنل تحویل را مدیریت می‌کند.
- سیستم نمایندگی (نسخهٔ ۴): کاربر از ربات یا مینی‌اپ درخواست نمایندگی می‌فرستد؛ مدیر ارشد تأیید یا رد می‌کند و درصد تخفیف (پیش‌فرض ۰٪)، سقف خرید روزانه (پیش‌فرض ۲۰) و حداکثر خرید گروهی (پیش‌فرض ۱۰) هر نماینده را تنظیم می‌کند. نماینده از کیف پول خرید گروهی با تحویل آنی انجام می‌دهد، آمار فروش امروز/ماه/کل و سهمش را می‌بیند و مدیر می‌تواند به همه‌ی نمایندگان پیام بفرستد. برای هر نماینده می‌توان سهمیه‌ی گرفتن تست (همیشگی/روزانه/ماهانه، پیش‌فرض خاموش) فعال کرد. مدیریت نمایندگان در ربات، مینی‌اپ و تب «👑 نمایندگان» پنل وب است.
- کلیدهای منو (نسخهٔ ۴): در تب «🧭 منوی اصلی» پنل وب می‌توان دکمه‌های منوی اصلی ربات و کاشی‌های مینی‌اپ را جداگانه روشن/خاموش کرد؛ خاموش کردن در سمت سرور هم اعمال می‌شود و دکمه‌ی پنل مدیریت همیشه می‌ماند.
- ارسال همگانی خودکار (نسخهٔ ۴): هر دسته‌ی `BROADCAST_CHUNK` (پیش‌فرض ۴۰) کاربر از طریق اتصال سرویسی `SELF` دسته‌ی بعدی را خودش زنجیره می‌کند و پیام پیشرفت زنده بعد از هر دسته ویرایش می‌شود؛ زمان‌بند هر دقیقه پشتیبان ادامه‌ی ارسال و هشدار/پنهان‌سازی انقضاست. کاربر حدود ۶ ساعت پیش از انقضای سرویس هشدار می‌گیرد و سرویس منقضی خودکار از فهرست‌ها پنهان می‌شود. کاربر می‌تواند همه‌ی سرویس‌هایش را یکجا از فهرست پاک کند (سرویس قطع نمی‌شود). پیام‌های تصمیم مدیران همگام می‌مانند: وقتی یک مدیر تأیید/رد می‌کند، نسخه‌ی بقیه‌ی مدیران با نتیجه ویرایش و دکمه‌های تصمیم حذف می‌شود. مینی‌اپ هدر Content-Security-Policy دارد.
- Cloudflare Workers کد JavaScript و صفحات HTML/CSS/JavaScript را اجرا یا ارائه می‌کند. D1 با اتصال `DB` نگه‌دارندهٔ وضعیت است. تلگرام رویدادها را به `POST /webhook` می‌فرستد. دو زمان‌بند پیش‌فرض فعال‌اند: هر دقیقه (`* * * * *`) برای ادامه‌ی ارسال همگانی، هشدار و پنهان‌سازی انقضای سرویس و پاک‌سازی پیام‌های همگام مدیران، و هر ساعت (`0 * * * *`) برای پاک‌سازی سفارش‌های منقضی و کارهای دوره‌ای.

| مسیر | نقش |
|---|---|
| `src/worker.js` | ربات، API، اتصال‌های خارجی و زمان‌بند |
| `src/miniapp.html` و `src/admin.html` | مینی‌اپ تلگرام و پنل وب |
| `migrations/` | ساختار پایهٔ D1 برای نصب تازه |
| `wrangler.example.jsonc` | قالب Worker، اتصال D1 و متغیرهای عادی |
| `.dev.vars.example` و `.env.example` | قالب تنظیمات محلی Worker و CLI |
| `test/` | آزمون محلی Worker و D1 |

### تصاویر رابط کاربری

تصاویر از اجرای محلی نسخهٔ ۲٫۳٫۲ و داده‌های ساختگی گرفته شده‌اند. نمونهٔ ربات، متن و دکمه‌های پاسخ واقعی Worker به پیام آزمایشی تلگرام را نمایش می‌دهد. رابط خود تلگرام، پرداخت زنده و محیط عملیاتی در این مجموعه نمایش داده نشده‌اند.

#### ربات تلگرام و مینی‌اپ

**ربات تلگرام.** پاسخ و منوی دستور `/start` در پیش‌نمایش محلی API تلگرام.

<img src="docs/screenshots/telegram-bot-start.webp" alt="پیش‌نمایش محلی پاسخ ربات و دکمه‌های منوی شروع" width="330">

**مینی‌اپ.** از راست به چپ، صفحهٔ خانه، کاتالوگ بسته‌های نمونه و پیش‌نمایش ثبت سفارش.

<img src="docs/screenshots/mini-app-home.webp" alt="خانهٔ مینی‌اپ برای کاربر نمونه" width="225"> <img src="docs/screenshots/mini-app-catalog.webp" alt="فروشگاه مینی‌اپ با بسته‌های آزمایشی" width="225"> <img src="docs/screenshots/mini-app-order-preview.webp" alt="پیش‌نمایش سفارش پیش از ثبت" width="225">

#### پنل مدیریت وب

**ورود.** فرم ورود به پنل با فیلد رمز خالی.

<img src="docs/screenshots/web-admin-login.webp" alt="صفحهٔ ورود پنل وب با فیلد رمز خالی" width="760">

**مدیریت بسته‌ها.** دسته‌بندی‌ها، ساخت بسته و بسته‌های آزمایشی.

<img src="docs/screenshots/web-admin-plans.webp" alt="دسته‌بندی و مدیریت بسته‌های آزمایشی در پنل وب" width="760">

### پیش‌نیاز و نصب

به Node.js نسخهٔ ۲۲٫۱۲ یا بالاتر و npm، حساب Cloudflare دارای Workers و D1، و حساب تلگرام نیاز دارید. Wrangler همراه وابستگی‌های توسعه نصب می‌شود. نشانی مخزن را با نشانی مخزن یا فورک خود جایگزین کنید. بلوک‌های فرمان به نحو Bash نوشته شده‌اند.

</div>

```bash
git clone https://github.com/alexanderson05/AnderX-vpn-bot.git
cd AnderX-vpn-bot
npm ci
cp wrangler.example.jsonc wrangler.jsonc
cp .dev.vars.example .dev.vars
```

<div dir="rtl" lang="fa">

### ربات تلگرام و تنظیمات

در [BotFather](https://t.me/BotFather) فرمان `/newbot` را بفرستید، نام و نام کاربری ربات را انتخاب و توکن را در محل امن ذخیره کنید. شناسه‌های مدیران، شناسهٔ عددی حساب کاربری تلگرام هستند. آن‌ها را از فیلد `message.from.id` در به‌روزرسانی حساب‌های خود از طریق یک ربات آزمایشی تحت اختیار خود به دست آورید. پس از راه‌اندازی، هر مدیر باید در گفت‌وگوی خصوصی با ربات `/start` را بفرستد تا دریافت پیام‌های مدیریتی ممکن شود. شناسهٔ چت گروه، شناسهٔ جداگانهٔ مالک یا توسعه‌دهنده، کلید پرداخت و توکن API دیگری در این نسخه لازم نیست.

| نام | نوع و الزام | مقدار و منبع |
|---|---|---|
| `DB` | اتصال اجباری D1 | نام اتصال ثابت است. نام و UUID پایگاه داده را از حساب خود وارد کنید. |
| `BOT_TOKEN` | Secret اجباری | توکن صادرشده از BotFather. نام کاربری ربات هنگام اجرا از تلگرام خوانده می‌شود. |
| `WEBHOOK_SECRET` | Secret اجباری | مقدار تصادفی مستقل با ۱ تا ۲۵۶ کاراکتر از حروف لاتین، رقم، خط تیره و زیرخط. پیشنهاد تولید `openssl rand -hex 32` است. |
| `ADMIN_IDS` | Secret پیشنهادی برای تنظیم خصوصی و لازم برای مدیریت | شناسه‌های عددی مدیران با کاما. اولین شناسه در حالت پیش‌فرض مدیر ارشد است. |
| `SUPER_ADMIN_ID` | Secret پیشنهادی برای تنظیم خصوصی، اختیاری | شناسهٔ مدیر ارشد. پیش‌فرض نخستین مقدار `ADMIN_IDS` است. |
| `VERIFY_APPROVER_ID` | Secret لازم برای بررسی احراز هویت | شناسهٔ عددی مسئول بررسی را وارد کنید. |
| `WEBAPP_URL` | متغیر عادی، لازم برای مینی‌اپ و `/setup` | نشانی عمومی HTTPS با مسیر `/app` روی همان Worker. |
| `ADMIN_PASSWORD` | Secret اختیاری، لازم برای ورود به پنل وب | حداقل ۸ کاراکتر. رمز بلند و یکتای تصادفی انتخاب کنید. |
| `PAY_INFO` | Secret اختیاری | توضیح کارت‌به‌کارت به‌عنوان مقدار جایگزین تنظیم پرداخت D1. برای کاربران مجاز قابل مشاهده است. |
| `PANEL_SECRET` | Secret اختیاری، توصیه‌شده برای PasarGuard | کلید تصادفی و پایدار برای رمزگذاری رمز پنل. پیش‌فرض `BOT_TOKEN` است. |
| `PANEL_KEY_NAMESPACE` | متغیر عادی، اختیاری | برای بازخوانی رمز پنل از پایگاه دادهٔ یک نصب قدیمی، فضای نام همان نصب را خصوصی تنظیم کنید. پیش‌فرض `anderx-panel` است. |
| `ALLOWED_ORIGINS` | متغیر عادی اختیاری | مبدأهای اضافی CORS به‌صورت جداشده با کاما. پیش‌فرض خالی است. |
| `BROADCAST_CHUNK` | متغیر عادی اختیاری | اندازهٔ دستهٔ ارسال همگانی. پیش‌فرض ۴۰ است؛ هر دسته از طریق `SELF` دسته‌ی بعدی را زنجیره می‌کند. ظرفیت واقعی به سهمیهٔ Worker و تلگرام محدود است. |
| `SELF` | اتصال سرویسی (Service Binding) لازم برای ارسال همگانی خودکار | در `services` فایل خصوصی `wrangler.jsonc` مقدار `binding` را `SELF` و `service` را دقیقاً نام همین Worker (همان مقدار `name`) بگذارید تا Worker بتواند خودش را برای ادامه‌ی دسته‌های ارسال فراخوانی کند. |
| زمان‌بندها (`triggers.crons`) | تنظیم اجباری در `wrangler.jsonc` | هر دو کرون `["* * * * *", "0 * * * *"]` لازم‌اند: دقیقه‌ای برای ارسال همگانی/انقضا و ساعتی برای پاک‌سازی. |
| `CLOUDFLARE_ACCOUNT_ID` و `CLOUDFLARE_API_TOKEN` | تنظیمات اختیاری CLI | شناسهٔ حساب خود و، برای CI بدون OAuth، توکن محدود حساب خود. جزء تنظیمات ربات نیستند. |
| `EXPECTED_BOT_ID` | متغیر اختیاری | شناسهٔ عددی مورد انتظار ربات برای راستی‌آزمایی `getMe` در قفل عضویت. |
| `OFFICIAL_CHANNEL_ID`، `OFFICIAL_CHANNEL_USERNAME`، `OFFICIAL_CHANNEL_URL` | متغیرهای اختیاری برای قفل عضویت کانال | شناسهٔ عددی، نام کاربری و نشانی کانال رسمی. در صورت تنظیم، عضویت پیش از `/start` و عملیات حساس بررسی می‌شود. |
| `AUDIT_GROUP_ID` و `AUDIT_TOPIC_ID` | متغیرهای اختیاری برای اعلان ممیزی کد برنامه | شناسهٔ گروه خصوصی و شمارهٔ تاپیک برای ارسال اعلان‌های ممیزی بدون افشای کد یا شناسهٔ کاربر. |

متغیرهای عادی Worker را در `vars` فایل خصوصی `wrangler.jsonc` قرار دهید. Secretها را در محیط Cloudflare به‌عنوان اتصال رمزگذاری‌شده ثبت کنید. در توسعهٔ محلی، مقادیر نمونهٔ `.dev.vars` را فقط با داده‌های آزمایشی عوض کنید. فایل خصوصی `.env` برای تنظیمات CLI است. این سه فایل خصوصی در Git نادیده گرفته می‌شوند.

### توسعه و آزمون محلی

شناسهٔ صفرِ نمونه برای شبیه‌ساز محلی است. این فرمان‌ها ساختار را روی D1 محلی اعمال، آزمون‌ها را جداگانه اجرا و بستهٔ Worker را بدون بارگذاری می‌سازند.

</div>

```bash
npx wrangler d1 migrations apply DB --local
npm test
npm run build
npm run dev
```

```bash
curl -fsS http://localhost:8787/
curl -fsS http://localhost:8787/api/catalog
curl -fsS http://localhost:8787/app
curl -fsS "http://localhost:8787/__scheduled?cron=*%20*%20*%20*%20*"
curl -fsS "http://localhost:8787/__scheduled?cron=*%20*%20*%20*%20*"
curl -fsS "http://localhost:8787/__scheduled?cron=0%20*%20*%20*%20*"
```

<div dir="rtl" lang="fa">

`/admin` را در مرورگر محلی باز کنید. دریافت پاسخ کاتالوگ با دسته‌های اولیه و فهرست خالی بسته‌ها در نصب تازه طبیعی است. قابلیت‌های شخصی مینی‌اپ به دادهٔ ورود امضاشدهٔ تلگرام وابسته‌اند و باید از داخل ربات تست شوند. برای تست زنده از ربات آزمایشی و Worker جداگانهٔ خود با HTTPS استفاده کنید. این مجموعه آزمون با سرویس زندهٔ پرداخت یا PasarGuard تماس نمی‌گیرد.

### اتصال به Cloudflare و استقرار

۱. با حساب خود وارد شوید. `whoami` حساب‌های قابل دسترسی را نشان می‌دهد. اگر بیش از یک حساب دارید، `account_id` حساب مورد نظر را در نسخهٔ خصوصی `wrangler.jsonc` تعیین کنید. پایگاه D1 را در همان حساب بسازید.

</div>

```bash
npx wrangler login
npx wrangler whoami
npx wrangler d1 create anderx-vpn-bot
```

<div dir="rtl" lang="fa">

۲. نام و شناسهٔ پایگاه دادهٔ خروجی را در `database_name` و `database_id` قرار دهید و `binding` را `DB` نگه دارید. نام Worker را در `name` انتخاب کنید و همان نام را در اتصال سرویسی `SELF` (فیلد `service`) و هر دو کرون `* * * * *` و `0 * * * *` را در `triggers.crons` نگه دارید؛ `BROADCAST_CHUNK` پیش‌فرض ۴۰ است. در حساب خود یک زیردامنهٔ `workers.dev` فعال کنید یا یک دامنهٔ سفارشی تحت مالکیت خود وصل کنید. `WEBAPP_URL` را با نشانی عمومی HTTPS و مسیر `/app` همان Worker تنظیم کنید. فهرست مهاجرت‌ها را بررسی کنید و آن‌ها را به ترتیب (`0001`، `0002` و سپس `0003_v4.sql` نسخهٔ ۴) به D1 تازهٔ خود اعمال کنید؛ برای ارتقا از نسخهٔ ۳ فقط `0003_v4.sql` جدید است. نسخهٔ پایه برای پایگاه خالی است و دادهٔ نمونه یا رکورد مشتری ندارد.

</div>

```bash
npx wrangler d1 migrations list DB --remote
npx wrangler d1 migrations apply DB --remote
```

<div dir="rtl" lang="fa">

۳. در پوشهٔ `.wrangler` یک فایل خصوصی `secrets.json` ایجاد کنید. کلیدهای لازم را با مقادیر واقعی حساب خود جایگزین کنید. کلیدهای اختیاری مورد نیاز را از جدول اضافه کنید. نخستین `deploy`، Worker و اتصال Secretها را در حساب شما ایجاد می‌کند. `secret list` نام اتصال‌ها را نمایش می‌دهد و `secret put` برای تعویض یک Secret از ورودی تعاملی استفاده می‌کند.

</div>

```json
{
  "BOT_TOKEN": "<YOUR_TELEGRAM_BOT_TOKEN>",
  "WEBHOOK_SECRET": "<YOUR_RANDOM_TELEGRAM_WEBHOOK_SECRET>",
  "ADMIN_IDS": "<YOUR_TELEGRAM_USER_ID>",
  "VERIFY_APPROVER_ID": "<YOUR_VERIFIER_TELEGRAM_USER_ID>",
  "ADMIN_PASSWORD": "<YOUR_LONG_UNIQUE_WEB_ADMIN_PASSWORD>"
}
```

```bash
mkdir -p .wrangler
# Save the private JSON shown above as .wrangler/secrets.json.
npx wrangler deploy --secrets-file .wrangler/secrets.json
npx wrangler secret list
# Example of a future secret rotation:
# npx wrangler secret put ADMIN_PASSWORD
```

<div dir="rtl" lang="fa">

۴. همین Worker را برای ثبت وب‌هوک، فرمان‌ها و دکمهٔ منوی مینی‌اپ فراخوانی کنید. مسیر `GET /setup` در نسخهٔ ۴٫۰٫۰ مقدار `WEBHOOK_SECRET` را از پارامتر `key` می‌خواند. دستور زیر مقدار را بدون نمایش می‌گیرد. قالب Wrangler رشتهٔ پرس‌وجو را از لاگ‌ها و ردگیری‌های Worker حذف می‌کند. نشانی کامل درخواست را در مرورگر، گزارش‌ها یا پیام‌ها ثبت نکنید. ربات فقط رویدادهای پیام و callback را ثبت می‌کند. برای افزودن مینی‌اپ اصلی به نمایهٔ ربات به‌صورت اختیاری در BotFather همان نشانی `/app` را وارد کنید. ثبت مجدد روی همان ربات، مقصد وب‌هوک آن را به این نصب تغییر می‌دهد.

</div>

```bash
BASE_URL='https://your-worker.example.org'
read -r -s -p 'Webhook secret: ' WEBHOOK_SECRET
printf '\n'
printf 'url = "%s/setup?key=%s"\n' "$BASE_URL" "$WEBHOOK_SECRET" \
  | curl -fsS --config -
unset WEBHOOK_SECRET
curl -fsS "$BASE_URL/"
curl -fsS "$BASE_URL/api/catalog"
```

<div dir="rtl" lang="fa">

### پرداخت، تحویل و بررسی بعد از استقرار

- یک دسته و بسته بسازید. لینک‌های آماده را در انبار همان بسته وارد کنید یا در `/admin` یک PasarGuard با نشانی HTTPS، حساب مدیریتی اختصاصی و گروه‌های مناسب تنظیم کنید. امکان تحویل خودکار و تست رایگان به منبع پیکربندی‌شده وابسته است.
- برای کارت‌به‌کارت، اطلاعات دریافت وجه را در تنظیمات پنل یا `PAY_INFO` قرار دهید. کاربر واجد شرایط رسید می‌فرستد و مدیر آن را بررسی می‌کند. شارژ کیف پول هم رسید و بررسی دارد. موجودی کیف پول داخلی پس از شارژ قابل استفاده است.
- برای پرداخت رمزارزی، نشانی‌های کیف پول TRX، USDT روی TRC20 و TON را در تنظیمات وارد کنید. نرخ‌ها از API عمومی قیمت و در صورت نیاز از نرخ دستی دلار به تومان استفاده می‌کنند. کاربر TXID می‌فرستد و مدیر پرداخت را بررسی می‌کند. این نسخه درگاه پرداخت خودکار، کلید API پرداخت، webhook پرداخت یا تأیید خودکار روی زنجیره ندارد.
- خروجی `/setup` را برای `webhook.ok`، `menu.ok` و `commands.default` ببینید. تعداد مدیرانی که فرمان‌های خصوصی برایشان ثبت شده در `commands.admins` می‌آید. در تلگرام `/start` را بزنید، مینی‌اپ را از دکمهٔ منو باز کنید و یک سفارش و تیکت آزمایشی انجام دهید. با یک حساب عادی و یک حساب مدیر دسترسی‌ها را جداگانه بررسی کنید.

### رفع اشکال، امنیت و نگه‌داری

- کاتالوگ خالی: اتصال `DB` و مهاجرت‌ها را بررسی کنید و اولین بستهٔ فعال را بسازید. خطای ۴۰۱ مینی‌اپ: آن را از داخل ربات باز کنید و توکن و تازگی دادهٔ ورود را بررسی کنید.
- وب‌هوک پاسخ نمی‌دهد: تنظیم `WEBAPP_URL`، HTTPS و یکی بودن `WEBHOOK_SECRET` در Worker و مرحلهٔ ثبت را بررسی کنید. در فراخوانی `GET /setup` پارامتر `key` را مطابق نمونه تنظیم کنید. در صورت شکست ثبت فرمان مدیر، گفت‌وگوی خصوصی مدیر را با `/start` آغاز و دوباره ثبت کنید.
- پنل وب یا تحویل مشکل دارد: `ADMIN_PASSWORD`، گواهی HTTPS و دسترسی گروه‌های PasarGuard را بررسی کنید. ثابت ماندن `PANEL_SECRET` و فضای نام برای خواندن رمزهای ذخیره‌شده لازم است. اگر کلید از توکن ربات گرفته شده، پیش از چرخش توکن برای ثبت مجدد پنل‌ها برنامه‌ریزی کنید.
- دسترسی D1 و پنل را محدود کنید. D1 می‌تواند شناسه‌های تلگرام، اطلاعات احراز هویت، رسید و لینک‌های تحویل را نگه دارد. از دادهٔ ساختگی برای توسعه استفاده کنید، اسرار را در Git یا گزارش خطا قرار ندهید و دسترسی‌ها و دورهٔ نگه‌داری داده را برای نصب خود تعیین کنید.
- برای ارتقا، تغییرات انتشار را بررسی کنید، از D1 خود نسخهٔ پشتیبان خصوصی بگیرید، `npm ci`، آزمون‌ها و `npm run build` را اجرا کنید، مهاجرت‌های جدید را اول محلی و سپس روی D1 متعلق به خود اعمال کنید و مجدداً deploy و بررسی کنید. مهاجرت اعمال‌شده را بازنویسی نکنید. بعد از تغییر نشانی یا Secret وب‌هوک، `/setup` را دوباره اجرا کنید.
- برای مشارکت، یک issue یا pull request با مراحل بازتولید و دادهٔ ساختگی بفرستید. تغییر تنظیمات و مهاجرت را در هر دو بخش README به‌روز کنید.

### تغییرات نسخهٔ ۴٫۰٫۰

- سیستم نمایندگی کامل: درخواست و تأیید/رد، تخفیف و سقف خرید روزانه و گروهی، خرید گروهی از کیف پول با تحویل آنی، آمار فروش و سهم، پیام به نمایندگان و سهمیه‌ی تست نماینده (همیشگی/روزانه/ماهانه)؛ مدیریت در ربات، مینی‌اپ و تب «👑 نمایندگان» پنل وب.
- تب «🧭 منوی اصلی» در پنل وب: روشن/خاموش کردن دکمه‌های منوی ربات و کاشی‌های مینی‌اپ با اعمال سمت سرور.
- ارسال همگانی کاملاً خودکار با زنجیره‌ی `SELF` و دسته‌های ۴۰تایی (`BROADCAST_CHUNK`)، پیام پیشرفت زنده و دکمه‌ی توقف؛ کرون دقیقه‌ای به‌عنوان پشتیبان.
- هشدار حدود ۶ ساعت پیش از انقضای سرویس و پنهان‌سازی خودکار سرویس منقضی از فهرست ربات و مینی‌اپ؛ دکمه‌ی «پاک کردن همه سرویس‌ها از لیست».
- همگام‌سازی پیام‌های تصمیم مدیران و اعتبارسنجی فرم درخواست نمایندگی.
- هدر Content-Security-Policy برای مینی‌اپ و مهاجرت `0003_v4.sql` (جدول‌های `rep_requests`، `reps`، `rep_trials`، `admin_msgs` و ستون‌های پیشرفت ارسال و هشدار انقضا). ارتقا: مهاجرت را اعمال کنید، `SELF` و هر دو کرون را در `wrangler.jsonc` خصوصی اضافه کنید و دوباره deploy کنید.

### مجوز

کد AnderX vpn-bot تحت [مجوز MIT](LICENSE) منتشر می‌شود. در نسخه‌ها یا بخش‌های قابل توجهی که بازنشر می‌کنید، اطلاعیهٔ حق نشر و متن مجوز را حفظ کنید. [اطلاعیه‌های شخص ثالث](docs/third-party-notices.md)

</div>

<a id="english"></a>

## English guide

**AnderX vpn-bot** version 4.0.0 is a Telegram bot and Mini App for operating a VPN-service catalog. The project handles subscription sales, delivery, support, and order tracking in one Worker. Supply your own stock links or a PasarGuard panel that you operate. The application does not install VPN servers.

### Features and architecture

- The Telegram bot provides the catalog, orders, receipts, service history, an internal wallet, coupon codes, referrals, free trials, support tickets, an optional mandatory channel membership gate, and temporary app verification codes (CSPRNG + HMAC-SHA256, 300s expiry, 120s cooldown, atomic D1 enforcement, and a durable privacy-preserving audit outbox). Staff can use role-based commands and resumable batched broadcasts.
- The Mini App at `/app` provides the catalog, checkout, services, wallet, referrals, trials, and tickets inside Telegram. Staff tools appear according to the user’s role.
- The password-protected web console at `/admin` manages orders, users, plans, stock, discounts, support, settings, and delivery panels.
- Representative (reseller) system (v4): users apply from the bot or Mini App; the super admin approves or rejects and sets each rep's discount (default 0%), daily purchase cap (default 20), and bulk-buy max (default 10). Reps buy in bulk from their wallet with instant delivery, see today/month/total sales and their share, and staff can broadcast to all reps. A per-rep trial quota (forever/daily/monthly, off by default) can be enabled. Reps are managed in the bot, the Mini App, and the «👑 نمایندگان» tab of the web console.
- Menu toggles (v4): the «🧭 منوی اصلی» tab of the web console switches bot main-menu buttons and Mini App tiles on/off separately; disabling is also enforced server-side, and the admin-panel entry always stays.
- Automated broadcasts (v4): each `BROADCAST_CHUNK` batch (default 40 users) chains the next batch through the `SELF` service binding, with a live progress message edited after every batch; the every-minute cron is the backup that advances broadcasts and handles expiry warnings/hiding. Users are warned about 6 hours before a service expires, expired services are hidden from lists automatically, and users can clear all their services from the list at once (services are not cut off). Admin decision messages stay in sync: when one admin approves/rejects, the other admins' copies are edited with the outcome and the decision buttons removed. The Mini App is served with a Content-Security-Policy header.
- Cloudflare Workers runs the JavaScript handler and serves the HTML/CSS/JavaScript interfaces. D1 persists state through the `DB` binding. Telegram sends events to `POST /webhook`. Two crons run by default: every minute (`* * * * *`) advances broadcasts, sends expiry warnings, hides expired services, and prunes synced admin messages; hourly (`0 * * * *`) expires old orders and runs periodic jobs.

| Path | Purpose |
|---|---|
| `src/worker.js` | Bot, API, external integrations, and cron handler |
| `src/miniapp.html` and `src/admin.html` | Telegram Mini App and web console |
| `migrations/` | Initial schema for a fresh D1 database |
| `wrangler.example.jsonc` | Worker, D1 binding, and plaintext variable template |
| `.dev.vars.example` and `.env.example` | Local Worker and CLI configuration templates |
| `test/` | Local Worker and D1 smoke tests |

### Interface screenshots

These captures use version 2.3.2 running locally with synthetic data. The bot preview renders the Worker’s actual reply text and buttons for a synthetic Telegram update. The gallery does not show the Telegram client, live payments, or production interfaces.

#### Telegram bot and Mini App

**Telegram bot.** The `/start` reply and keyboard in a local Telegram Bot API preview.

<img src="docs/screenshots/telegram-bot-start.webp" alt="Local preview of the Telegram bot start reply and inline keyboard" width="330">

**Mini App.** Home, a synthetic plan catalog, and an order preview before submission.

<img src="docs/screenshots/mini-app-home.webp" alt="Mini App home for a synthetic user" width="225"> <img src="docs/screenshots/mini-app-catalog.webp" alt="Mini App catalog with synthetic plans" width="225"> <img src="docs/screenshots/mini-app-order-preview.webp" alt="Mini App order preview before submission" width="225">

#### Web admin

**Sign-in.** The web admin form with the password field empty.

<img src="docs/screenshots/web-admin-login.webp" alt="Web admin sign-in with empty password field" width="760">

**Plan management.** Categories, the plan form, and synthetic plans.

<img src="docs/screenshots/web-admin-plans.webp" alt="Web admin plan management with synthetic categories and plans" width="760">

### Requirements and installation

Use Node.js 22.12 or later with npm, a Cloudflare account with Workers and D1, and a Telegram account. The development dependencies include Wrangler. Replace the clone URL with the URL of the repository or your fork. Commands use Bash syntax.

```bash
git clone https://github.com/alexanderson05/AnderX-vpn-bot.git
cd AnderX-vpn-bot
npm ci
cp wrangler.example.jsonc wrangler.jsonc
cp .dev.vars.example .dev.vars
```

### Telegram bot and configuration

Send `/newbot` to [BotFather](https://t.me/BotFather), choose a display name and username, and save the returned token securely. Configure administrators by numeric Telegram **user ID**. You can read your own accounts’ IDs from `message.from.id` in updates to a disposable test bot you control. After deployment, each administrator should send `/start` in a private chat with the bot so Telegram can deliver admin messages. This version requires no group chat ID, separate developer or owner ID, payment gateway credential, or additional API token.

| Name | Type and requirement | Source and default |
|---|---|---|
| `DB` | Required D1 binding | Keep the binding name. Use your own database name and UUID. |
| `BOT_TOKEN` | Required secret | The token from BotFather. The bot resolves its username through Telegram. |
| `WEBHOOK_SECRET` | Required secret | An independent random value of 1–256 letters, numbers, underscores, or hyphens. `openssl rand -hex 32` generates a suitable value. |
| `ADMIN_IDS` | Private setting, use a secret. Required for staff access. | Comma-separated numeric Telegram user IDs. The first is the default super admin. |
| `SUPER_ADMIN_ID` | Optional private setting, use a secret. | Telegram user ID for the super admin. Defaults to the first entry in `ADMIN_IDS`. |
| `VERIFY_APPROVER_ID` | Private setting, use a secret. Required for verification review. | Set the Telegram user ID of the verification reviewer. |
| `WEBAPP_URL` | Plaintext variable, required for the Mini App and `/setup` | Public HTTPS URL ending in `/app` on this Worker. |
| `ADMIN_PASSWORD` | Optional secret, required for web console login | Use a long, unique password. The implementation requires at least eight characters. |
| `PAY_INFO` | Optional secret | Fallback transfer instructions when D1 has no payment text. Eligible users can read it. |
| `PANEL_SECRET` | Optional secret, recommended for PasarGuard | Stable random encryption key material for stored panel passwords. Defaults to `BOT_TOKEN`. |
| `PANEL_KEY_NAMESPACE` | Optional plaintext variable | For an older self-hosted database, privately configure its legacy key namespace if needed to decrypt panel passwords. Defaults to `anderx-panel`. |
| `ALLOWED_ORIGINS` | Optional plaintext variable | Comma-separated extra CORS origins. Defaults to empty. |
| `BROADCAST_CHUNK` | Optional plaintext variable | Broadcast batch size, default 40; each batch chains the next through `SELF`. Cloudflare and Telegram quotas limit actual throughput. |
| `SELF` | Service binding, required for automated broadcasts | In `services` in your private `wrangler.jsonc`, set `binding` to `SELF` and `service` to exactly this Worker's own name (the same value as `name`) so the Worker can call itself to continue broadcast batches. |
| Cron triggers (`triggers.crons`) | Required in `wrangler.jsonc` | Both `["* * * * *", "0 * * * *"]` are required: the minute cron for broadcasts/expiry and the hourly cron for cleanup. |
| `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` | Optional CLI settings | Your own account ID and a scoped token for CI if you use token authentication. They are outside the bot’s runtime configuration. |
| `EXPECTED_BOT_ID` | Optional plaintext variable | Expected numeric bot ID verified via `getMe` during channel gate checks. |
| `OFFICIAL_CHANNEL_ID`, `OFFICIAL_CHANNEL_USERNAME`, `OFFICIAL_CHANNEL_URL` | Optional plaintext variables | Numeric channel ID, username, and invite URL to enforce mandatory channel membership on `/start` and protected actions. |
| `AUDIT_GROUP_ID`, `AUDIT_TOPIC_ID` | Optional plaintext variables | Private group ID and topic thread ID for pseudonymous app-verification audit notifications (`#کد_برنامه`). |

Store ordinary variables in `vars` in your private `wrangler.jsonc`. Cloudflare Worker secrets are encrypted bindings. For local development, replace values in `.dev.vars` with test-only values. Private `.env` is for CLI settings. Git ignores all three local files.

### Local development and testing

The all-zero UUID in the template is for the local emulator. These commands migrate local D1, run isolated smoke tests, and build the Worker without uploading it.

```bash
npx wrangler d1 migrations apply DB --local
npm test
npm run build
npm run dev
```

```bash
curl -fsS http://localhost:8787/
curl -fsS http://localhost:8787/api/catalog
curl -fsS http://localhost:8787/app
curl -fsS "http://localhost:8787/__scheduled?cron=0%20*%20*%20*%20*"
```

Open `/admin` in a local browser. A fresh catalog returns starter categories and an empty plan list. Personalized Mini App features require signed Telegram launch data. Use your own separate test bot and an isolated HTTPS Worker for live Telegram testing. The smoke tests do not contact live payment services or PasarGuard.

### Connect to Cloudflare and deploy

1. Authorize Wrangler in your own Cloudflare account. `whoami` lists accessible accounts. If you can access multiple accounts, pin your intended `account_id` in your private `wrangler.jsonc`. Create D1 in that account.

   ```bash
   npx wrangler login
   npx wrangler whoami
   npx wrangler d1 create anderx-vpn-bot
   ```

2. Copy the database name and UUID to `database_name` and `database_id` and keep `binding` as `DB`. Choose your Worker's `name`, put the same name in the `SELF` service binding's `service` field, and keep both crons `* * * * *` and `0 * * * *` in `triggers.crons`; `BROADCAST_CHUNK` defaults to 40. Enable your account’s `workers.dev` subdomain or configure a custom domain you control. Set `WEBAPP_URL` to the public HTTPS address of the same Worker, including `/app`. Check then apply the database migrations in order (`0001`, `0002`, then v4's `0003_v4.sql`) to your own fresh D1 database; upgrading from v3 only adds `0003_v4.sql`. The baseline contains schema only.

   ```bash
   npx wrangler d1 migrations list DB --remote
   npx wrangler d1 migrations apply DB --remote
   ```

3. Make a private `.wrangler/secrets.json` containing the JSON below. Replace placeholders and add optional secret bindings from the configuration table as needed. The first `deploy` creates the Worker and uploads the secrets in your account. `secret list` prints binding names. `secret put` accepts a new value interactively for later rotation.

   ```json
   {
     "BOT_TOKEN": "<YOUR_TELEGRAM_BOT_TOKEN>",
     "WEBHOOK_SECRET": "<YOUR_RANDOM_TELEGRAM_WEBHOOK_SECRET>",
     "ADMIN_IDS": "<YOUR_TELEGRAM_USER_ID>",
     "VERIFY_APPROVER_ID": "<YOUR_VERIFIER_TELEGRAM_USER_ID>",
     "ADMIN_PASSWORD": "<YOUR_LONG_UNIQUE_WEB_ADMIN_PASSWORD>"
   }
   ```

   ```bash
   mkdir -p .wrangler
   # Save the private JSON shown above as .wrangler/secrets.json.
   npx wrangler deploy --secrets-file .wrangler/secrets.json
   npx wrangler secret list
   # Example of a future secret rotation:
   # npx wrangler secret put ADMIN_PASSWORD
   ```

4. Version 4.0.0 uses `GET /setup` with `WEBHOOK_SECRET` in the `key` query parameter. The command below reads the value without echoing it. The Wrangler template removes query strings from Worker logs and traces. Keep the full request URL out of browser history, logs, and messages. This registers the webhook, bot commands, and Mini App menu button. The webhook accepts Telegram message and callback updates. You can also enable the primary Mini App on the bot’s profile through BotFather using the same `/app` URL. Running setup for a bot that already uses another webhook changes its destination to this installation.

   ```bash
   BASE_URL='https://your-worker.example.org'
   read -r -s -p 'Webhook secret: ' WEBHOOK_SECRET
   printf '\n'
   printf 'url = "%s/setup?key=%s"\n' "$BASE_URL" "$WEBHOOK_SECRET" \
     | curl -fsS --config -
   unset WEBHOOK_SECRET
   curl -fsS "$BASE_URL/"
   curl -fsS "$BASE_URL/api/catalog"
   ```

### Payments, delivery, and post-deployment verification

- Create a category and a plan. Load your own subscription links into stock, or connect a PasarGuard panel in `/admin` with a valid HTTPS URL, dedicated login, and appropriate groups. Automatic delivery and trials require configured stock or a panel.
- Set payment instructions in the console or through `PAY_INFO` for manual card transfers. Eligible users upload receipts for staff review. Wallet top-ups also use receipts and manual review. Approved balance can be used for checkout.
- Configure your own TRX, USDT-TRC20, or TON addresses to enable crypto payments. Quotes use public market-data endpoints and can fall back to a configured USD-to-toman rate. Customers submit a transaction ID for staff review. This release has no automatic gateway, merchant API keys, payment webhooks, or on-chain confirmation.
- Check `webhook.ok`, `menu.ok`, and `commands.default` in the setup response. `commands.admins` counts registered private admin command menus. Send `/start` in Telegram, open the Mini App from the menu, and walk through a test order and support ticket. Check access with a regular account and a staff account.

### Troubleshooting, security, and updates

- **Empty catalog or Mini App 401.** For an empty catalog, verify the `DB` binding, apply migrations, and create an active plan. For 401 responses, open the Mini App inside Telegram and verify the bot token and freshness of the launch data.
- **Webhook or command registration fails.** Check HTTPS, `WEBAPP_URL`, and matching `WEBHOOK_SECRET` values in the Worker and setup request. Use `GET /setup` with the `key` parameter as shown above. If private admin command registration fails, have the administrator send `/start` and run setup again.
- **Web console or delivery fails.** Check `ADMIN_PASSWORD`, the PasarGuard HTTPS certificate, and group access. Keep `PANEL_SECRET` and the key namespace stable to decrypt panel passwords. If panel encryption uses the bot token fallback, plan to re-enter panel credentials before rotating the token.
- **Operate with private data.** Restrict D1 and admin access. D1 can hold Telegram IDs, identity-verification details, receipts, and subscription links. Develop with synthetic records, keep secrets out of commits and diagnostic output, and set access and retention rules for your installation.
- **Update.** Review release changes, back up your D1 privately, run `npm ci`, tests, and the dry-run build, apply new migrations locally and then to your own hosted D1, and redeploy and verify. Leave applied migrations intact. Re-run setup when the public URL or webhook secret changes.
- **Contribute.** Open an issue or a pull request with reproducible steps and synthetic data. Update both README sections when changing configuration or deployment.

### Changelog — v4.0.0

- Full representative system: applications with approve/reject, discount plus daily and bulk caps, bulk wallet purchases with instant delivery, sales stats and share, broadcast-to-reps, and per-rep trial quotas (forever/daily/monthly); managed in the bot, Mini App, and the «👑 نمایندگان» web-console tab.
- «🧭 منوی اصلی» web-console tab: toggle bot main-menu buttons and Mini App tiles, enforced server-side.
- Fully automated broadcasts chained through the `SELF` binding in batches of 40 (`BROADCAST_CHUNK`), with live progress and a stop button; the every-minute cron is the backup.
- Expiry warning about 6 hours before a service ends, automatic hiding of expired services from bot and Mini App lists, and a clear-all-services-from-list action.
- Admin decision-message sync across admins and representative-application validation.
- Content-Security-Policy header for the Mini App and migration `0003_v4.sql` (`rep_requests`, `reps`, `rep_trials`, `admin_msgs`, plus broadcast-progress and expiry-warning columns). To upgrade: apply the migration, add `SELF` and both crons to your private `wrangler.jsonc`, and redeploy.

### License

AnderX vpn-bot is available under the [MIT License](LICENSE). Keep the copyright and license notices in copies or substantial portions you distribute. [Third-party notices](docs/third-party-notices.md)

[Cloudflare Wrangler](https://developers.cloudflare.com/workers/wrangler/) · [Cloudflare D1 migrations](https://developers.cloudflare.com/d1/reference/migrations/) · [Telegram Mini Apps](https://core.telegram.org/bots/webapps)
