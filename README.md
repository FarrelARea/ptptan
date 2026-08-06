# PTPT·PARTY

> **Party crowdfunding · Sofa slot management · Split-pay bookings**
>
> Platform web untuk booking sofa / slot kursi di acara party (house party, nightlife event) secara **crowdfunding** dengan sistem **bayar DP minimal atau full**. Menggantikan pencatatan manual via daftar WhatsApp — `"SOFA 1 seat 5 join"` — dengan **peta sofa interaktif**, **kunci slot otomatis 15 menit**, **checkout gateway pembayaran**, dan **kirim e-ticket via WhatsApp**.

![Stack](https://img.shields.io/badge/Next.js%2016-App%20Router-000000) ![Stack](https://img.shields.io/badge/TypeScript-5-3178C6) ![Stack](https://img.shields.io/badge/Prisma%207-PostgreSQL-2D3748) ![Stack](https://img.shields.io/badge/Tailwind%20CSS%204-38BDF8) ![Status](https://img.shields.io/badge/status-admin%20panel%20sprint-informational)

---

## Daftar Isi

- [Apa Aplikasi Ini?](#-apa-aplikasi-ini)
- [Fitur](#-fitur)
- [Tech Stack](#-tech-stack)
- [Struktur Proyek](#-struktur-proyek)
- [Memulai (Tutorial Lengkap)](#-memulai-tutorial-lengkap)
- [Perintah Cepat via Makefile](#-perintah-cepat-via-makefile)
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

Sekarang booking sofa party biasanya lewat **chat WhatsApp**:

```
"SOFA 1 seat 5 join dong"
"DP berapa?"
"udah transfer ya, ini buktinya screenshot"
```

Masalahnya: daftar jadi **text list yang panjang**, **siapapun bisa didahului (race condition)**, pembayaran dicek **manual**, dan identitas peserta sering **keburu bocor** ke semua orang di grup.

### Solusinya

PTPT·PARTY menggantinya dengan:

1. **Peta sofa interaktif** — peserta lihat sofa & kursi warna-warni (🟢 Tersedia · 🟡 Terkunci · 🔒 Terbooking · 🕵️ Secret), bukan scroll daftar teks.
2. **Kunci slot otomatis 15 menit** — begitu peserta pegang kursi, slot dikunci selama 15 menit untuk dia; orang lain tidak bisa rebut. Kalau belum bayar, otomatis dilepas ke `available`.
3. **Bayar DP atau full** — pilih *Minimum DP* (uang muka) atau *Full Payment*; sisanya kumpul-kumpul (crowdfunding) untuk panjar acara.
4. **Mode Secret** — opsional: nama publik ditampilkan sebagai `Secret ✅`, tapi admin tetap lihat identitas asli.
5. **E-ticket via WhatsApp** — setelah pembayaran dikonfirmasi, tiket QR + booking code dikirim otomatis ke WhatsApp peserta.

### Alur singkat (dari sisi peserta)

```
Bagikan link event → pilih kursi di peta sofa → checkout (nama + no. WA + DP/full)
→ slot terkunci 15 menit → bayar via gateway → webhook terverifikasi
→ booking CONFIRMED → e-ticket QR + kode booking terkirim ke WhatsApp
→ peta sofa update live untuk semua orang
```

### Status proyek saat ini

> **Sprint ini fokus ke Admin Panel.** Semua halaman admin (`/admin`) sudah jalan penuh.
> Sisi publik (peta sofa interaktif, hold 15 menit, gateway pembayaran, WhatsApp engine)
> sudah **terdesain lengkap** di `docs/` + `mockup/` dan tinggal dibangun — lihat [Roadmap](#-roadmap).

---

## ✨ Fitur

### ✅ Sudah dibangun

| Fitur | Lokasi |
|-------|--------|
| **Dashboard host** — KPI terkumpul / pending / booked / holds, occupancy bar, tabel booking, payout terakhir, ekspor CSV | `/admin` |
| **Event builder** — buat event (venue, tanggal, harga/orang, min DP, inclusions, terms) + konfigurasi sofa (kapasitas → slot dibuat otomatis) | `/admin/events/new` |
| **Manajemen event** — publish / close / cancel / delete, occupancy & revenue per event | `/admin/events` |
| **Detail event (seat map admin)** — peta sofa tampilan admin dengan nama & no. HP asli, KPI, booking | `/admin/events/[id]` |
| **Manajemen booking** — filter status, aksi override: `settle` / `release` / `cancel` / `refund` | `/admin/bookings` |
| **Admin API (REST)** — dilindungi header `x-admin-key` | `/api/admin/*` |
| **Audit trail** — semua override/transisi status menulis ke tabel `booking_audit` (append-only) | `BookingAudit` |
| **Cron tutup event kedaluwarsa** — event yang lewat `endTime` otomatis `closed` | `/api/cron/close-expired-events` + `scripts/close-expired-cron.ts` |
| **Seed demo** — 2 event + 5 booking contoh | `npm run db:seed` |

### 🔜 Dirancang (belum dibangun — lihat Roadmap)

| Fitur | Dokumen |
|-------|---------|
| Peta sofa interaktif publik + pilihan kursi | [`docs/04-uiux.md`](docs/04-uiux.md) §D.2 |
| Hold / lock 15 menit dengan atomic SQL (anti double-booking) | [`docs/03-concurrency-api.md`](docs/03-concurrency-api.md) §C.2 |
| Payment gateway **Midtrans** (primary) / **Xendit** (fallback) — QRIS & Virtual Account | [`docs/05-integrations.md`](docs/05-integrations.md) §E.1 |
| WhatsApp e-ticket engine (Fonnte / Wablas) + antrian durable `wa_outbox` | [`docs/05-integrations.md`](docs/05-integrations.md) §E.2 |
| Mode Secret di sisi publik (`Secret ✅`) + payload masking | [`docs/01-PRD.md`](docs/01-PRD.md) §A.4 |
| Autentikasi untuk admin panel itu sendiri (belum ada) | Roadmap |

---

## 🧱 Tech Stack

| Layer | Teknologi |
|-------|-----------|
| **Frontend & Backend** | [Next.js 16](https://nextjs.org) (App Router, TypeScript, Server Components) |
| **UI** | [React 19](https://react.dev) + [Tailwind CSS v4](https://tailwindcss.com) + `lucide-react` |
| **ORM** | [Prisma 7](https://www.prisma.io) (`@prisma/client` + `@prisma/adapter-pg`) |
| **Database** | PostgreSQL (local via Docker `postgres:15-alpine`) |
| **Scripting** | `tsx` (untuk cron worker & seed) |
| **Tooling** | `make` (wrappers), ESLint 9 |

> ⚠️ **Catatan penting (Prisma 7):** versi ini **mewajibkan driver adapter** — koneksi dibuat via `PrismaPg` di [`apps/lib/prisma.ts`](apps/lib/prisma.ts), dan `DATABASE_URL` dibaca dari **`prisma.config.ts`** (lewat `dotenv`), bukan dari `schema.prisma`. Baca [`apps/AGENTS.md`](apps/AGENTS.md) sebelum mengubah kode Prisma.

---

## 📁 Struktur Proyek

```
ptptan/
├── apps/                      # Aplikasi Next.js utama (semua kode ada di sini)
│   ├── app/
│   │   ├── admin/             # Admin panel (dashboard, events, bookings)
│   │   ├── api/
│   │   │   ├── admin/         # REST API admin (x-admin-key)
│   │   │   └── cron/          # Cron endpoint
│   │   ├── layout.tsx         # Root layout ("Nightshift" design tokens)
│   │   └── page.tsx           # Landing (masih starter — lihat Roadmap)
│   ├── components/admin/      # Komponen UI admin (sidebar, tabel, slot-grid, dsb.)
│   ├── lib/
│   │   ├── prisma.ts          # PrismaClient + driver adapter (singleton)
│   │   ├── admin.ts           # Auth x-admin-key + safeQuery + admin user
│   │   ├── admin-service.ts   # Logika mutasi bersama (API + Server Actions)
│   │   ├── admin-actions.ts   # Server Actions (mutasi dari dalam panel)
│   │   ├── admin-queries.ts   # Query read untuk dashboard
│   │   ├── codes.ts           # Generator booking code (PTPT-XXXXXX)
│   │   ├── format.ts          # formatIDR, status label, tone warna
│   │   └── types.ts           # Tipe serializable untuk client components
│   ├── prisma/
│   │   ├── schema.prisma      # Sumber kebenaran schema (8 tabel)
│   │   ├── migrations/        # 2 migrasi (init + add_event_end_time)
│   │   └── seed.ts            # Demo data
│   ├── scripts/
│   │   └── close-expired-cron.ts   # Cron worker lokal (tiap 5 menit)
│   ├── docker-compose.yml     # PostgreSQL lokal (port 5433)
│   ├── .env.example           # Template environment variables
│   ├── prisma.config.ts       # Konfig Prisma 7 (baca DATABASE_URL)
│   └── package.json
├── docs/                      # Dokumentasi teknis lengkap (PRD → integrasi)
│   ├── 00-README.md           # Index arsitektur + ADR
│   ├── 01-PRD.md              # Persona, journey, fitur matrix
│   ├── 02-database.md         # ERD + Prisma schema + query reference
│   ├── 03-concurrency-api.md  # Locking, cron 15 menit, OpenAPI spec, webhook
│   ├── 04-uiux.md             # Design system "Nightshift" + wireframe seat map
│   └── 05-integrations.md     # Midtrans/Xendit + WhatsApp engine
├── mockup/                    # Mockup HTML statis (admin, index, event, ticket)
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
```

Buat juga kunci untuk admin & cron (bebas, panjang acak):

```env
ADMIN_KEY="isi-string-rahasia-mu"
CRON_SECRET="isi-string-rahasia-lain"
```

Variabel lain (Midtrans, Xendit, Fonnte, Wablas, QR_SECRET) bisa **dikosongkan** dulu
karena integrasinya belum dibangun — lihat [Environment Variables](#-environment-variables).

### Langkah 4 — Terapkan migrasi + seed data demo

```bash
make db-deploy     # atau: npm run db:deploy   (terapkan migrasi ke DB)
make db-seed       # atau: npm run db:seed     (2 event, 5 booking demo)
```

> **Beda `db-deploy` vs `db-migrate`:** `db-deploy` = terapkan migrasi yang **sudah ada** (untuk setup & production). `db-migrate` = **buat baru + terapkan** saat kamu mengubah schema (hanya untuk development).

### Langkah 5 — Jalankan dev server

```bash
make dev           # atau: cd apps && npm run dev
```

Buka **http://localhost:3000**. Admin panel ada di **http://localhost:3000/admin**.

> Halaman `/` masih halaman starter Next.js (sisi publik belum dibangun).
> Dashboard admin menampilkan data demo — pastikan `ADMIN_KEY` terisi supaya
> mutasi dari dalam panel (buat/publish event, aksi booking) berfungsi.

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

## 🖥️ Admin Panel (`/admin`)

Semua halaman admin **server-rendered**; mutasi dijalankan lewat **Server Actions**
sehingga kunci `ADMIN_KEY` tidak pernah sampai ke browser.

| Route | Fungsi |
|-------|--------|
| `/admin` | **Dashboard host** — KPI (Terkumpul / Pending DP / Booked / Holds), occupancy bar, tabel booking dengan aksi, payout terakhir, **ekspor CSV** |
| `/admin/events` | **Daftar event** — occupancy + revenue per event, aksi publish / close / cancel / delete |
| `/admin/events/new` | **Event builder** — detail event (venue, tanggal, harga/orang, min DP, inclusions, terms) + konfigurasi sofa (slot dibuat otomatis dari kapasitas) |
| `/admin/events/[id]` | **Detail event** — peta sofa versi admin (nama & no. HP asli terlihat), KPI, daftar booking |
| `/admin/bookings` | **Semua booking** — filter berdasarkan status |

Komponen UI admin ada di [`apps/components/admin/`](apps/components/admin/) —
`sidebar`, `bookings-table`, `recent-payouts`, `slot-grid`, `status-badge`,
`event-form`, `csv-button`, `ui` (KpiCard, EmptyState, dst.).

> ⚠️ **Catatan keamanan:** autentikasi panel itu sendiri **belum dibangun** (di backlog).
> Mutasi sudah origin-checked dan API dilindungi `x-admin-key`, tapi **wajib** pasang
> lapisan auth (login) sebelum production.

---

## 🔌 Admin API (REST)

Semua request admin wajib mengirim header `x-admin-key` berisi nilai `ADMIN_KEY` dari `.env`.

> Contoh: `curl -H "x-admin-key: rahasia" http://localhost:3000/api/admin/events`

### Events

| Method | Endpoint | Deskripsi |
|--------|----------|-----------|
| `GET` | `/api/admin/events` | Daftar event (urut tanggal) |
| `POST` | `/api/admin/events` | Buat event + sofa + slot dalam **satu transaksi** (validasi: `title`/`venueName`/`eventDate` wajib, `minDpAmount` antara 0–price, minimal 1 sofa) |
| `GET` | `/api/admin/events/:id` | Detail event + sofa + slot |
| `PATCH` | `/api/admin/events/:id` | Update status (`draft`/`published`/`active`/`closed`/`cancelled`) atau field event |
| `DELETE` | `/api/admin/events/:id` | Hapus event (cascade: sofa, slot, booking) |

### Bookings

| Method | Endpoint | Deskripsi |
|--------|----------|-----------|
| `GET` | `/api/admin/bookings` | Daftar booking. Filter: `?eventId=&status=` |
| `PATCH` | `/api/admin/bookings/:id` | **Override** — body `{ action: "settle" \| "release" \| "cancel" \| "refund", note? }`. Semua aksi menulis audit trail ke `booking_audit`. |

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

**8 tabel:**

| Tabel | Fungsi | Relasi kunci |
|-------|--------|--------------|
| `users` | Peserta & admin (phone unik, role) | 1 → N bookings, events |
| `events` | Acara party (venue, tanggal, `endTime`, harga/orang, min DP) | 1 → N sofas, bookings |
| `sofas` | Grup tempat duduk dalam event (kapasitas, posisi render) | 1 → N slots |
| `slots` | Kursi dalam sofa (`available`/`locked`/`booked`/`cancelled`, `locked_until`) | 1 → N bookings |
| `bookings` | Catatan booking split-pay (`booking_code` unik, DP/full, `is_secret`, QR token) | 1 → N payments, audits |
| `payments` | Pembayaran gateway (`gateway_transaction_id` unik, idempotency key) | — |
| `booking_audit` | Log append-only semua transisi status (`hold_created`, `admin_override`, dst.) | — |
| `wa_outbox` | Antrian durable pengiriman WhatsApp (template `e_ticket`, retry/backoff) | — |

Status lifecycle:

```
slots.status:   available ──► locked ──► booked ──► cancelled
                     ▲            │
                     └────────────┘  (expired 15 menit → dilepas cron)

bookings.status: hold ──► pending_payment ──► confirmed ──► cancelled / refunded
payments.status: initialized ──► pending ──► settled ──► failed / refunded
```

---

## 🔁 Lifecycle Booking (State Machine)

```
            ┌────────────────────────────────────────────────────────┐
            │                                                        │
            ▼                                                        │
     ┌────────────┐   POST /hold (winner)      ┌──────────────────┐  │
     │  AVAILABLE │──────────────────────────► │  LOCKED (15 min) │  │
     └────────────┘                            └──────────────────┘  │
            ▲                                       │                │
            │   cron releases expired lock           │ webhook:      │
            │                                        │ payment       │
            │                                        ▼ settled       │
     ┌────────────┐                            ┌──────────────────┐  │
     │ CANCELLED  │◄──────────────────────────►│ BOOKED           │  │
     └────────────┘   admin cancel/refund      └──────────────────┘  │
            ▲                                       │                │
            └───────────────────────────────────────┘ (cancelled →   │
                     releases slot back to available                 │
                                                          hold timeout┘
```

**Invariant utama (anti double-booking):** satu slot hanya boleh transisi
`available → booked` lewat **satu** jalur berhasil per percobaan — dijamin
dengan atomic `UPDATE` guard (lihat [`docs/03-concurrency-api.md`](docs/03-concurrency-api.md) §C.2).
Slot baru dianggap `booked` **hanya setelah** ada pembayaran `settled` dengan
`paid_amount >= min_dp_amount` (atau full untuk mode full-pay).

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

**Lock slot 15 menit** (didesain, belum dibangun): worker yang melepas `slots.status = locked`
yang `locked_until` sudah lewat kembali ke `available` — spek & SQL-nya ada di
[`docs/03-concurrency-api.md`](docs/03-concurrency-api.md) §C.3.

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
| `CRON_SECRET` | 🔶 | Rahasia endpoint cron (header `x-cron-secret`) |
| `CRON_BASE_URL` | ⬜ | Base URL untuk `scripts/close-expired-cron.ts` (default `http://localhost:3001`) |
| `MIDTRANS_SERVER_KEY` | ⬜ | Payment gateway Midtrans (belum terintegrasi — roadmap) |
| `XENDIT_CALLBACK_TOKEN` | ⬜ | Payment gateway Xendit fallback (roadmap) |
| `FONNTE_TOKEN` | ⬜ | WhatsApp provider Fonnte (roadmap) |
| `WABLAS_TOKEN` | ⬜ | WhatsApp provider Wablas (roadmap) |
| `QR_SECRET` | ⬜ | Secret signature token QR e-ticket (roadmap) |

---

## 📚 Dokumentasi Teknis

Dokumentasi lengkap ada di [`docs/`](docs/) — mulai dari PRD sampai integrasi:

| Dokumen | Isi |
|---------|-----|
| [`docs/00-README.md`](docs/00-README.md) | **Index arsitektur** — system context, ADR summary, glossary, lifecycle |
| [`docs/01-PRD.md`](docs/01-PRD.md) | **PRD** — persona (admin, guest), user journey & flowchart, fitur matrix, NFR, aturan masking data |
| [`docs/02-database.md`](docs/02-database.md) | **Database** — ERD, Prisma schema, migrasi custom SQL, query reference (seat map, occupancy) |
| [`docs/03-concurrency-api.md`](docs/03-concurrency-api.md) | **Concurrency & API** — strategi locking (atomic UPDATE, `$transaction`, `SELECT FOR UPDATE`), cron 15 menit, OpenAPI 3.0 spec, idempotency & webhook, keamanan |
| [`docs/04-uiux.md`](docs/04-uiux.md) | **UI/UX** — design system *"Nightshift"* (cyberpunk/nightlife dark), wireframe peta sofa, checkout bottom sheet, panduan realtime |
| [`docs/05-integrations.md`](docs/05-integrations.md) | **Integrasi** — Midtrans/Xendit (setup checklist, retry, failure matrix), WhatsApp engine (Fonnte/Wablas, outbox, konten QR e-ticket) |

---

## 🎨 Mockup UI

Mockup HTML statis di [`mockup/`](mockup/) — panduan visual sebelum dikode:

| File | Isi |
|------|-----|
| [`mockup/index.html`](mockup/index.html) | Landing — cari party & sofa |
| [`mockup/event.html`](mockup/event.html) | Halaman event — peta sofa interaktif |
| [`mockup/ticket.html`](mockup/ticket.html) | E-ticket — QR + booking code |
| [`mockup/admin.html`](mockup/admin.html) | Host dashboard |

---

## 🗺️ Roadmap

Urutan pengerjaan yang disarankan (dari desain yang sudah matang di `docs/`):

1. **Landing publik + daftar event** — ganti `apps/app/page.tsx` (masih starter Next.js).
2. **Peta sofa interaktif publik** — ambil data dari `docs/02-database.md` §B.5.1
   (query seat map ter-mask), render seperti `mockup/event.html`.
3. **Hold 15 menit + checkout** — endpoint `/api/v1/bookings/hold` dengan atomic
   SQL dari `docs/03-concurrency-api.md` §C.2; DP vs full; mode Secret.
4. **Payment gateway** — Midtrans primary + Xendit fallback, webhook idempotent
   (`docs/05-integrations.md` §E.1, spek di §C.4).
5. **WhatsApp e-ticket engine** — isi antrian `wa_outbox`, adapter Fonnte/Wablas,
   kirim QR e-pass (`docs/05-integrations.md` §E.2).
6. **Cron lock 15 menit** — worker pelepas slot `locked` kedaluwarsa
   (`docs/03-concurrency-api.md` §C.3).
7. **Autentikasi admin panel** — login yang proper sebelum production.

---

## 🤝 Kontribusi

1. `make setup` lalu `make up` (lihat [Memulai](#-memulai-tutorial-lengkap)).
2. Buat branch, kerjakan sesuai dokumen terkait di `docs/`.
3. **Jangan lupa** — sebelum menyentuh Prisma/Next.js, baca
   [`apps/AGENTS.md`](apps/AGENTS.md) (versi di repo ini punya breaking changes).
4. Run `make lint` sebelum commit.

---

*Dibuat dengan ❤️ untuk para host party & kru yang bosan dengan daftar WhatsApp.*
