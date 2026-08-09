# PTPT·PARTY

> **Party crowdfunding · Count-based bookings · Split-pay**
>
> Platform web untuk membooking slot di acara party (house party, nightlife event) secara **crowdfunding**. Guest memilih **jumlah peserta**, booking terkunci sesaat (hold), lalu bayar via gateway; e-ticket QR dikirim ke WhatsApp. Menggantikan pencatatan manual lewat daftar WhatsApp — `"gua ikut 5"` — dengan **feed event publik**, **booking count-based**, **checkout gateway pembayaran**, **wallet payout untuk host**, dan **e-ticket**.

![Stack](https://img.shields.io/badge/Next.js%2016-App%20Router-000000) ![Stack](https://img.shields.io/badge/TypeScript-5-3178C6) ![Stack](https://img.shields.io/badge/Prisma%207-PostgreSQL-2D3748) ![Stack](https://img.shields.io/badge/Tailwind%20CSS%204-38BDF8) ![Status](https://img.shields.io/badge/status-in%20development-informational)

---

## Daftar Isi

- [Apa Aplikasi Ini?](#-apa-aplikasi-ini)
- [Fitur](#-fitur)
- [Tech Stack](#-tech-stack)
- [Struktur Proyek](#-struktur-proyek)
- [Memulai (Tutorial Lengkap)](#-memulai-tutorial-lengkap)
- [Perintah Cepat via Makefile](#-perintah-cepat-via-makefile)
- [Sisi Publik](#-sisi-publik)
- [Admin Panel (`/admin`)](#-admin-panel-admin)
- [Admin API (REST)](#-admin-api-rest)
- [Database Schema](#-database-schema)
- [Lifecycle Booking (State Machine)](#-lifecycle-booking-state-machine)
- [Cron / Expiry Worker](#-cron--expiry-worker)
- [npm Scripts](#-npm-scripts)
- [Environment Variables](#-environment-variables)
- [Dokumentasi Teknis](#-dokumentasi-teknis)
- [Mockup UI](#-mockup-ui)
- [Roadmap](#-roadmap)

---

## 📖 Apa Aplikasi Ini?

**PTPT·PARTY** adalah aplikasi untuk **host / organizer party** dan **peserta (guest)** yang mau ikut party bareng.

### Masalah yang dipecahkan

Sekarang booking party biasanya lewat **chat WhatsApp**:

```
"gua ikut 5 dong"
"DP berapa?"
"udah transfer ya, ini buktinya screenshot"
```

Masalahnya: daftar jadi **text list yang panjang**, **siapapun bisa didahului (race condition)**, pembayaran dicek **manual**, dan identitas peserta sering **keburu bocor** ke semua orang di grup.

### Solusinya

PTPT·PARTY menggantinya dengan:

1. **Feed event publik** — guest lihat daftar event yang dipublikasikan host (venue, tanggal, harga/orang, sisa seat), bukan scroll daftar teks.
2. **Booking count-based** — guest pilih **jumlah peserta**; kapasitas event dibatasi jumlah, bukan grid kursi.
3. **Hold sementara** — saat guest pegang booking, slot dikunci sesaat untuk dia; orang lain tidak bisa rebut. Kalau tidak dilanjutkan, otomatis dilepas.
4. **Checkout + pembayaran** — isi nama & no. WhatsApp, bayar via gateway (saat ini simulasi), booking jadi `confirmed`.
5. **E-ticket** — setelah pembayaran dikonfirmasi, tiket QR + kode booking disiapkan (PDF + antrian WhatsApp).

### Alur singkat (dari sisi peserta)

```
Daftar/login → lihat feed event → pilih event → pilih jumlah peserta → checkout (nama + no. WA)
→ booking di-hold → bayar → payment terverifikasi → booking CONFIRMED
→ e-ticket (PDF / antrian WhatsApp) → kapasitas update untuk semua orang
```

### Status proyek saat ini

> **Dalam pengembangan.** Sisi publik (feed event, detail, booking, checkout, e-ticket PDF)
> dan **admin panel** (dashboard, events, bookings, customers, admins, wallet) sudah berjalan.
> Autentikasi untuk guest **dan** admin sudah ada. Belum dibangun: gateway pembayaran nyata
> (saat ini simulasi), pengiriman WhatsApp nyata, dan mode split-pay/DP — lihat [Roadmap](#-roadmap).

---

## ✨ Fitur

### ✅ Sudah dibangun

| Fitur | Lokasi |
|-------|--------|
| **Auth guest** — register / login / logout (password hash), role `guest` | `/register`, `/login`, `/account` |
| **Auth admin** — login superadmin/admin (seed), proteksi seluruh panel | `/admin/login` |
| **Feed event publik** — daftar event `published`/`active` + sisa seat | `/` |
| **Detail event** — kapasitas, occupancy, pemilih jumlah peserta | `/events/[id]` |
| **Booking + hold** — `/api/v1/bookings/hold`, resume, cancel | `api/v1/bookings/*` |
| **Checkout + pembayaran** — form nama/WA, bayar (simulasi), e-ticket PDF | `components/site/checkout-sheet.tsx` |
| **Dashboard host** — KPI terkumpul/pending/booked/holds, occupancy, tabel booking, payout, ekspor CSV | `/admin` |
| **Event builder** — venue, tanggal, harga/orang, kapasitas, inclusions, terms | `/admin/events/new` |
| **Manajemen event** — publish / close / cancel / delete, occupancy & revenue | `/admin/events` |
| **Manajemen booking** — filter status, aksi override: `settle` / `release` / `cancel` / `refund` | `/admin/bookings` |
| **Manajemen customer** — daftar user guest | `/admin/customers` |
| **Manajemen admin** — buat/kelola akun admin (superadmin) | `/admin/admins` |
| **Wallet payout** — penarikan saldo (Σ settled − Σ payout) oleh host | `/admin/wallet` |
| **Admin API (REST)** — dilindungi header `x-admin-key` | `/api/admin/*` |
| **Audit trail** — semua override/transisi status menulis ke tabel `booking_audit` (append-only) | `BookingAudit` |
| **Cron tutup event kedaluwarsa** — event yang lewat `endTime` otomatis `closed` | `/api/cron/close-expired-events` + `scripts/close-expired-cron.ts` |
| **Share card (Open Graph)** — preview `og:image` saat link event dishare (WhatsApp/Telegram) | `opengraph-image.tsx` |
| **Seed demo** — superadmin + admin + event + booking contoh | `npm run db:seed` |

### 🔜 Dirancang (belum dibangun — lihat Roadmap)

| Fitur | Dokumen |
|-------|---------|
| Payment gateway nyata **Midtrans** (primary) / **Xendit** (fallback) — QRIS & Virtual Account | [`docs/05-integrations.md`](docs/05-integrations.md) §E.1 |
| Split-pay / bayar DP sebagian (saat ini full-pay) | Roadmap |
| WhatsApp e-ticket engine nyata (Fonnte / Wablas) + antrian durable `wa_outbox` | [`docs/05-integrations.md`](docs/05-integrations.md) §E.2 |
| Mode Secret (`Secret ✅`) + payload masking | [`docs/01-PRD.md`](docs/01-PRD.md) §A.4 |

> **Catatan model:** sebelumnya aplikasi ini dirancang berbasis **peta sofa / slot kursi**.
> Model tersebut sudah diganti menjadi **count-based** (`Event.capacity` + `Booking.quantity`)
> di migrasi `switch_to_count_only`. Dokumen di `docs/` masih sebagian mendeskripsikan desain
> sofa lama dan dipakai sebagai target desain lanjutan.

---

## 🧱 Tech Stack

| Layer | Teknologi |
|-------|-----------|
| **Frontend & Backend** | [Next.js 16](https://nextjs.org) (App Router, TypeScript, Server Components) |
| **UI** | [React 19](https://react.dev) + [Tailwind CSS v4](https://tailwindcss.com) + `lucide-react` |
| **ORM** | [Prisma 7](https://www.prisma.io) (`@prisma/client` + `@prisma/adapter-pg`) |
| **Database** | PostgreSQL (lokal via Docker `postgres:15-alpine`) |
| **Scripting** | `tsx` (cron worker & seed) |
| **Tooling** | `make` (wrappers), ESLint 9 |

> ⚠️ **Catatan penting (Prisma 7):** versi ini **mewajibkan driver adapter** — koneksi dibuat via `PrismaPg` di [`apps/lib/prisma.ts`](apps/lib/prisma.ts), dan `DATABASE_URL` dibaca dari **`prisma.config.ts`** (lewat `dotenv`), bukan dari `schema.prisma`. Baca [`apps/AGENTS.md`](apps/AGENTS.md) sebelum mengubah kode Prisma.

---

## 📁 Struktur Proyek

```
ptptan/
├── apps/                      # Aplikasi Next.js utama (semua kode ada di sini)
│   ├── app/
│   │   ├── (site)/            # Sisi publik: feed, event detail, account, login, register
│   │   ├── admin/             # Admin panel: dashboard, events, bookings, customers, admins, wallet
│   │   ├── api/
│   │   │   ├── admin/         # REST API admin (x-admin-key)
│   │   │   ├── auth/          # login / logout / me
│   │   │   ├── v1/            # API publik: events, bookings (hold/resume/cancel), payments
│   │   │   └── cron/          # Cron endpoint
│   │   ├── opengraph-image.tsx  # Share card OG global
│   │   └── layout.tsx         # Root layout ("Nightshift" design tokens)
│   ├── components/
│   │   ├── admin/             # UI admin (sidebar, tabel, event-form, wallet, dsb.)
│   │   ├── site/              # UI publik (event-card, event-detail, checkout-sheet, dsb.)
│   │   └── auth/              # Form login/register, account
│   ├── lib/
│   │   ├── prisma.ts          # PrismaClient + driver adapter (singleton)
│   │   ├── admin.ts           # x-admin-key + safeQuery + admin user
│   │   ├── admin-service.ts   # Logika mutasi bersama (API + Server Actions)
│   │   ├── admin-actions.ts   # Server Actions (mutasi dari dalam panel)
│   │   ├── admin-queries.ts   # Query read untuk dashboard
│   │   ├── site-queries.ts    # Query publik (feed + detail event)
│   │   ├── auth/              # session, password hash, DAL (getCurrentUser)
│   │   ├── booking-service.ts # Logika booking/hold
│   │   ├── wallet-*.ts        # Query + service wallet payout
│   │   ├── codes.ts           # Generator booking code (PTPT-XXXXXX)
│   │   ├── e-ticket-pdf.ts    # Generator PDF e-ticket
│   │   ├── format.ts          # formatIDR, status label, tone warna (Asia/Jakarta)
│   │   └── types.ts           # Tipe serializable untuk client components
│   ├── prisma/
│   │   ├── schema.prisma      # Sumber kebenaran schema (6 tabel)
│   │   ├── migrations/        # 6 migrasi (init → count-only → auth → wallet)
│   │   └── seed.ts            # Demo data (superadmin, admin, event, booking)
│   ├── scripts/
│   │   └── close-expired-cron.ts   # Cron worker lokal (tiap 5 menit)
│   ├── docker-compose.yml     # PostgreSQL lokal (port 5433)
│   ├── .env.example           # Template environment variables
│   ├── prisma.config.ts       # Konfig Prisma 7 (baca DATABASE_URL)
│   └── package.json
├── docs/                      # Dokumentasi teknis lengkap (PRD → integrasi)
├── mockup/                    # Mockup HTML statis
└── Makefile                   # Wrappers: make dev, make db-migrate, dsb.
```

---

## 🚀 Memulai (Tutorial Lengkap)

### Prasyarat

| Tool | Versi | Catatan |
|------|-------|---------|
| [Node.js](https://nodejs.org) | ≥ 20 | |
| [Docker](https://www.docker.com) | terbaru | Untuk PostgreSQL lokal |
| [make](https://www.gnu.org/software/make/) | ada di macOS/Linux | Opsional, tapi nyaman |

> 💡 **Windows?** `make` tidak ada secara native — pakai perintah `npm` langsung (lihat [npm Scripts](#-npm-scripts)) atau install [Make for Windows](https://gnuwin32.sourceforge.net/packages/make.htm).

### Langkah 0 — Clone repo

```bash
git clone <url-repo> ptptan
cd ptptan
```

### Langkah 1 — Install dependencies

```bash
make install
# atau: cd apps && npm install
```

### Langkah 2 — Jalankan database lokal (PostgreSQL)

```bash
make up
# atau: cd apps && docker compose up -d
```

Ini menjalankan `postgres:15-alpine` di **port `5433`** dengan kredensial `ptpt / ptpt / ptpt`
(volume `ptpt_pgdata` tersimpan permanen — `make down` tidak menghapus data).

### Langkah 3 — Set environment variables

```bash
cd apps
cp .env.example .env
```

Isi minimal agar aplikasi jalan:

```env
DATABASE_URL="postgresql://ptpt:ptpt@localhost:5433/ptpt?schema=public"
ADMIN_KEY="isi-string-rahasia-mu"
CRON_SECRET="isi-string-rahasia-lain"
AUTH_SECRET="openssl rand -base64 32"   # ganti dengan output perintah tsb
```

Variabel lain (Midtrans, Xendit, Fonnte, Wablas, QR_SECRET) bisa **dikosongkan** dulu
karena integrasinya belum dibangun — lihat [Environment Variables](#-environment-variables).

### Langkah 4 — Terapkan migrasi + seed data demo

```bash
make db-deploy     # atau: npm run db:deploy   (terapkan migrasi ke DB)
make db-seed       # atau: npm run db:seed     (superadmin, admin, event, booking demo)
```

> **Beda `db-deploy` vs `db-migrate`:** `db-deploy` = terapkan migrasi yang **sudah ada** (untuk setup & production). `db-migrate` = **buat baru + terapkan** saat kamu mengubah schema (hanya untuk development).

### Langkah 5 — Jalankan dev server

```bash
make dev           # atau: cd apps && npm run dev
```

Buka **http://localhost:3000**. Admin panel ada di **http://localhost:3000/admin**.

> Akun seed superadmin/admin dicetak saat `npm run db:seed` (lihat variabel `SUPERADMIN_*` / `ADMIN_*`).
> Dashboard admin menampilkan data demo — pastikan `ADMIN_KEY` terisi supaya mutasi dari
> dalam panel (buat/publish event, aksi booking) berfungsi.

### Verifikasi cepat

```bash
# Prisma Studio — lihat data secara visual
make db-studio     # atau: npm run db:studio
```

---

## 🛠️ Perintah Cepat via Makefile

Jalankan `make help` untuk daftar lengkap, atau:

| Perintah | Fungsi |
|----------|--------|
| `make dev` | Jalankan dev server Next.js (http://localhost:3000) |
| `make build` | Build produksi |
| `make start` | Jalankan server produksi (setelah `make build`) |
| `make lint` | ESLint |
| `make up` | Start database PostgreSQL lokal (Docker) |
| `make down` | Stop container (data tetap tersimpan) |
| `make install` | `npm install` |
| `make setup` | Install deps + generate Prisma client |
| `make db-generate` | Generate Prisma client |
| `make db-migrate` | Buat + terapkan migrasi baru (dev) |
| `make db-deploy` | Terapkan migrasi yang ada (prod/setup) |
| `make db-seed` | Isi data demo |
| `make db-studio` | Buka Prisma Studio |

---

## 🖥️ Sisi Publik

| Route | Fungsi |
|-------|--------|
| `/` | **Feed event** — daftar event `published`/`active` + sisa seat |
| `/events/[id]` | **Detail event** — kapasitas, occupancy, pemilih jumlah peserta, booking |
| `/register`, `/login` | **Auth guest** — buat akun / masuk |
| `/account` | **Akun** — daftar booking milik user |
| `/admin/login` | **Login admin** |

Alur booking sisi publik dijelaskan di [Apa Aplikasi Ini](#-apa-aplikasi-ini).

---

## 🖥️ Admin Panel (`/admin`)

Semua halaman admin **server-rendered** dan **dilindungi sesi login**; mutasi dijalankan lewat
**Server Actions** sehingga kunci `ADMIN_KEY` tidak pernah sampai ke browser.

| Route | Fungsi |
|-------|--------|
| `/admin/login` | Login admin (superadmin/admin) |
| `/admin` | **Dashboard host** — KPI (Terkumpul / Pending / Booked / Holds), occupancy, tabel booking, payout terakhir, **ekspor CSV** |
| `/admin/events` | **Daftar event** — occupancy + revenue per event, aksi publish / close / cancel / delete |
| `/admin/events/new` | **Event builder** — venue, tanggal, harga/orang, kapasitas, inclusions, terms |
| `/admin/events/[id]` | **Detail event** — occupancy, KPI, daftar booking |
| `/admin/bookings` | **Semua booking** — filter berdasarkan status |
| `/admin/customers` | **Daftar customer** (user role `guest`) |
| `/admin/admins` | **Manajemen admin** — buat/kelola akun admin |
| `/admin/wallet` | **Wallet** — saldo terkumpul + penarikan (payout) |

Komponen UI admin ada di [`apps/components/admin/`](apps/components/admin/) —
`sidebar`, `bookings-table`, `event-form`, `wallet-withdraw`, `ui` (KpiCard, EmptyState, dst.).

> **Peran (role):** `superadmin` bisa mengelola admin & semua data; `admin` untuk operasional
> harian; `guest` adalah user sisi publik. Lihat [`docs/01-PRD.md`](docs/01-PRD.md).

---

## 🔌 Admin API (REST)

Semua request admin wajib mengirim header `x-admin-key` berisi nilai `ADMIN_KEY` dari `.env`.

> Contoh: `curl -H "x-admin-key: rahasia" http://localhost:3000/api/admin/events`

### Events

| Method | Endpoint | Deskripsi |
|--------|----------|-----------|
| `GET` | `/api/admin/events` | Daftar event (urut tanggal) |
| `POST` | `/api/admin/events` | Buat event (validasi: `title`/`venueName`/`eventDate` wajib, `pricePerPerson`, `capacity`) |
| `GET` | `/api/admin/events/:id` | Detail event |
| `PATCH` | `/api/admin/events/:id` | Update status (`draft`/`published`/`active`/`closed`/`cancelled`) atau field event |
| `DELETE` | `/api/admin/events/:id` | Hapus event (cascade: booking) |

### Bookings

| Method | Endpoint | Deskripsi |
|--------|----------|-----------|
| `GET` | `/api/admin/bookings` | Daftar booking. Filter: `?eventId=&status=` |
| `PATCH` | `/api/admin/bookings/:id` | **Override** — body `{ action: "settle" \| "release" \| "cancel" \| "refund", note? }`. Semua aksi menulis audit trail ke `booking_audit`. |

### Auth

| Method | Endpoint | Deskripsi |
|--------|----------|-----------|
| `POST` | `/api/auth/login` | Login admin/guest → set sesi |
| `POST` | `/api/auth/logout` | Hapus sesi |
| `GET` | `/api/auth/me` | Info user yang sedang login |

### Cron

| Method | Endpoint | Deskripsi |
|--------|----------|-----------|
| `GET` | `/api/cron/close-expired-events` | Tutup event yang melewati `endTime`. Wajib header `x-cron-secret` (nilai `CRON_SECRET`). |

Contoh override booking:

```bash
curl -X PATCH http://localhost:3000/api/admin/bookings/<id> \
  -H "x-admin-key: rahasia" \
  -H "content-type: application/json" \
  -d '{"action": "settle", "note": "Terkonfirmasi via transfer manual"}'
```

---

## 🗄️ Database Schema

Prisma schema (sumber kebenaran): [`apps/prisma/schema.prisma`](apps/prisma/schema.prisma)
— ERD & penjelasan lengkap di [`docs/02-database.md`](docs/02-database.md).

**7 tabel:**

| Tabel | Fungsi | Relasi kunci |
|-------|--------|--------------|
| `users` | Peserta & admin (phone unik, email unik, role: superadmin/admin/guest, password hash) | 1 → N events, bookings |
| `events` | Acara party (venue, tanggal, `endTime`, harga/orang, **`capacity`** count-only) | 1 → N bookings |
| `bookings` | Catatan booking (**`quantity`** peserta, total/paid amount, status) | 1 → N payments, audits |
| `payments` | Pembayaran gateway (`gateway_transaction_id` unik, idempotency key) | — |
| `booking_audit` | Log append-only semua transisi status (`hold_created`, `admin_override`, dst.) | — |
| `wallet_payouts` | Penarikan saldo oleh host (saldo = Σ settled payments − Σ payouts) | — |
| `wa_outbox` | Antrian durable pengiriman WhatsApp (template `e_ticket`, retry/backoff) | — |

Status lifecycle:

```
bookings.status: hold ──► pending_payment ──► confirmed ──► cancelled / refunded
payments.status: initialized ──► pending ──► settled ──► failed / refunded
events.status:   draft ──► published ──► active ──► closed / cancelled
```

---

## 🔁 Lifecycle Booking (State Machine)

```
                ┌──────────────────────────────────────────────┐
                │                                              │
                ▼                                              │
   ┌─────────────────────┐   POST /hold (winner)   ┌────────┐  │
   │    HOLD (15 menit)   │────────────────────────►│PAYMENT │  │
   └─────────────────────┘                          └────────┘  │
            │                                               │    │
            │ hold timeout / cancel                          │ settled
            ▼                                               ▼    │
   ┌─────────────────────┐                            ┌────────┐│
   │     CANCELLED        │◄──────────────────────────│CONFIRMED│┘
   └─────────────────────┘   admin cancel/refund      └────────┘
```

**Invariant utama (anti double-booking):** kapasitas event dibatasi count —
jumlah `quantity` booking aktif (hold + pending + confirmed) tidak boleh melebihi
`Event.capacity`. Penjagaan dilakukan dengan update atomik + transaksi
(lihat [`docs/03-concurrency-api.md`](docs/03-concurrency-api.md) §C.2).
Booking dianggap `confirmed` **hanya setelah** ada pembayaran `settled`.

---

## ⏰ Cron / Expiry Worker

**Menutup event kedaluwarsa** (sudah dibangun): event yang melewati `endTime`
dipindah ke `closed`. Ada 3 cara menjalankan:

1. **Script lokal** (bersamaan dengan server):
   ```bash
   npm run cron:close-expired    # tick tiap 5 menit → http://localhost:3001
   ```
2. **crontab** (macOS/Linux):
   ```cron
   */5 * * * * curl -fsS -H "x-cron-secret: $CRON_SECRET" http://localhost:3001/api/cron/close-expired-events
   ```
3. **Vercel Cron** (production): buat `vercel.json` dengan
   `"crons": [{ "path": "/api/cron/close-expired-events", "schedule": "*/5 * * * *" }]`.

> ⚠️ Sesuaikan `CRON_BASE_URL` dengan port server kamu (default script `http://localhost:3001`,
> sedangkan `npm run dev` biasanya di port 3000). Set `CRON_BASE_URL` di `.env` untuk override.

**Hold expiry / resume** ditangani di sisi aplikasi (lihat `booking-service.ts` dan
`/api/v1/bookings/resume`), bukan cron terpisah.

---

## 📦 npm Scripts

Semua dijalankan dari `apps/`:

| Script | Perintah | Fungsi |
|--------|----------|--------|
| `dev` | `npm run dev` | Dev server Next.js |
| `build` | `npm run build` | Build produksi |
| `start` | `npm run start` | Server produksi |
| `lint` | `npm run lint` | ESLint |
| `db:generate` | `npm run db:generate` | Generate Prisma client |
| `db:migrate` | `npm run db:migrate` | Buat + terapkan migrasi (dev) |
| `db:deploy` | `npm run db:deploy` | Terapkan migrasi yang ada |
| `db:seed` | `npm run db:seed` | Seed data demo (`tsx prisma/seed.ts`) |
| `db:studio` | `npm run db:studio` | Prisma Studio |
| `cron:close-expired` | `npm run cron:close-expired` | Cron worker tutup event (`tsx scripts/close-expired-cron.ts`) |

---

## ⚙️ Environment Variables

Template: [`apps/.env.example`](apps/.env.example) → salin ke `apps/.env`.

| Variable | Wajib? | Fungsi |
|----------|--------|--------|
| `DATABASE_URL` | ✅ | Koneksi PostgreSQL. Lokal: `postgresql://ptpt:ptpt@localhost:5433/ptpt?schema=public` |
| `ADMIN_KEY` | ✅ (untuk panel) | Kunci API admin — dikirim sebagai header `x-admin-key` |
| `AUTH_SECRET` | ✅ (untuk sesi) | Secret signing JWT session (`openssl rand -base64 32`) |
| `CRON_SECRET` | 🔶 | Rahasia endpoint cron (header `x-cron-secret`) |
| `CRON_BASE_URL` | ⬜ | Base URL untuk `scripts/close-expired-cron.ts` (default `http://localhost:3001`) |
| `APP_URL` | ⬜ | Origin publik (production) untuk `metadataBase` → `og:image` preview share. Wajib di production. |
| `SUPERADMIN_EMAIL` / `SUPERADMIN_PASSWORD` | ⬜ | Seed akun superadmin |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | ⬜ | Seed akun admin |
| `MIDTRANS_SERVER_KEY` | ⬜ | Payment gateway Midtrans (belum terintegrasi — roadmap) |
| `XENDIT_CALLBACK_TOKEN` | ⬜ | Payment gateway Xendit fallback (roadmap) |
| `FONNTE_TOKEN` | ⬜ | WhatsApp provider Fonnte (roadmap) |
| `WABLAS_TOKEN` | ⬜ | WhatsApp provider Wablas (roadmap) |
| `QR_SECRET` | ⬜ | Secret signature token QR e-ticket (roadmap) |

> **Catatan `og:image` & dev-mode:** saat `make dev` (development), Next.js meng-hardcode
> fallback origin preview share ke `localhost` dan mengabaikan `APP_URL` (lihat
> `resolve-url.js`). Untuk preview share yang benar, gunakan **production build**
> (`make build && make start`) dengan `APP_URL` terisi, atau deploy.

---

## 📚 Dokumentasi Teknis

Dokumentasi lengkap ada di [`docs/`](docs/) — mulai dari PRD sampai integrasi:

| Dokumen | Isi |
|---------|-----|
| [`docs/00-README.md`](docs/00-README.md) | **Index arsitektur** — system context, ADR summary, glossary, lifecycle |
| [`docs/01-PRD.md`](docs/01-PRD.md) | **PRD** — persona (admin, guest), user journey & flowchart, fitur matrix, NFR, aturan masking data |
| [`docs/02-database.md`](docs/02-database.md) | **Database** — ERD, Prisma schema, migrasi custom SQL, query reference (occupancy) |
| [`docs/03-concurrency-api.md`](docs/03-concurrency-api.md) | **Concurrency & API** — strategi locking, hold, OpenAPI 3.0 spec, idempotency & webhook, keamanan |
| [`docs/04-uiux.md`](docs/04-uiux.md) | **UI/UX** — design system *"Nightshift"* (cyberpunk/nightlife dark), panduan realtime |
| [`docs/05-integrations.md`](docs/05-integrations.md) | **Integrasi** — Midtrans/Xendit, WhatsApp engine (Fonnte/Wablas, outbox, konten QR e-ticket) |

> Bagian `docs/` yang masih membahas **peta sofa / slot kursi** merupakan desain target
> lama; model yang berjalan saat ini **count-based** (lihat catatan di [Fitur](#-fitur)).

---

## 🎨 Mockup UI

Mockup HTML statis di [`mockup/`](mockup/) — panduan visual:

| File | Isi |
|------|-----|
| [`mockup/index.html`](mockup/index.html) | Landing — cari party |
| [`mockup/event.html`](mockup/event.html) | Halaman event |
| [`mockup/ticket.html`](mockup/ticket.html) | E-ticket — QR + booking code |
| [`mockup/admin.html`](mockup/admin.html) | Host dashboard |

---

## 🗺️ Roadmap

Urutan pengerjaan yang disarankan:

1. **Gateway pembayaran nyata** — Midtrans primary + Xendit fallback, webhook idempotent
   (`docs/05-integrations.md` §E.1), ganti `/api/v1/payments/simulate`.
2. **Split-pay / bayar DP** — izinkan DP sebagian lalu lunas; skema `paidAmount` sudah siap.
3. **WhatsApp e-ticket engine** — isi antrian `wa_outbox`, adapter Fonnte/Wablas,
   kirim QR e-pass (`docs/05-integrations.md` §E.2).
4. **Mode Secret** — masking nama publik (`docs/01-PRD.md` §A.4).
5. **Penegasan hold expiry** — worker/job terpisah untuk melepas hold kedaluwarsa.
6. **Refinement share card** — dukungan foto event di `og:image`.

---

## 🤝 Kontribusi

1. `make setup` lalu `make up` (lihat [Memulai](#-memulai-tutorial-lengkap)).
2. Buat branch, kerjakan sesuai dokumen terkait di `docs/`.
3. **Jangan lupa** — sebelum menyentuh Prisma/Next.js, baca
   [`apps/AGENTS.md`](apps/AGENTS.md) (versi di repo ini punya breaking changes).
4. Run `make lint` sebelum commit.

---

*Dibuat dengan ❤️ untuk para host party & kru yang bosan dengan daftar WhatsApp.*
