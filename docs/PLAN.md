<div dir="rtl">

# طرح معماری و پیاده‌سازی نهایی اپلیکیشن Second Brain با Rust

## هدف پروژه

ساخت یک اپلیکیشن متن‌باز (**GPL-3.0-or-later**) به‌عنوان **Second Brain** با هسته‌ی **Rust** و پشتیبانی هم‌زمان از ورودی **متنی** و **صوتی**. برنامه روی دسکتاپ برای **Linux، macOS و Windows** به‌صورت کامل پیاده‌سازی می‌شود و در همان ابتدا یک **سرور همگام‌سازی و آپدیت (Rust / Axum)** و تمام قراردادهای لازم برای اضافه‌شدن **اپلیکیشن موبایل** در آینده (بدون پیاده‌سازی زودهنگام UI موبایل) در طراحی لحاظ می‌شود.

---

## تصمیم‌های نهایی‌شده بر اساس بازخورد شما

| بخش | تصمیم نهایی | دلیل اصلی |
| :--- | :--- | :--- |
| **مجوز پروژه** | **`GPL-3.0-or-later`** (با استثنای اپ‌استور برای موبایل آینده) | هم‌راستا با مجوز کتابخانه‌ی `dkaraush/tinyasr` و بدون هیچ اصطکاک حقوقی |
| **فریم‌ورک دسکتاپ** | **`Tauri v2`** + هسته‌ی خالص Rust (Linux / macOS / Windows از روز اول) | سبک، کراس‌پلتفرم، پشتیبانی عالی از فارسی/BiDi و آماده‌ی آپدیت خودکار |
| **زبان اپلیکیشن (i18n)** | **دوزبانه‌ی کامل فارسی (`fa` / RTL) و انگلیسی (`en` / LTR)** از روز اول | تغییر پویای کل رابط کاربری، جهت (`dir`)، فونت‌ها، پیام‌های خطا و پرامپت‌ها بر اساس زبان انتخابی |
| **ویرایشگر متن** | **`CodeMirror 6` + Live Preview** | نزدیک‌ترین تجربه به Obsidian، فایل `.md` به‌عنوان منبع حقیقت و پایدارترین رفتار برای متن ترکیبی فارسی و کدهای انگلیسی |
| **مدل ذخیره‌سازی و شروع کار** | **Local-First + آپشن Server Sync** (پرسش در Onboarding + فلوی Auth) | حفظ سرعت و مالکیت آفلاین همراه با همگام‌سازی لحظه‌ای بین دسکتاپ و موبایل |
| **روش همگام‌سازی** | **سرور اختصاصی Rust (`axum` + WebSocket) + `Loro CRDT`** | پشتیبانی هم‌زمان از پوش لحظه‌ای، Auth، ادغام/مهاجرت هوشمند، RAG سروری و Check for Updates |
| **سرور (زبان و فریم‌ورک)** | **Rust + `axum` 0.8 + `tokio` + `sqlx` 0.8 + `PostgreSQL`** | اشتراک صددرصدی Crateها با دسکتاپ و موبایل (`sb-core`, `sb-rag`, `sb-sync`, `Loro`) و مصرف منابع بسیار پایین |
| **سیستم RAG** | **Agentic Hybrid GraphRAG دوحالته** (متنی عمیق + صوتی سریع) | ترکیب دقیق جست‌وجوی کلیدواژه، معنایی، گراف `petgraph`/رابطه‌ای و Reranking |
| **مکانیزم آپدیت** | **`tauri-plugin-updater`** متصل به Endpoint اختصاصی روی سرور `axum` | پشتیبانی از امضای دیجیتال (Ed25519 minisign) برای دسکتاپ + طرح API آماده برای موبایل |

---

## نکات مهم معماری و سازگاری

> [!IMPORTANT]
> **انتخاب حالت ذخیره‌سازی و حریم خصوصی (Server-readable در برابر E2EE):** وقتی کاربر همگام‌سازی روی سرور را انتخاب می‌کند، دو حالت قابل پشتیبانی در طراحی وجود دارد:
> - **حالت استاندارد (پیش‌فرض سرور):** سرور می‌تواند محتوا را ایندکس کند، امبدینگ بسازد و جست‌وجوی RAG/گرافی را در سمت سرور اجرا کند (مناسب برای خودمیزبانی / Self-hosted و دسترسی سریع موبایل).
> - **حالت رمزگذاری سرتاسری اختیاری (Zero-Knowledge E2EE با `Argon2id` + `XChaCha20-Poly1305`):** سرور فقط بایت‌های رمز‌شده را نگهداری می‌کند و هیچ‌گاه متن را نمی‌بیند؛ در این حالت امبدینگ و RAG فقط روی دستگاه‌های کاربر انجام می‌شود.

> [!NOTE]
> **تفاوت مهم در ابعاد `gemini-embedding-2` و `pgvector`:** مدل `gemini-embedding-2` از **MRL (Matryoshka Representation Learning)** همراه با **نرمال‌سازی مجدد خودکار (Automatic Renormalization)** برای ابعاد `768`، `1536` و `3072` پشتیبانی می‌کند. در PostgreSQL با افزونه‌ی `pgvector`، ایندکس HNSW روی نوع `vector` تا `2000` بُعد و روی نوع `halfvec` تا `4000` بُعد را پشتیبانی می‌کند؛ بنابراین ذخیره با `halfvec(3072)` یا `vector(1536)` روی سرور، سریع‌ترین و بهینه‌ترین تعادل را ایجاد می‌کند.

> [!TIP]
> **تمرکز فاز فعلی (دسکتاپ‌محور + آمادگی موبایل):** طبق نظر شما، در فازهای فعلی اپلیکیشن موبایل ساخته **نمی‌شود**، اما شناسه‌های `UUIDv7`، پروتکل سینک CRDT، فلوی مهاجرت/ادغام دوطرفه، API سرور با مستندات OpenAPI (`utoipa`) و Endpoint آپدیت موبایل به‌طور کامل پیش‌بینی و پیاده‌سازی می‌شوند تا ساخت کلاینت موبایل در آینده بسیار سریع باشد.

---

## انتخاب تطبیقی پایگاه داده و مدل امبدینگ بر اساس نوع دستگاه

| محیط اجرا | ذخیره‌سازی و پایگاه داده | گراف و جست‌وجوی کلیدواژه | امبدینگ پیشنهادی خودکار (ابری پیش‌فرض / محلی آفلاین) |
| :--- | :--- | :--- | :--- |
| **دسکتاپ (لوکال)** | پوشه‌ی `.md` + **`SQLite`** (`rusqlite` + `sqlite-vec`) | `FTS5` (ستون نرمال‌شده فارسی/انگلیسی) + **`petgraph`** در حافظه | **`gemini-embedding-2` با بُعد `1536`** / محلی: **`BAAI/bge-m3`** |
| **موبایل (آینده، لوکال)** | پوشه‌ی `.md` در Sandbox + **`SQLite`** سبک (`sqlite-vec` اختیاری) | `FTS5` + پیمایش ۱ تا ۲ گامی با CTE بازگشتی SQLite | **`gemini-embedding-2` با بُعد `768`** / محلی: **`EmbeddingGemma 2`** |
| **سرور (همگام‌سازی)** | **`PostgreSQL` 17/18** + **`pgvector`** (HNSW) + **`MinIO`** (Object Store سازگار با S3 برای صوت/پیوست/فایل‌های آپدیت) | **`ParadeDB pg_search`** (BM25 مبتنی بر Tantivy داخل Postgres!) + جداول یال گرافی رابطه‌ای | **`gemini-embedding-2` با بُعد `3072` (`halfvec`) یا `1536` (`vector`)** / محلی سرور: **`BAAI/bge-m3`** |

**استراتژی هوشمند یکسان‌سازی امبدینگ پس از همگام‌سازی:**
به لطف ویژگی MRL مدل `gemini-embedding-2`، یک بردار `1536` یا `3072` روی سرور یا دسکتاپ می‌تواند با **برش پیشوند (Prefix Truncation) و L2-Normalize** بدون فراخوانی دوباره‌ی API به بردار `768` برای موبایل تبدیل شود. برعکس، وقتی یادداشتی با امبدینگ `768` از موبایل به سرور می‌آید، جست‌وجو بلافاصله با پیشوند `768` کار می‌کند و یک Job پس‌زمینه روی سرور آن را به‌صورت ناهمزمان به بُعد کامل (`1536` یا `3072`) ارتقا می‌دهد.

تمام لایه‌های ذخیره‌سازی پشت یک Trait واحد (`KnowledgeStore`) در `crates/sb-core` قرار می‌گیرند تا هسته‌ی RAG و رابط کاربری نیازی به دانستن جزئیات SQLite یا PostgreSQL نداشته باشند.

---

## معماری سرور اختصاصی (`apps/server`)

### چرا Rust + `axum` بهترین انتخاب است؟

۱. **یکپارچگی کامل کد (Monorepo Workspace):** همان مدل‌های داده (`CanonicalEntry`)، نرمال‌ساز فارسی، منطق ادغام `Loro CRDT`، چانکینگ زمینه‌محور و طبقه‌بند هوشمند که روی دسکتاپ اجرا می‌شوند، عیناً روی سرور هم استفاده می‌شوند و هیچ منطق تکراری یا ناهماهنگی (Drift) ایجاد نمی‌شود.
۲. **کارایی و هزینه‌ی پایین میزبانی:** یک فایل باینری کوچک در Docker، مصرف بسیار ناچیز RAM و پشتیبانی بومی از هزاران اتصال WebSocket هم‌زمان برای سینک زنده.
۳. **آمادگی برای موبایل:** با افزونه‌ی `utoipa`، مستندات **OpenAPI / Swagger** به‌صورت خودکار از روی Structهای Rust تولید می‌شود تا ساخت کلاینت موبایل (Swift/Kotlin یا Tauri Mobile) بسیار ساده باشد.

**اجزای اصلی سرور:**
- **احراز هویت (Auth):**
  - ثبت‌نام/ورود ایمیل و رمز عبور (`Argon2id`)، **Access Token کوتاه‌عمر (JWT)**، **Refresh Token چرخان** (ذخیره‌شده به‌صورت Hash در Postgres)، ثبت دستگاه (`device_id` و نوع دستگاه: `desktop` / `mobile`) و پشتیبانی از **Logout/Revoke هر دستگاه**. توکن‌ها روی کلاینت در مخزن امن سیستم‌عامل (**`keyring`**) ذخیره می‌شوند.
  - **ورود با گوگل / جیمیل (Google OAuth 2.0 / OpenID Connect با PKCE):**
    - استفاده از مرورگر سیستم‌عامل (هرگز WebView داخلی؛ چون گوگل آن را مسدود می‌کند) همراه با **`state` + `PKCE` + `nonce`** از طریق `openidconnect` در سرور `axum`.
    - بازگشت امن روی دسکتاپ با **Loopback (`http://127.0.0.1:<port>/callback`)** یا **Deep Link (`secondbrain://auth/callback`)** از طریق `tauri-plugin-deep-link` (و آماده‌ی App Links / Universal Links برای موبایل آینده).
    - اتصال خودکار حساب (Account Linking) بر اساس `email_verified = true` در جدول `auth_identities` تا در صورت ثبت‌نام قبلی با ایمیل/رمز، اکانت تکراری ساخته نشود.
- **موتور همگام‌سازی لحظه‌ای:** WebSocket (`/ws/sync`) برای ارسال و دریافت فوری تغییرات بین دستگاه‌ها + Endpointهای REST (`/api/v1/sync/push`, `/api/v1/sync/pull`, `/api/v1/sync/snapshot`) برای همگام‌سازی پس‌زمینه و بازیابی پس از قطعی اینترنت.
- **ذخیره‌سازی فایل‌ها و پیوست‌ها با `MinIO`:** استفاده از **`MinIO`** به‌عنوان Object Store استاندارد سرور (از طریق کلاینت S3 در Rust مثل `aws-sdk-s3` یا `object_store`) با **Presigned PUT/GET URL** تا آپلود/دانلود فایل‌های صوتی (`Opus`)، تصاویر، PDFها و باینری‌های آپدیت بدون عبور از حافظه‌ی سرور `axum` انجام شود.
  - Bucketهای جداگانه: `sb-attachments` (خصوصی، دسترسی با Presigned URL) و `sb-releases` (نگهداری فایل‌های نصبی و امضاشده‌ی آپدیت دسکتاپ و موبایل).
- **سرویس Check for Updates:** ارائه و مدیریت نسخه‌های جدید برای هر دو پلتفرم دسکتاپ و موبایل با ارجاع مستقیم به باینری‌های ذخیره‌شده در `MinIO`.

</div>

```mermaid
flowchart TB
    subgraph Clients["کلاینت‌ها"]
        D["Desktop App (Tauri v2: Linux/macOS/Windows)\nSQLite + sqlite-vec (1536d) + FTS5 + petgraph\nCodeMirror 6 + tinyasr (en-fa)"]
        M["Mobile App (آینده)\nSQLite + FTS5 + 768d compact\nSync Client"]
    end

    subgraph Server["Sync & Update Server (Rust / Axum)"]
        AUTH["Auth & Device Registry\n(Argon2id + Google OAuth2/PKCE\n+ JWT + Rotating Refresh)"]
        SYNC["Sync & Merge Engine\n(WebSocket + Loro CRDT + 3-Way Merge)"]
        UPD["Update Service\n(Tauri v2 JSON + Ed25519 .sig\n+ Mobile version API)"]
        RAG_S["Server RAG & Embedding Worker\n(gemini-embedding-2 1536/3072d)"]
        PG[("PostgreSQL 17/18\npgvector (HNSW) + pg_search (BM25)\n+ Graph Edges + auth_identities")]
        OBJ[("MinIO (S3-Compatible)\nsb-attachments & sb-releases\n(Presigned URLs)")]
    end

    D <-->|"HTTPS / WSS"| AUTH
    D <-->|"CRDT Deltas (Live)"| SYNC
    D -->|"Check Updates"| UPD
    M <-->|"HTTPS / WSS"| AUTH
    M <-->|"CRDT Deltas (Live)"| SYNC
    M -->|"Check Updates"| UPD
    SYNC --> PG
    SYNC --> OBJ
    RAG_S --> PG
    AUTH --> PG
    UPD --> OBJ
```

<div dir="rtl">

---

## فلوی شروع کار (Onboarding)، Auth و مهاجرت/ادغام هوشمند بین دستگاه‌ها

در اولین اجرای برنامه، یک ویزارد کوتاه از کاربر می‌پرسد:
۱. **حالت کاملاً محلی (Local-Only):** تمام داده‌ها فقط روی دستگاه می‌مانند و بدون نیاز به حساب کاربری یا اینترنت کار می‌کنند. (در هر زمان از تنظیمات قابل تغییر است.)
۲. **حالت همگام‌سازی روی سرور (Server Sync):** کاربر می‌تواند آدرس سرور پیش‌فرض یا سرور خودمیزبان (Self-hosted) را وارد کند، فلوی **ثبت‌نام / ورود (Auth)** را تکمیل کرده و دستگاه فعلی را ثبت کند.

### مدیریت تمام سناریوهای مهاجرت و ادغام (Initial Sync & Union Merge)

برای اینکه هیچ داده‌ای در هنگام پیوستن دستگاه‌ها به هم از دست نرود یا تکراری نشود، هر سه سناریوی ممکن از روز اول پشتیبانی می‌شوند:

| سناریو | اتفاقی که می‌افتد | رفتار موتور ادغام (`sb-sync`) |
| :--- | :--- | :--- |
| **دسکتاپ لوکال بوده ← حالا سینک روشن می‌شود ← بعد موبایل متصل می‌شود** | سرور خالی است؛ دسکتاپ داده‌های موجود را دارد | آپلود دسته‌ای (Batch) فایل‌ها، گراف، وضعیت FSRS و Snapshot اولیه‌ی CRDT به سرور؛ موبایل در اولین ورود همه‌چیز را دریافت می‌کند |
| **موبایل لوکال بوده ← حالا دسکتاپ نصب و سینک می‌شود** | سرور فقط داده‌های موبایل را دارد | دسکتاپ یک Snapshot کامل از سرور می‌کشد و ایندکس محلی `SQLite`/`sqlite-vec`/`petgraph` را در پس‌زمینه می‌سازد |
| **هر دو دستگاه مدتی لوکال بوده‌اند ← هر دو به یک اکانت وصل می‌شوند** | دو مجموعه داده‌ی مستقل روی دسکتاپ و موبایل وجود دارد | **الگوریتم ادغام اتحادی (Union Merge):** ۱) تطبیق بر اساس `UUIDv7` ← ادغام خودکار با `Loro CRDT`؛ ۲) تطبیق بر اساس `content_hash` (محتوای دقیقاً یکسان با ID متفاوت) ← حذف تکرار خودکار؛ ۳) مسیر فایل یکسان ولی محتوا و ID متفاوت ← حفظ هر دو با نام‌گذاری ایمن (مثلاً `note (desktop).md` و `note (mobile).md`) + نمایش **گزارش ادغام** برای بررسی کاربر |
| **بازگشت از سرور به حالت محلی** | کاربر می‌خواهد از سرور جدا شود | گرفتن Snapshot کامل روی دستگاه و قطع اتصال Auth بدون حذف هیچ فایل محلی |

در هنگام ادغام اولیه، **پیش از هر تغییری** یک نسخه‌ی پشتیبان فشرده (Local Backup Snapshot) از Vault محلی در پوشه‌ی `.secondbrain/backups/` ذخیره می‌شود تا فرآیند کاملاً برگشت‌پذیر باشد.

---

## مکانیزم Check for Updates روی سرور

سرور `axum` یک ماژول اختصاصی آپدیت ارائه می‌دهد که هم با افزونه‌ی رسمی **`tauri-plugin-updater`** روی دسکتاپ سازگار است و هم ساختار لازم برای آپدیت اپلیکیشن موبایل آینده را دارد:

- **دسکتاپ (`GET /api/v1/updates/desktop/{target}/{arch}/{current_version}`):**
  - پشتیبانی از تمام targetها: `linux-x86_64`, `darwin-aarch64`, `darwin-x86_64`, `windows-x86_64`
  - اگر نسخه‌ی جدیدتر وجود نداشته باشد: پاسخ `204 No Content`
  - اگر نسخه‌ی جدیدتر موجود باشد: بازگرداندن JSON استاندارد Tauri شامل `version`, `notes`, `pub_date` و آبجکت `platforms` همراه با لینک دانلود مستقیم و **متن خام امضای دیجیتال `.sig` (Ed25519 minisign)** که در CI/CD (GitHub Actions) هنگام Build تولید شده است.
- **موبایل آینده (`GET /api/v1/updates/mobile/{platform}/{current_version}`):**
  - بازگرداندن `latest_version`, `min_supported_version`, `force_update`, `changelog`, `store_url` و `direct_url` (برای APK).

---

## خلاصه‌ی سایر بخش‌های کلیدی

### رابط صوتی و `tinyasr`

- الگوی **آداپتور** برای `SttStreamingProvider` و `TtsProvider`:
  - **`tinyasr` (محلی، پیش‌فرض):** بسته‌ی دوزبانه‌ی **`en-fa`** (`~30-38 MiB`، معماری INT4 Zipformer2 Transducer)، استریم دوگذره زنده، تشخیص فعالیت صوتی (`Silero VAD`)، پاراگراف‌بندی خودکار (`tinypar`) و تشخیص زبان اختیاری (`tinylid`). دریافت صدا با `cpal` + `ringbuf` + `rubato` (۱۶ کیلوهرتز مونو `f32`).
  - **OpenAI-compatible API:** پشتیبانی از `/v1/audio/transcriptions` و `/v1/audio/speech` (قابل اتصال به OpenAI، Groq، سرور Whisper محلی و غیره).
- **ابزارهای نوشتن و خواندن:** درج متن موقت (Interim) حین صحبت، نهایی‌سازی با `Event::Commit(words)` همراه با برچسب زمانی کلمات، پخش‌کننده‌ی هماهنگ با متن (`Opus`)، خواندن متن انتخاب‌شده یا یادداشت با TTS (`Piper`/`Kokoro` یا API) از طریق `rodio`، میانبر سراسری (Hotkey) و نرمال‌سازی فارسی.

### سیستم RAG (Agentic Hybrid GraphRAG)

- **ایندکس:** نرمال‌سازی فارسی (در ستون ایندکس)، چانکینگ سلسله‌مراتبی و نوع‌محور، **Contextual Retrieval** (افزودن عنوان/سرفصل/خلاصه‌ی کوتاه به چانک قبل از امبدینگ) و استخراج دوگانه‌ی گراف (یال‌های قطعی `[[wikilink]]`/`#tag` + یال‌های معنایی پس‌زمینه).
- **بازیابی:** ادغام سه‌مسیره‌ی **BM25 (`FTS5` / `pg_search`) + Vector (`sqlite-vec` / `pgvector`) + Graph PPR (`petgraph`)** با **RRF** و **Reranker (`BAAI/bge-reranker-v2-m3`)**.
- **دو حالت:** چت متنی عامل‌محور (Router + ابزارهای خواندن داخلی + پاسخ مستند با `[[لینک]]`) و **مکالمه‌ی صوتی زنده** با **Gemini Live API (WebSocket)** یا **OpenAI Realtime API (WebRTC/WS)** با Fast-Path Retrieval (<400ms) و جایگزین محلی (`tinyasr` + LLM محلی + TTS محلی).

### مدیریت مدل‌ها و نشانگر وضعیت دسترسی

- تنظیمات ظاهری (تم، فونت `Vazirmatn` و فونت کد، اندازه، RTL) + انتخاب مدل مجزا برای هر بخش (چت، طبقه‌بند، امبدینگ، Reranker، STT، TTS، صوتی زنده).
- دانلود یک‌کلیکی مدل‌های محلی از Hugging Face (`hf-hub`) همراه با نوار پیشرفت و پیشنهاد هوشمند بر اساس سخت‌افزار (مثل `Qwen3.5-2B/9B`، `Gemma 3/4`، `BAAI/bge-m3`، `EmbeddingGemma 2`، `tinyasr en-fa`، `bge-reranker-v2-m3`).
- نشانگر وضعیت کنار هر مدل: `available`، `downloadable`، `downloading`، `missing_key`، `unreachable`، `hardware_warning`.

### ساختار یکپارچه، دوزبانه‌سازی و طبقه‌بند هوشمند

- **پشتیبانی کامل دوزبانه (`fa` / `en`):** کل رابط کاربری (`react-i18next`)، منوها، ویزارد Onboarding، پیام‌های سرور/خطا، جهت چیدمان (`rtl` برای فارسی، `ltr` برای انگلیسی) و پرامپت‌های سیستم به‌صورت کامل دوزبانه طراحی می‌شوند. درون یادداشت‌ها نیز تشخیص جهت به‌صورت هوشمند برای هر پاراگراف/بلوک انجام می‌شود تا ترکیب فارسی و انگلیسی همیشه خوانا بماند.
- همه‌ی ورودی‌ها (تایپ مستقیم، دیکته‌ی صوتی، چت) به یک ساختار واحد `.md` + YAML Frontmatter با شناسه‌ی `UUIDv7` تبدیل می‌شوند و بر اساس `type` (`note`, `flashcard` با FSRS، `task`, `journal`, `voice_memo`, `meeting`, `snippet`, `bookmark`) رندر می‌شوند.
- طبقه‌بند هوشمند در پس‌زمینه نوع داده، عنوان، برچسب‌ها و روابط را با امتیاز اطمینان تشخیص می‌دهد و در صورت اطمینان پایین با یک کلیک تأیید/تغییر کاربر را می‌گیرد.

### ورک‌فلوی هوشمند ساخت و نمایش فلش‌کارت (`FlashcardWorkflow`)

هرگاه کاربر درخواست ساخت فلش‌کارت برای یک موضوع مشخص (مثلاً «برای موضوع X فلش‌کارت درست کن») را در چت، صوت زنده یا دکمه‌ی اختصاصی ثبت کند، یک ورک‌فلوی چندمرحله‌ای در `sb-rag` و `sb-classifier` اجرا می‌شود:

۱. **بازیابی دانش موجود و تشخیص کمبود:** با جست‌وجوی Hybrid GraphRAG، تمام یادداشت‌ها و بخش‌های مرتبط با موضوع `X` از Vault گردآوری می‌شوند. اگر در Vault اطلاعات کافی نباشد، به کاربر اطلاع داده می‌شود که با تأیید او از دانش عمومی مدل هم کمک گرفته شود یا فقط از یادداشت‌های مشخص استفاده گردد.
۲. **تجزیه‌ی اتمی مفاهیم (Atomic Decomposition):** موضوع به کوچک‌ترین مفاهیم مستقل و قابل‌سنجش شکسته می‌شود (اصل **Minimum Information**: در هر کارت دقیقاً یک مفهوم یا سؤال).
۳. **تولید با پرامپت تخصصی و اصول علمی فلش‌کارت (SM-2 / FSRS / Evergreen):**
   - **کوتاه و دقیق:** متن روی کارت و پشت کارت فشرده می‌ماند (بدون پاراگراف‌های طولانی؛ پاسخ ترجیحاً ۱ تا ۲ جمله‌ی شفاف).
   - **یادآوری فعال و بدون ابهام:** سؤال دقیق و مشخص (پرهیز از سؤال‌های مبهم مثل «X را توضیح بده»؛ به‌جای آن سؤال هدفمند درباره‌ی تفاوت، دلیل یا کاربرد).
   - **مثال کوتاه (فقط در صورت نیاز):** اگر برای درک بهتر مفهوم لازم باشد، یک فیلد جداگانه‌ی `example` شامل یک مثال یک‌خطی یا تکه‌کد کوتاه اضافه می‌شود.
   - **پشتیبانی دوزبانه:** حفظ اصطلاحات فنی انگلیسی در داخل کارت فارسی (با جهت‌دهی درست) و تبعیت از زبان مورد نظر کاربر.
   - **تنوع سبک کارت:** انتخاب هوشمند بین `qa` (سؤال/پاسخ)، `cloze` (جای‌خالی `{{c1::...}}`) و `compare` (مقایسه‌ی دو مفهوم).
۴. **ضدتکرار و پالایش کیفی:** مقایسه‌ی برداری با فلش‌کارت‌های موجود در دیتابیس برای جلوگیری از ساخت کارت تکراری، به همراه یک گام بررسی طول و کیفیت (ترمیم کارت‌های بیش‌ازحد طولانی یا شکافتن کارت‌های چندمفهومی) و ثبت ارجاع به `[[یادداشت منبع]]`.
۵. **پیش‌نمایش و تأیید کاربر:** کارت‌های تولیدشده قبل از ذخیره در یک **Deck پیش‌نمایش** نمایش داده می‌شوند تا کاربر بتواند هر کارت را ویرایش، حذف، بازتولید یا یک‌جا ذخیره کند.

**فرمت نمایش اختصاصی فلش‌کارت (در ویرایشگر و حالت مرور):**
- **روی کارت (Front):** برچسب موضوع و نوع کارت (`QA` / `Cloze`) + سؤال یا متن جای‌خالی کوتاه
- **پشت کارت (Back):** پاسخ کوتاه و شفاف (با انیمیشن/دکمه‌ی چرخش کارت)
- **بخش مثال کوتاه (`Example`):** به‌صورت متمایز و جمع‌وجور (فقط وقتی مثال ثبت شده باشد)
- **راهنما (`Hint`، اختیاری)** و **لینک قابل کلیک به منبع (`[[یادداشت اصلی]]`)**
- **نوار مرور FSRS:** چهار دکمه‌ی `دوباره / Again`، `سخت / Hard`، `خوب / Good` و `آسان / Easy` همراه با نمایش فاصله‌ی زمانی مرور بعدی

</div>

```yaml
# نمونه‌ی ساختار یک فلش‌کارت ذخیره‌شده به‌صورت فایل .md یکپارچه
id: 01945f2a-7b3c-7d10-8a1e-4b2c1d9e0f12
type: flashcard
title: تفاوت Ownership و Borrowing در Rust
language: fa
tags: [rust, memory-safety]
links: ["[[مبانی مدیریت حافظه در Rust]]"]
type_data:
  card_style: qa # qa | cloze | compare
  front: "چه زمانی در Rust به‌جای انتقال مالکیت (Move) از Borrowing (`&T`) استفاده می‌کنیم؟"
  back: "وقتی فقط نیاز به خواندن مقدار داریم و می‌خواهیم مالک اصلی همچنان بتواند از آن استفاده کند."
  example: "fn print_len(s: &String) { println!(\"{}\", s.len()); }"
  hint: "مربوط به جلوگیری از آزادشدن زودهنگام یا مصرف شدن متغیر"
  source_note_ids: ["01945f10-1a2b-7c3d-8e9f-001122334455"]
  fsrs:
    stability: 0.0
    difficulty: 0.0
    due: 2026-12-29T12:00:00+03:30
```

<div dir="rtl">

---

## مستندات و الزامات متن‌بازسازی (Open-Source Readiness)

برای انتشار حرفه‌ای، امن و قابل‌مشارکت روی GitHub تحت مجوز **`GPL-3.0-or-later`**، تمام اسناد، قالب‌ها و ابزارهای پایش مجوز از ابتدا در مخزن قرار می‌گیرند:

### ۱. مجوزها و شفافیت حقوقی

- **فایل `LICENSE`:** متن کامل **`GPL-3.0-or-later`** همراه با استثنای صریح برای انتشار در فروشگاه‌های اپلیکیشن موبایل (هم‌راستا با `dkaraush/tinyasr`).
- **فایل `THIRD_PARTY_NOTICES.md`:** فهرست مجوز و ارجاع کتابخانه‌ها و دارایی‌های کلیدی (از جمله `tinyasr`، `Silero VAD`، فونت `Vazirmatn` با مجوز SIL OFL، `CodeMirror 6`، `Loro` و `ParadeDB pg_search`).
- **بررسی خودکار مجوز در CI (`deny.toml`):** استفاده از `cargo-deny` در GitHub Actions برای جلوگیری از اضافه‌شدن اتفاقی کتابخانه‌های ناسازگار با `GPL-3.0-or-later` یا دارای آسیب‌پذیری امنیتی شناخته‌شده.
- **سرصفحه‌ی SPDX:** درج شناسه‌ی `// SPDX-License-Identifier: GPL-3.0-or-later` روی فایل‌های اصلی کد.
- **تفکیک مجوز کد از مجوز وزن مدل‌ها:** مجوز هر مدل محلی دانلودشدنی (مثل `Qwen`، `Gemma`، `bge-m3`، `tinyasr`) مستقیماً در UI بخش مدیریت مدل‌ها نمایش داده می‌شود.

### ۲. مستندات اصلی مخزن (دوزبانه: انگلیسی برای جامعه‌ی جهانی + فارسی)

- **`README.md` و `README.fa.md`:** معرفی کوتاه، اسکرین‌شات/گیف، قابلیت‌های کلیدی، راهنمای اجرای سریع دسکتاپ، راه‌اندازی خودمیزبان سرور با Docker Compose و نقشه‌ی راه.
- **`CONTRIBUTING.md` و `CONTRIBUTING.fa.md`:** راهنمای راه‌اندازی محیط توسعه روی Linux، macOS و Windows، توضیح ساختار Cargo Workspace، نحوه‌ی اجرای تست‌ها، استاندارد Commitها (Conventional Commits) و راهنمای افزودن آداپتور جدید صوت/مدل/دیتابیس.
- **`CODE_OF_CONDUCT.md`:** منشور رفتاری مشارکت‌کنندگان (Contributor Covenant v2.1).
- **`SECURITY.md`:** روش گزارش خصوصی آسیب‌پذیری‌ها (GitHub Security Advisories)، محدوده‌ی تهدیدها (Auth / OAuth / `keyring` / E2EE) و نسخه‌های تحت پشتیبانی.
- **`CHANGELOG.md`:** تاریخچه‌ی تغییرات مطابق استاندارد Keep a Changelog (هم‌گام با یادداشت‌های Release و سرور آپدیت).
- **`.env.example`:** الگوی متغیرهای محیطی سرور (PostgreSQL، MinIO، کلیدهای Google OAuth، کلید JWT و کلید امضای آپدیت) بدون هیچ راز واقعی در مخزن.

### ۳. مستندات فنی (`docs/`)

- **`docs/architecture.md` و پوشه‌ی `docs/adr/`:** شرح معماری کلان و ثبت تصمیم‌های فنی (ADRها: انتخاب `CodeMirror 6`، ذخیره‌سازی تطبیقی SQLite/Postgres، `Agentic Hybrid GraphRAG`، `Loro CRDT` و `MinIO`).
- **`docs/self-hosting.md`:** راهنمای گام‌به‌گام استقرار سرور با `docker-compose.yml`، پیکربندی Reverse Proxy و TLS، ساخت bucketهای `MinIO`، گرفتن کلیدهای **Google OAuth** و تولید کلید امضای Ed25519 برای `tauri-plugin-updater`.
- **`docs/api-and-mobile-contract.md`:** قرارداد اتصال کلاینت موبایل آینده، مشخصات تولیدشده‌ی OpenAPI (`utoipa`)، پروتکل Sync و الگوریتم ادغام اتحادی سه‌طرفه.
- **`docs/privacy-and-data.md`:** شفاف‌سازی دقیق درباره‌ی اینکه چه داده‌هایی محلی می‌مانند، چه بخش‌هایی با رضایت کاربر به APIهایی مثل `gemini-embedding-2` یا Gemini Live ارسال می‌شوند و تفاوت حالت استاندارد سرور با E2EE اختیاری.
- **`docs/i18n-guide.md`:** راهنمای افزودن زبان‌های جدید فراتر از فارسی (`fa`) و انگلیسی (`en`) توسط جامعه.
- **`docs/model-registry-guide.md`:** راهنمای پیشنهاد و افزودن مدل‌های محلی جدید به فهرست تنظیمات.

### ۴. فایل‌های مدیریت و اتوماسیون GitHub (`.github/`)

- **قالب‌های Issue و PR:** `.github/ISSUE_TEMPLATE/` (گزارش باگ، درخواست قابلیت، پیشنهاد مدل جدید و `config.yml`) و `.github/PULL_REQUEST_TEMPLATE.md` (چک‌لیست تست، سازگاری RTL/LTR و دوزبانه‌سازی).
- **به‌روزرسانی و امنیت خودکار:** `.github/dependabot.yml` برای Cargo، npm و GitHub Actions، به همراه `CODEOWNERS` و امکان فعال‌سازی `FUNDING.yml` در صورت نیاز.
- **مستندسازی شفاف CI/CD و Reproducible Releases:** تولید Buildهای امضاشده در `release.yml` با چک‌سام SHA-256 تا کاربران متن‌باز بتوانند اصالت فایل‌های نصبی را بررسی کنند.

---

## تغییرات پیشنهادی و ساختار مخزن (Proposed Changes)

</div>

```text
secondBrain/
├── Cargo.toml                  # Cargo Workspace (license = "GPL-3.0-or-later")
├── LICENSE                     # GPL-3.0-or-later + app-store exception note
├── THIRD_PARTY_NOTICES.md      # Attribution & licenses for crates, fonts, and models
├── README.md / README.fa.md    # Bilingual overview & quick start
├── CONTRIBUTING.md / .fa.md    # Dev setup, workspace guide & PR standards
├── CODE_OF_CONDUCT.md          # Contributor Covenant v2.1
├── SECURITY.md                 # Private vulnerability disclosure policy
├── CHANGELOG.md                # Release history (Keep a Changelog)
├── deny.toml                   # cargo-deny license & security audit config
├── .env.example                # Documented env vars (never real secrets)
├── crates/
│   ├── sb-core/                # CanonicalEntry, UUIDv7, KnowledgeStore trait, Persian normalizer, DeviceProfile
│   ├── sb-vault/               # .md + YAML Frontmatter, Atomic Write, notify watcher, backup snapshots
│   ├── sb-storage-sqlite/      # SQLite + sqlite-vec + FTS5 + petgraph cache + sync_ops (Desktop & future Mobile)
│   ├── sb-storage-pg/          # PostgreSQL + pgvector + ParadeDB pg_search + Graph queries (Server)
│   ├── sb-models/              # Model registry, hardware detection, hf-hub downloader, status probes, keyring
│   ├── sb-classifier/          # Intent & entry_type classifier + structured JSON extraction
│   ├── sb-rag/                 # Contextual chunker, gemini-embedding-2 (MRL), Hybrid+Graph RRF, Agentic tools
│   ├── sb-voice/               # tinyasr (en-fa) streaming, OpenAI-compatible STT/TTS, Gemini Live / Realtime
│   └── sb-sync/                # Loro CRDT, 3-way Initial Union Merge, optional E2EE, SyncTransport traits
├── apps/
│   ├── desktop/                # Tauri v2 (Linux/macOS/Windows) + React/TS + CodeMirror 6 + Updater + Auth/Onboarding
│   └── server/                 # Axum 0.8 + Tokio + SQLx + Auth + WS Sync + Updates Endpoint + OpenAPI (utoipa)
├── .github/
│   ├── ISSUE_TEMPLATE/         # bug_report.yml, feature_request.yml, model_suggestion.yml
│   ├── PULL_REQUEST_TEMPLATE.md
│   ├── dependabot.yml
│   ├── CODEOWNERS
│   └── workflows/
│       ├── ci.yml              # cargo test, cargo-deny & typecheck across Linux / macOS / Windows
│       └── release.yml         # Signed Tauri v2 builds + .sig + SHA-256 + publish to MinIO & Update Server
├── docker-compose.yml          # Self-hosted server + PostgreSQL (pgvector + pg_search) + MinIO (sb-attachments / sb-releases)
└── docs/
    ├── architecture.md         # High-level architecture overview
    ├── adr/                    # Architecture Decision Records
    ├── self-hosting.md         # Docker, TLS, MinIO, Google OAuth & updater signing setup
    ├── api-and-mobile-contract.md # OpenAPI (utoipa), sync & 3-way merge contract
    ├── privacy-and-data.md     # Local vs cloud API vs optional E2EE transparency
    ├── i18n-guide.md           # Adding new UI languages beyond fa / en
    └── model-registry-guide.md # Curating new local models in settings
```

---

<div dir="rtl">

### [NEW] طرح API سرور (`apps/server`)

</div>

```text
# Auth & Devices (Email/Password + Google OAuth2/OIDC + PKCE)
POST   /api/v1/auth/register
POST   /api/v1/auth/login
GET    /api/v1/auth/oauth/google/start     # returns Google consent URL (state + PKCE + nonce)
GET    /api/v1/auth/oauth/google/callback  # validates callback & redirects to loopback/deep-link with one-time code
POST   /api/v1/auth/oauth/google/exchange  # exchanges one-time code + PKCE verifier -> JWT + Refresh Token + device_id
POST   /api/v1/auth/refresh
POST   /api/v1/auth/logout
GET    /api/v1/devices
DELETE /api/v1/devices/{device_id}

# Migration, Union Merge & Sync
POST   /api/v1/sync/handshake          # compares local summary (UUIDv7 + content_hash) vs server state
POST   /api/v1/sync/initial-merge      # executes 3-way union merge & returns merge report
POST   /api/v1/sync/push               # uploads Loro CRDT deltas
GET    /api/v1/sync/pull?since={seq}   # fetches missing deltas since cursor
GET    /api/v1/sync/snapshot           # downloads compacted snapshot for new devices
GET    /ws/sync                        # WebSocket for real-time bidirectional updates

# Attachments (MinIO Presigned URLs) & Server RAG
POST   /api/v1/attachments/presign-upload   # registers metadata & returns MinIO presigned PUT URL
GET    /api/v1/attachments/{id}/presign-get # verifies ownership & returns MinIO presigned GET URL
DELETE /api/v1/attachments/{id}
POST   /api/v1/rag/search                   # hybrid server-side search (non-E2EE mode)

# Check for Updates (Desktop Tauri v2 + future Mobile)
GET    /api/v1/updates/desktop/{target}/{arch}/{current_version}
GET    /api/v1/updates/mobile/{platform}/{current_version}
POST   /api/v1/admin/releases          # CI/CD publish signed release metadata (protected token)
```

---

<div dir="rtl">

### [NEW] تنظیمات `gemini-embedding-2` بر اساس نوع دستگاه (`crates/sb-rag`)

</div>

```rust
#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub enum DeviceProfile {
    Desktop,
    Mobile,
    Server,
}

impl DeviceProfile {
    pub fn default_gemini_embedding_dim(self) -> usize {
        match self {
            DeviceProfile::Mobile => 768,   // compact storage & fast sync
            DeviceProfile::Desktop => 1536, // balanced accuracy & RAM
            DeviceProfile::Server => 1536,  // HNSW-friendly vector(1536); optional 3072 halfvec
        }
    }
}

/// Truncates a normalized MRL embedding (e.g., 1536 -> 768) and renormalizes to unit L2 length.
pub fn truncate_and_normalize_mrl(vec: &[f32], target_dim: usize) -> Vec<f32> {
    let slice = &vec[..vec.len().min(target_dim)];
    let norm = slice.iter().map(|x| x * x).sum::<f32>().sqrt();
    if norm == 0.0 {
        return slice.to_vec();
    }
    slice.iter().map(|x| x / norm).collect()
}
```

---

<div dir="rtl">

### [NEW] پاسخ Endpoint آپدیت دسکتاپ سازگار با `tauri-plugin-updater`

</div>

```json
{
  "version": "0.2.0",
  "notes": "پشتیبانی از استریم زنده‌ی فارسی و بهبود سرعت جست‌وجوی ترکیبی",
  "pub_date": "2026-12-29T12:00:00Z",
  "platforms": {
    "linux-x86_64": {
      "url": "https://updates.example.com/releases/0.2.0/secondbrain_0.2.0_amd64.AppImage",
      "signature": "<raw contents of .AppImage.sig file>"
    },
    "darwin-aarch64": {
      "url": "https://updates.example.com/releases/0.2.0/secondbrain_0.2.0_aarch64.app.tar.gz",
      "signature": "<raw contents of .app.tar.gz.sig file>"
    },
    "darwin-x86_64": {
      "url": "https://updates.example.com/releases/0.2.0/secondbrain_0.2.0_x64.app.tar.gz",
      "signature": "<raw contents of .app.tar.gz.sig file>"
    },
    "windows-x86_64": {
      "url": "https://updates.example.com/releases/0.2.0/secondbrain_0.2.0_x64-setup.exe",
      "signature": "<raw contents of setup.exe.sig file>"
    }
  }
}
```

---

<div dir="rtl">

### فازبندی اجرایی

| فاز | محدوده | خروجی قابل تحویل |
| :--- | :--- | :--- |
| **فاز ۰: زیرساخت چندپلتفرمی** | Cargo Workspace (`GPL-3.0-or-later`)، `sb-core`، Tauri v2 (Linux/macOS/Windows)، **دوزبانه‌سازی (`fa`/`en` + تغییر پویای RTL/LTR)**، فونت `Vazirmatn`، **اسناد پایه‌ی متن‌باز (`LICENSE`, `README`, `CONTRIBUTING`, `SECURITY`, `CODE_OF_CONDUCT`, `deny.toml`, `.github/` templates)** و CI اولیه | اسکلت دوزبانه، آماده‌ی مشارکت متن‌باز و قابل اجرا روی هر سه سیستم‌عامل |
| **فاز ۱: ویرایشگر و Vault** | `sb-vault`، `CodeMirror 6` با Live Preview، RTL/LTR خودکار، `[[wikilinks]]`، Backlinks، Outline و Graph View | ویرایشگر کامل شبیه Obsidian |
| **فاز ۲: ذخیره‌سازی تطبیقی و جست‌وجوی ترکیبی** | `sb-storage-sqlite` (`sqlite-vec` + `FTS5` + `petgraph`)، امبدینگ `gemini-embedding-2` (با MRL خودکار)، ساختار یکپارچه `.md` | جست‌وجوی معنایی و کلیدواژه‌ای سریع روی Vault محلی |
| **فاز ۳: طبقه‌بند هوشمند، RAG و ورک‌فلوی فلش‌کارت** | `sb-classifier`، استخراج گراف معنایی، Agentic Router، Reranker، **`FlashcardWorkflow`** (تجزیه‌ی اتمی، ضدتکرار، پیش‌نمایش و فرمت نمایش اختصاصی با FSRS و مثال کوتاه) | چت‌بات متصل به Second Brain و ساخت/مرور اصولی فلش‌کارت |
| **فاز ۴: صوتی و مکالمه‌ی زنده** | آداپتور `tinyasr` (`en-fa`) با استریم زنده و `tinypar`، آداپتور OpenAI-compatible STT/TTS، مکالمه زنده با Gemini Live / OpenAI Realtime | دیکته‌ی زنده داخل ویرایشگر، خواندن متن و مکالمه‌ی صوتی زنده |
| **فاز ۵: تنظیمات و مدیریت مدل‌ها** | `sb-models`، تشخیص سخت‌افزار، دانلود از `hf-hub`، ذخیره‌ی امن کلیدها با `keyring` و تگ وضعیت دسترسی کنار هر مدل | کنترل کامل مدل‌های محلی و ابری |
| **فاز ۶: سرور سینک، Onboarding/Auth، ادغام اولیه و آپدیت** | `apps/server` (`axum` + `sqlx` + `PostgreSQL` + `pgvector` + `pg_search` + **`MinIO`**)، **Google OAuth 2.0 (PKCE)** در کنار ایمیل/رمز، `sb-storage-pg`، `sb-sync` (`Loro` + 3-Way Union Merge + E2EE اختیاری)، ویزارد انتخاب Local/Sync + Auth، ادغام دستگاه‌های مستقل و `tauri-plugin-updater` | سیستم کامل سینک، Auth دوگانه، ذخیره‌سازی پیوست روی MinIO و آپدیت خودکار |

---

## برنامه‌ی راستی‌آزمایی (Verification Plan)

### تست‌های خودکار (Automated Tests)

</div>

```bash
# تست کامل تمام Crateها (هسته، Vault، SQLite، RAG، Sync، Classifier، Voice)
cargo test --workspace --exclude sb-storage-pg

# تست یکپارچگی PostgreSQL + pgvector + pg_search و سرور Axum (با Testcontainers / Docker)
cargo test -p sb-storage-pg -p server

# تست نرمال‌ساز فارسی و MRL truncation
cargo test -p sb-core persian_normalization
cargo test -p sb-rag mrl_truncation_preserves_unit_norm

# تست تمام سناریوهای ادغام اولیه (دسکتاپ→سرور، موبایل→سرور، ادغام دو دستگاه مستقل + حذف تکرار + تغییر نام مسیر متعارض)
cargo test -p sb-sync initial_union_merge_scenarios

# تست Endpoint آپدیت Tauri v2 و موبایل و فلوی Auth/OAuth/MinIO
cargo test -p server update_manifest_schema_and_204
cargo test -p server auth_oauth_pkce_and_account_linking
cargo test -p server minio_presigned_upload_and_download

# تست ورک‌فلوی ساخت فلش‌کارت (اتمی بودن، سقف طول، ضدتکرار و فرمت JSON/Frontmatter)
cargo test -p sb-rag flashcard_workflow_validation_and_dedup

# بررسی مجوزها و آسیب‌پذیری‌های وابستگی‌های Rust برای انطباق با GPL-3.0-or-later
cargo deny check licenses advisories

# بررسی و ساخت فرانت‌اند دسکتاپ
cd apps/desktop && npm run typecheck && npm run build
```

<div dir="rtl">

### راستی‌آزمایی دستی (Manual Verification)

۱. **ویزارد شروع کار و Auth:** تست هر دو مسیر «محلی بماند» و «اتصال به سرور» همراه با ثبت‌نام/ورود ایمیل، **ورود با جیمیل (Google OAuth از طریق مرورگر سیستم و بازگشت به اپ)**، ریفریش خودکار توکن، مشاهده و لغو دسترسی (Revoke) دستگاه.
۲. **آپلود و دانلود با MinIO:** ضبط یک یادداشت صوتی و پیوست یک PDF/تصویر، تأیید آپلود مستقیم با Presigned URL به bucket `sb-attachments` و پخش/باز شدن فایل روی دستگاه دوم.
۳. **شبیه‌سازی ادغام دو دستگاه مستقل:** ساخت دو Vault مستقل (به‌نمایندگی از دسکتاپ و موبایل) با یک یادداشت مشترک تکراری، یک یادداشت با مسیر یکسان اما متن متفاوت و چند یادداشت مجزا؛ اتصال هر دو به سرور و تأیید حفظ تمام داده‌ها، حذف تکرار هوشمند و نمایش گزارش ادغام.
۴. **ویرایشگر فارسی/انگلیسی و دیکته‌ی زنده‌ی `tinyasr`:** نوشتن متن ترکیبی RTL/LTR همراه با کد و تست دیکته‌ی زنده فارسی/انگلیسی با پاراگراف‌بندی خودکار.
۵. **جست‌وجوی ترکیبی و مکالمه‌ی زنده:** تست جست‌وجوی دوزبانه (پرسش فارسی روی یادداشت انگلیسی)، چت متنی با ارجاعات قابل کلیک و مکالمه‌ی صوتی زنده با Fast-Path Retrieval.
۶. **Check for Updates:** بالا آوردن نسخه‌ی آزمایشی `0.1.0` و انتشار `0.2.0` امضاشده روی سرور لوکال؛ اطمینان از تشخیص آپدیت و راستی‌آزمایی امضای دیجیتال در کلاینت دسکتاپ.
۷. **دوزبانه‌سازی (`fa`/`en`) و ورک‌فلوی فلش‌کارت:** تغییر زبان رابط کاربری بین فارسی (RTL) و انگلیسی (LTR)؛ سپس درخواست ساخت فلش‌کارت برای یک موضوع مشخص و بررسی اتمی بودن، کوتاه بودن متن کارت‌ها، مثال کوتاه اختیاری، لینک منبع، عدم تکرار و نمایش صحیح کارت‌ها و نوار مرور FSRS.

</div>
