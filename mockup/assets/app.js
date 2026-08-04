/* =============================================================================
   PTPT PARTY — static mockup interactions
   Simulates: hold (15-min lock), countdown, DP/Full, secret mode,
   gateway payment, e-ticket, and "realtime" activity from other users.
   Reference: docs/01-PRD.md (A.2.1) + docs/03-concurrency-api.md (C.2.2)
   ============================================================================= */

'use strict';

/* --- Shared helpers -------------------------------------------------------- */
const $ = (sel, root) => (root || document).querySelector(sel);
const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

const fmtIDR = (n) => 'Rp ' + n.toLocaleString('id-ID');

const pad = (n) => String(n).padStart(2, '0');
const fmtCountdown = (sec) => `${pad(Math.floor(sec / 60))}:${pad(sec % 60)}`;

function toast(msg, kind = 'ok') {
  const wrap = $('#toast-wrap');
  if (!wrap) return;
  const el = document.createElement('div');
  el.className = `toast toast--${kind}`;
  el.innerHTML = `<i data-lucide="info"></i><span>${msg}</span>`;
  wrap.appendChild(el);
  if (window.lucide) lucide.createIcons({ attrs: { width: 16, height: 16 } }, el);
  setTimeout(() => {
    el.style.transition = 'opacity .3s, transform .3s';
    el.style.opacity = '0';
    el.style.transform = 'translateY(-10px)';
    setTimeout(() => el.remove(), 320);
  }, 3400);
}

function genCode() {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let c = '';
  for (let i = 0; i < 6; i++) c += chars[Math.floor(Math.random() * chars.length)];
  return 'PTPT-' + c;
}

/* --- Mock data (mirrors docs: PARTY BANDUNG example) ----------------------- */
const EVENT = {
  id: 'evt_01',
  title: 'PARTY BANDUNG',
  venue: 'Brotherhood Bunker',
  date: 'Tue, Aug 04, 2026',
  time: '21.00 WIB',
  price: 175000,
  minDp: 100000,
  inclusions: ['2 Bottle + Mixer', 'Free Flow Mineral'],
};

const SEED = [
  { sofa: 'SOFA 1', seats: 10, booked: { 1: { name: 'Fajar', secret: false }, 6: { name: 'Rina', secret: true } } },
  { sofa: 'SOFA 2', seats: 8,  booked: { 3: { name: 'Bagas', secret: false }, 7: { name: 'Mega', secret: false } } },
  { sofa: 'SOFA 3 VIP', seats: 12, vip: true, booked: { 2: { name: 'Alif', secret: true }, 5: { name: 'Sari', secret: false }, 9: { name: 'Tono', secret: false } } },
];

const NAMES = ['Dewi', 'Raka', 'Intan', 'Bayu', 'Putri', 'Arga', 'Nadia', 'Yoga', 'Citra', 'Fauzan', 'Alya', 'Dimas', 'Salsa', 'Rizky'];
const WA_NUMS = ['62812345' + String(1000 + Math.floor(Math.random() * 8999))];

/* --- App state ------------------------------------------------------------- */
const state = {
  selectedSeat: null,        // seat object currently in the bottom sheet
  holds: new Map(),          // seatId -> { code, seconds, timer }
  myHold: null,              // the hold created by THIS user (persists if sheet closed)
  activityTimer: null,
};

/* --- Seat map builder ------------------------------------------------------ */
function buildSeats() {
  const mapEl = $('#seatmap');
  if (!mapEl) return;

  SEED.forEach((grp) => {
    const sofa = document.createElement('section');
    sofa.className = 'sofa' + (grp.vip ? ' sofa--vip' : '');

    const head = document.createElement('div');
    head.className = 'sofa__head';
    head.innerHTML = `<span class="sofa__name">${grp.sofa}</span>
      <span class="sofa__count"><span class="sofa-filled">0</span>/${grp.seats} seats</span>`;
    sofa.appendChild(head);

    const grid = document.createElement('div');
    grid.className = `seat-grid seat-grid--${grp.seats}`;

    for (let i = 1; i <= grp.seats; i++) {
      const s = {
        sofa: grp.sofa,
        n: i,
        id: grp.sofa + '-' + i,
        status: 'available',
        name: null,
        secret: false,
        lockedUntil: null,
      };
      if (grp.booked && grp.booked[i]) {
        s.status = grp.booked[i].secret ? 'secret' : 'booked';
        s.name = grp.booked[i].name;
        s.secret = grp.booked[i].secret;
      }
      const btn = document.createElement('button');
      btn.className = 'seat seat--' + s.status;
      btn.dataset.id = s.id;
      btn.setAttribute('aria-label', `${grp.sofa} seat ${i}`);
      btn.innerHTML = renderSeatInner(s);
      btn.addEventListener('click', () => onSeatTap(s, btn));
      s.el = btn;
      btn._seat = s;
      grid.appendChild(btn);
    }
    sofa.appendChild(grid);
    mapEl.appendChild(sofa);
  });
}

function renderSeatInner(s) {
  if (s.status === 'booked') {
    return `<span class="inner"><span class="num">${s.n}</span><span class="name">${s.name}</span></span>`;
  }
  if (s.status === 'secret') {
    return `<span class="inner"><span class="num">${s.n}</span><i data-lucide="eye-off" class="spy"></i></span>`;
  }
  if (s.status === 'locked') {
    return `<span class="inner"><span class="num">${s.n}</span><span class="cd">15:00</span></span>`;
  }
  return `<span class="inner"><span class="num">${s.n}</span></span>`;
}

/* --- State transitions (mirrors docs slot lifecycle) ----------------------- */
function setSeatStatus(s, status, opts = {}) {
  s.status = status;
  if (status === 'available') { s.name = null; s.secret = false; s.lockedUntil = null; }
  if (status === 'booked' || status === 'secret') {
    s.name = opts.name || s.name;
    s.secret = status === 'secret';
    s.lockedUntil = null;
  }
  const el = s.el;
  el.className = 'seat seat--' + status;
  if (state.selectedSeat && state.selectedSeat.id === s.id) el.classList.add('seat--selected');
  el.innerHTML = renderSeatInner(s);
  if (window.lucide) lucide.createIcons({ attrs: { width: 13, height: 13 } }, el);
  refreshOccupancy();
}

/* --- Occupancy bar + legend + bottom bar ----------------------------------- */
function countByStatus() {
  const counts = { available: 0, locked: 0, booked: 0, secret: 0 };
  $$('.seat', $('#seatmap')).forEach((el) => {
    const st = el._seat.status;
    counts[st] = (counts[st] || 0) + 1;
  });
  return counts;
}

function refreshOccupancy() {
  const counts = countByStatus();
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const filled = counts.booked + counts.secret + counts.locked;

  $$('#seatmap .sofa').forEach((sofa) => {
    const f = $$('.seat', sofa).filter((el) => el._seat.status !== 'available').length;
    const tag = $('.sofa-filled', sofa);
    if (tag) tag.textContent = f;
  });

  const bar = $('#occ-fill');
  if (bar) bar.style.width = total ? (filled / total) * 100 + '%' : '0%';
  const txt = $('#occ-text');
  if (txt) txt.textContent = `${filled}/${total} seats filled`;

  const bottomPrice = $('#bottom-price');
  if (bottomPrice) bottomPrice.textContent = state.selectedSeat ? fmtIDR(EVENT.price) : '—';

  const bottomHint = $('#bottom-hint');
  const bottomCta = $('#bottom-cta');
  if (bottomHint && bottomCta) {
    if (state.selectedSeat) {
      bottomHint.textContent = `Selected: ${state.selectedSeat.sofa} · Seat ${String(state.selectedSeat.n).padStart(2, '0')}`;
      bottomCta.style.display = '';
    } else {
      bottomHint.textContent = 'Pick a seat to continue';
      bottomCta.style.display = '';
    }
  }
}

/* --- Bottom sheet ----------------------------------------------------------- */
const sheet = $('#sheet');
const scrim = $('#sheet-scrim');

function openSheet(seat) {
  state.selectedSeat = seat;
  $$('.seat').forEach((el) => {
    if (el._seat.id === seat.id) el.classList.add('seat--selected');
    else el.classList.remove('seat--selected');
  });

  $('#sheet-seat').textContent = `${seat.sofa} · Seat ${String(seat.n).padStart(2, '0')}`;
  $('#sheet-price-full').textContent = fmtIDR(EVENT.price);
  $('#sheet-price-dp').textContent = fmtIDR(EVENT.minDp);
  $('.pay-option[data-type="dp"] .amt').textContent = fmtIDR(EVENT.minDp);
  $('.pay-option[data-type="full"] .amt').textContent = fmtIDR(EVENT.price);
  $('#name-input').value = '';
  $('#wa-input').value = '';
  $('#secret-toggle').checked = false;
  $('#preview-chip').classList.remove('on');
  setPayType('dp');
  $('#sheet').classList.add('open');
  $('#sheet-scrim').classList.add('open');
  refreshOccupancy();
}

function closeSheet() {
  $('#sheet').classList.remove('open');
  $('#sheet-scrim').classList.remove('open');
  $$('.seat').forEach((el) => el.classList.remove('seat--selected'));
  // Keep myHold reachable via the bottom bar even when the sheet closes
  if (!state.myHold || state.myHold.seat.status !== 'locked') {
    state.selectedSeat = null;
    refreshOccupancy();
  }
}

/* Reopens the "payment pending" view for the current user's active hold */
function openPaidView() {
  const hold = state.myHold;
  if (!hold || hold.seat.status !== 'locked') return false;
  state.selectedSeat = hold.seat;
  $$('.seat').forEach((el) => el.classList.toggle('seat--selected', el._seat.id === hold.seat.id));
  $('#sheet-form').style.display = 'none';
  $('#sheet-paid').style.display = 'block';
  $('#hold-code').textContent = hold.code;
  $('#hold-seat').textContent = `${hold.seat.sofa} · Seat ${String(hold.seat.n).padStart(2, '0')}`;
  $('#hold-total').textContent = hold.amountText;
  $('#sheet').classList.add('open');
  $('#sheet-scrim').classList.add('open');
  return true;
}

function setPayType(type) {
  $$('.pay-option').forEach((el) => el.classList.toggle('sel', el.dataset.type === type));
}

function onSeatTap(s, el) {
  if (s.status === 'available') openSheet(s);
  else if (s.status === 'locked') {
    if (state.myHold && state.myHold.seat.id === s.id) { openPaidView(); return; }
    el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
    toast('Slot is locked by someone — hold expires soon', 'warn');
  } else {
    el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
    toast('This seat is already booked', 'danger');
  }
}

/* --- Hold flow (docs C.2.2) -------------------------------------------------- */
function submitHold(ev) {
  if (ev) ev.preventDefault();
  const seat = state.selectedSeat;
  const name = $('#name-input').value.trim();
  const wa = $('#wa-input').value.trim();
  if (name.length < 2) return toast('Nama lengkap wajib diisi (min. 2 huruf)', 'warn');
  if (!/^\+?[1-9][0-9]{8,14}$/.test(wa.replace(/\s/g, '')))
    return toast('No. WhatsApp tidak valid (contoh: +6281234567890)', 'warn');

  const btn = $('#hold-submit');
  btn.disabled = true;
  btn.textContent = 'Memproses…';

  // Simulated latency for the atomic UPDATE guard (POST /bookings/hold)
  setTimeout(() => {
    // 409 conflict path — seat got taken meanwhile (live simulation)
    if (seat.status !== 'available') {
      btn.disabled = false;
      btn.textContent = '🔒 Kunci Kursi (15 menit)';
      closeSheet();
      toast(`409 Conflict — ${seat.sofa} Seat ${seat.n} just got taken`, 'danger');
      return;
    }

    // 201 Created
    const payType = $('.pay-option.sel').dataset.type;
    setSeatStatus(seat, 'locked');
    seat.lockedUntil = Date.now() + 15 * 60 * 1000;
    const hold = { code: genCode(), seconds: 15 * 60, seat, name, wa, payType, secret: $('#secret-toggle').checked, amountText: fmtIDR(payType === 'dp' ? EVENT.minDp : EVENT.price) };
    state.holds.set(seat.id, hold);
    state.myHold = hold;

    // Switch sheet into "payment pending" view
    $('#sheet-form').style.display = 'none';
    $('#sheet-paid').style.display = 'block';
    $('#hold-code').textContent = hold.code;
    $('#hold-seat').textContent = `${seat.sofa} · Seat ${String(seat.n).padStart(2, '0')}`;
    $('#hold-total').textContent = fmtIDR(payType === 'dp' ? EVENT.minDp : EVENT.price);
    $('#bottom-cta').style.display = 'none';
    $('#bottom-hint').textContent = `🔒 ${seat.sofa} · Seat ${String(seat.n).padStart(2, '0')} locked for you`;
    $('#bottom-hint').className = 'hint locked';

    btn.disabled = false;
    btn.textContent = '🔒 Kunci Kursi (15 menit)';
    startCountdown(hold);
    toast(`201 Created — ${seat.sofa} · Seat ${seat.n} locked (15 menit)`, 'ok');
  }, 700);
}

function startCountdown(hold) {
  const cdEl = $('#hold-cd');
  cdEl.textContent = fmtCountdown(hold.seconds);

  const tick = () => {
    const s = hold.seat;
    const cd = s.el && s.el.querySelector('.cd');
    if (cd && s.status === 'locked') cd.textContent = fmtCountdown(hold.seconds);

    if (s.status === 'locked' && hold.seconds <= 60) s.el.classList.add('hot');

    if (hold.seconds <= 0) {
      clearInterval(hold.timer);
      state.holds.delete(s.id);
      if (state.myHold && state.myHold.seat.id === s.id) state.myHold = null;
      if (s.status === 'locked') {
        setSeatStatus(s, 'available');
        toast(`Hold expired — ${s.sofa} Seat ${s.n} released back to available`, 'warn');
      }
      // Reset sheet if it was showing this hold
      if (state.selectedSeat && state.selectedSeat.id === s.id) resetSheetToForm();
      return;
    }
    hold.seconds--;
    cdEl.textContent = fmtCountdown(hold.seconds);
  };
  hold.timer = setInterval(tick, 1000);
}

function resetSheetToForm() {
  $('#sheet-form').style.display = '';
  $('#sheet-paid').style.display = 'none';
  $('#bottom-hint').className = 'hint';
  $('#bottom-cta').style.display = '';
  if (state.selectedSeat) closeSheet();
  else refreshOccupancy();
}

/* --- Payment gateway (docs E.1) -------------------------------------------- */
function openPayment() {
  const hold = state.holds.get(state.selectedSeat.id);
  if (!hold) return;
  $('#pay-modal').classList.add('open');
  selectPayMethod('qris');
}

function selectPayMethod(m) {
  $$('.pay-pill').forEach((el) => el.classList.toggle('sel', el.dataset.method === m));
  const hold = state.holds.get(state.selectedSeat.id);
  const code = hold ? hold.code.replace('PTPT-', '') : '888899001122';
  if (m === 'qris') {
    $('#mock-target').innerHTML =
      '<div style="text-align:center"><div style="font-size:12px;color:var(--text-muted);margin-bottom:6px">QRIS · scan to pay</div>' +
      '<div style="width:132px;height:132px;margin:0 auto 10px;background:repeating-linear-gradient(45deg,#0f172a 0 8px,#1e293b 8px 16px);border:1px solid var(--border);border-radius:12px;display:flex;align-items:center;justify-content:center;font-family:var(--font-mono);font-size:10px;color:var(--text-muted)">QR CODE<br/>MOCK</div></div>' +
      '<div class="mock-va"><span>IDR ' + hold.amountText + '</span></div>';
  } else {
    $('#mock-target').innerHTML =
      '<div class="mock-va"><span>BCA Virtual Account</span><span class="copy" data-copy>Copy</span></div>' +
      '<div class="mock-va" style="font-size:18px;font-weight:700;color:var(--accent-cyan)">7840239' + code.slice(0, 4) + '</div>' +
      '<div style="font-size:11px;color:var(--text-muted);margin-top:4px">a/n PTPT PARTY · Nominal ' + hold.amountText + '</div>';
  }
  $$('#mock-target [data-copy]').forEach((el) => el.addEventListener('click', () => toast('Nomor VA disalin', 'ok')));
}

function simulatePaid() {
  const hold = state.holds.get(state.selectedSeat ? state.selectedSeat.id : null);
  if (!hold) {
    $('#pay-modal').classList.remove('open');
    toast('Hold sudah expired — slot direlease, silakan kunci ulang', 'warn');
    return;
  }
  const btn = $('#sim-paid');
  btn.disabled = true;
  btn.textContent = 'Menunggu webhook…';

  setTimeout(() => {
    btn.disabled = false;
    btn.textContent = 'Saya sudah bayar ✓ (simulasi webhook)';
    $('#pay-modal').classList.remove('open');

    // Webhook settles → booking confirmed → slot BOOKED/SECRET (docs C.5.2)
    clearInterval(hold.timer);
    state.holds.delete(hold.seat.id);
    const isSecret = hold.secret;
    setSeatStatus(hold.seat, isSecret ? 'secret' : 'booked', { name: hold.name });

    // Hide paid view, show ticket
    $('#sheet-paid').style.display = 'none';
    $('#sheet-form').style.display = 'none';
    fillTicket(hold);
    $('#ticket-modal').classList.add('open');
    toast('E-ticket dikirim ke WhatsApp ✓', 'ok');
    refreshOccupancy();
  }, 1200);
}

function fillTicket(hold) {
  $('#tk-code').textContent = hold.code;
  $('#tk-slot').textContent = `${hold.seat.sofa} · Seat ${String(hold.seat.n).padStart(2, '0')}`;
  $('#tk-event').textContent = EVENT.title;
  $('#tk-venue').textContent = EVENT.venue + ' · ' + EVENT.date;
  $('#tk-name').textContent = hold.secret ? 'Secret ✅' : hold.name;
  $('#tk-paid').textContent = hold.amountText;
  $('#tk-wa').textContent = hold.wa.replace(/^\+?62/, '0');
  $('#tk-type').textContent = hold.payType === 'dp' ? 'MIN DP' : 'FULL';

  // Deep-link into the full-page e-ticket so the flow connects end-to-end
  const slot = `${hold.seat.sofa} · Seat ${String(hold.seat.n).padStart(2, '0')}`;
  const params = new URLSearchParams({
    code: hold.code, event: EVENT.title, venue: EVENT.venue,
    date: EVENT.date, time: EVENT.time, event_id: EVENT.id,
    seat: slot, name: hold.name, wa: hold.wa, type: hold.payType,
    paid: hold.payType === 'dp' ? EVENT.minDp : EVENT.price,
    method: 'QRIS', secret: hold.secret ? '1' : '0',
  });
  const link = $('#ticket-full-link');
  if (link) link.href = 'ticket.html?' + params.toString();
}

/* --- Live activity simulation (docs F2 realtime) ---------------------------- */
function startLiveSim() {
  if (state.activityTimer) return;
  state.activityTimer = setInterval(() => {
    const avail = $$('.seat').map((el) => el._seat).filter((s) => s.status === 'available');
    if (!avail.length) return;
    const target = avail[Math.floor(Math.random() * avail.length)];
    const name = NAMES[Math.floor(Math.random() * NAMES.length)];
    const isSecret = Math.random() < 0.3;

    // another user holds it…
    setSeatStatus(target, 'locked');
    setTimeout(() => {
      // …then pays (webhook) → booked/secret
      if (target.status === 'locked') {
        setSeatStatus(target, isSecret ? 'secret' : 'booked', { name });
        toast(`Realtime · ${target.sofa} Seat ${target.n} booked by ${isSecret ? 'Secret ✅' : name}`, 'ok');
      }
    }, 9000);
  }, 7000);
}

/* --- Admin dashboard (docs A.2.2 / F10) ------------------------------------- */
function initAdmin() {
  const rows = $$('#bgtbl tbody tr');
  const refresh = () => {
    let collected = 0, pending = 0;
    rows.forEach((r) => {
      const st = r.dataset.status;
      const amt = parseInt(r.dataset.amt, 10);
      if (st === 'paid') collected += amt;
      if (st === 'dp') pending += amt;
    });
    $('#kpi-collected').textContent = fmtIDR(collected);
    $('#kpi-pending').textContent = fmtIDR(pending);
    $('#kpi-booked').textContent = rows.filter((r) => r.dataset.status === 'paid').length;
    $('#kpi-holds').textContent = rows.filter((r) => r.dataset.status === 'hold').length;
    const bar = $('#occ-fill-admin');
    if (bar) bar.style.width = (rows.filter((r) => r.dataset.status !== 'hold').length / rows.length) * 100 + '%';
  };
  refresh();

  $$('#bgtbl .act-settle').forEach((btn) => {
    btn.addEventListener('click', () => {
      const row = btn.closest('tr');
      row.dataset.status = 'paid';
      const st = $('.status', row);
      st.className = 'status status--paid';
      st.textContent = 'PAID';
      toast('Booking dibayar & slot dikunci ✓', 'ok');
      refresh();
    });
  });
  $$('#bgtbl .act-cancel').forEach((btn) => {
    btn.addEventListener('click', () => {
      const row = btn.closest('tr');
      row.remove();
      toast('Slot direlease kembali ke available', 'warn');
      refresh();
    });
  });
}

/* --- E-ticket page (ticket.html) — docs A.2.1 step 9 / E.2.6 / E.2.7 ---------- *
 *  Renders the standalone e-pass the guest receives after payment. Supports
 *  deep-linking via query params (?code=&name=&seat=&type=&paid=&wa=&method=
 *  &secret=) so event.html's ticket modal can hand off to a full-page ticket,
 *  and falls back to a demo record otherwise. Includes a venue gate-scan
 *  simulator that mimics what the door scanner returns when validating the
 *  signed qr_code_token (verify signature + booking confirmed → "valid").
 * --------------------------------------------------------------------------- */

/* Deterministic pseudo-random so a given bookingCode always renders the SAME
   QR pattern (mirrors an offline-verifiable signed token — same input, same
   output). Pure CSS grid; no external QR library needed for a static mockup. */
function seededRand(seedStr) {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) { h ^= seedStr.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/* Build a 21x21 "QR" matrix with 3 finder squares + random data modules,
   deterministic per token. Marks finder cells with .f for accent corners. */
function renderTicketQR(el, token) {
  if (!el) return;
  const N = 21;
  const rng = seededRand(token);
  const inFinder = (r, c) => (r < 7 && c < 7) || (r < 7 && c >= N - 7) || (r >= N - 7 && c < 7);
  const finderOn = (r, c) => {
    const lr6 = r < 7 ? r : r - (N - 7);
    const lc6 = c < 7 ? c : c - (N - 7);
    if (lr6 === 0 || lr6 === 6 || lc6 === 0 || lc6 === 6) return true;
    if (lr6 >= 2 && lr6 <= 4 && lc6 >= 2 && lc6 <= 4) return true;
    return false;
  };
  let html = '';
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      let on, cls = '';
      if (inFinder(r, c)) { on = finderOn(r, c); cls = 'f'; }
      else { on = rng() > 0.5; }
      html += `<i class="${on ? cls : 'off'}"></i>`;
    }
  }
  el.innerHTML = html;
}

/* Signed-token mock (docs E.2.6 signToken): HMAC-style truncated digest.
   Not real crypto — just a deterministic stand-in for the mockup. */
function mockQrToken(code, eventId, slotLabel) {
  const data = `${code}.${eventId}.${slotLabel}`;
  let h = 5381;
  for (let i = 0; i < data.length; i++) h = ((h << 5) + h + data.charCodeAt(i)) >>> 0;
  const sig = h.toString(16).padStart(8, '0').slice(0, 24);
  return `${data}.${sig}`;
}

/* Demo ticket record (matches the EVENT used across the app) */
const DEMO_TICKET = {
  code: 'PTPT-8F3KQ2', event: '🎧 PARTY BANDUNG', venue: 'Brotherhood Bunker',
  date: 'Tue, Aug 04, 2026', time: '21.00 WIB', eventId: 'evt_01',
  slot: 'SOFA 1 · Seat 03', seatNum: '03', name: 'Rina', wa: '6281234567890',
  type: 'dp', paid: 100000, method: 'QRIS', paidAt: '04 Aug 2026 · 20:42',
  secret: true, inclusions: ['2 Bottle + Mixer', 'Free Flow Mineral'],
};

function parseTicketParams() {
  const p = new URLSearchParams(location.search);
  const code = p.get('code');
  if (!code) return null;
  const paid = parseInt(p.get('paid') || '0', 10);
  return {
    code,
    event: p.get('event') || DEMO_TICKET.event,
    venue: p.get('venue') || DEMO_TICKET.venue,
    date: p.get('date') || DEMO_TICKET.date,
    time: p.get('time') || DEMO_TICKET.time,
    eventId: p.get('event_id') || DEMO_TICKET.eventId,
    slot: p.get('seat') || DEMO_TICKET.slot,
    seatNum: (p.get('seat') || DEMO_TICKET.slot).replace(/^.*Seat\s*/i, '').trim() || DEMO_TICKET.seatNum,
    name: p.get('name') || DEMO_TICKET.name,
    wa: p.get('wa') || DEMO_TICKET.wa,
    type: p.get('type') || 'dp',
    paid: paid > 0 ? paid : DEMO_TICKET.paid,
    method: p.get('method') || DEMO_TICKET.method,
    paidAt: p.get('paid_at') || DEMO_TICKET.paidAt,
    secret: p.get('secret') === '1' || p.get('secret') === 'true',
    inclusions: DEMO_TICKET.inclusions,
  };
}

function fmtWaDisplay(num) {
  let n = num.replace(/^\+?62/, '0');
  if (n.startsWith('0')) n = n.slice(1);
  return '0' + n.replace(/(\d{3,4})(\d{3,4})(\d{2,})/, '$1 $2 $3').trim();
}

function gateLog(msg) {
  const ul = $('#gate-log');
  if (!ul) return;
  const t = new Date().toLocaleTimeString('id-ID', { hour12: false });
  const li = document.createElement('li');
  li.innerHTML = `<span class="t mono">${t}</span><span>${msg}</span>`;
  ul.prepend(li);
  while (ul.children.length > 5) ul.removeChild(ul.lastChild);
}

function initTicketPage() {
  const tk = parseTicketParams() || DEMO_TICKET;

  // hydrate fields
  $('#tk-event').textContent = tk.event;
  $('#tk-venue').textContent = tk.venue;
  $('#tk-date').textContent = tk.date;
  $('#tk-time').textContent = tk.time;
  $('#tk-code').textContent = tk.code;
  $('#tk-slot').textContent = tk.slot;
  $('#tk-seatnum').textContent = String(tk.seatNum).padStart(2, '0');
  $('#tk-name').textContent = tk.secret ? 'Secret ✅' : tk.name;
  $('#tk-wa').textContent = fmtWaDisplay(tk.wa);
  $('#tk-type').textContent = tk.type === 'dp' ? 'MIN DP' : 'FULL';
  $('#tk-paid').textContent = fmtIDR(tk.paid);
  $('#tk-paidat').textContent = tk.paidAt;
  $('#tk-method').textContent = tk.method;
  $('#tk-paystatus').textContent = 'LUNAS';

  // inclusions
  const inc = $('#tk-inclusions');
  const icons = ['bottle', 'droplets', 'wine', 'glass-water'];
  inc.innerHTML = tk.inclusions.map((txt, i) =>
    `<li><i data-lucide="${icons[i % icons.length]}" width="13" height="13"></i> ${txt}</li>`).join('');

  // QR + signed token
  const token = mockQrToken(tk.code, tk.eventId, tk.slot);
  $('#tk-token').textContent = 'qr_token: ' + token;
  $('#tk-qr').setAttribute('title', token);
  renderTicketQR($('#tk-qr'), token);

  // status banner
  const banner = $('#tk-status-banner');
  banner.classList.add('tk-status--pending');
  $('#tk-status-title').textContent = 'Tiket Siap · Pending Check-in';
  $('#tk-status-sub').textContent = 'Tunjukkan QR e-pass ini ke petugas gerbang untuk approval masuk venue.';
  $('#tb-status').textContent = 'PENDING CHECK-IN';

  // resend WA (docs E.2.7 — ticket remains available in-app)
  $('#tk-resend').addEventListener('click', () => {
    toast(`E-ticket dikirim ulang ke WhatsApp ${fmtWaDisplay(tk.wa)}`, 'ok');
    gateLog('E-ticket dikirim ulang ke WhatsApp');
  });
  $('#tk-saveqr').addEventListener('click', () => {
    toast('QR e-pass disimpan ke galeri (simulasi)', 'ok');
  });

  // --- Gate scan simulator (docs E.2.7) ---
  const panel = $('#gate-panel');
  const idle = $('.gate__idle', panel);
  const result = $('#gate-result', panel);

  $('#gate-scan').addEventListener('click', () => {
    $('#gate-scan').style.display = 'none';
    panel.classList.add('gate__scanning');
    const line = document.createElement('div');
    line.className = 'gate__scanline';
    panel.appendChild(line);
    gateLog('Memindai QR e-pass…');

    setTimeout(() => {
      line.remove();
      panel.classList.remove('gate__scanning');
      idle.style.display = 'none';
      result.style.display = 'block';

      // docs E.2.7: verify token signature + bookings.status='confirmed' → valid
      result.innerHTML =
        `<div class="gate__verdict gate__verdict--ok"><i data-lucide="circle-check-big"></i> VALID · APPROVED FOR ENTRY</div>` +
        `<div class="gate__detail">` +
          `<div class="drow"><span>Booking Code</span><b>${tk.code}</b></div>` +
          `<div class="drow"><span>Guest</span><b>${tk.secret ? 'Secret ✅' : tk.name}</b></div>` +
          `<div class="drow"><span>Seat</span><b>${tk.slot}</b></div>` +
          `<div class="drow"><span>Pembayaran</span><b>${tk.type === 'dp' ? 'MIN DP' : 'FULL'} · ${fmtIDR(tk.paid)}</b></div>` +
          `<div class="drow"><span>Token</span><b>✓ verified</b></div>` +
          `<div class="drow"><span>Check-in</span><b>${new Date().toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })}</b></div>` +
        `</div>`;

      banner.classList.remove('tk-status--pending');
      banner.classList.add('tk-status--used');
      $('#tk-status-title').textContent = 'Checked-in ✓ · Tiket Sudah Dipakai';
      $('#tk-status-sub').textContent = 'QR e-pass divalidasi di gerbang. Tiket ditandai sudah masuk.';
      $('#tb-status').textContent = 'CHECKED-IN';

      $('#gate-reset').style.display = '';
      if (window.lucide) lucide.createIcons({ attrs: { width: 26, height: 26 } }, result);
      gateLog('✓ Token valid · booking confirmed · guest checked-in');
      toast('Scan berhasil — tiket valid, silakan masuk ✓', 'ok');
    }, 1300);
  });

  $('#gate-reset').addEventListener('click', () => {
    result.style.display = 'none';
    result.innerHTML = '';
    idle.style.display = '';
    $('#gate-scan').style.display = '';
    $('#gate-reset').style.display = 'none';
    banner.classList.remove('tk-status--used');
    banner.classList.add('tk-status--pending');
    $('#tk-status-title').textContent = 'Tiket Siap · Pending Check-in';
    $('#tk-status-sub').textContent = 'Tunjukkan QR e-pass ini ke petugas gerbang untuk approval masuk venue.';
    $('#tb-status').textContent = 'PENDING CHECK-IN';
    gateLog('Scan direset — siap scan ulang');
  });
}




/* --- Boot ------------------------------------------------------------------ */
document.addEventListener('DOMContentLoaded', () => {
  buildSeats();
  refreshOccupancy();

  // Event page wiring
  if ($('#hold-form')) {
    $('#hold-form').addEventListener('submit', submitHold);
    $('#secret-toggle').addEventListener('change', (e) => {
      $('#preview-chip').classList.toggle('on', e.target.checked);
    });
    $$('.pay-option').forEach((el) => el.addEventListener('click', () => setPayType(el.dataset.type)));
    $('#open-payment').addEventListener('click', openPayment);
    $('#sim-paid').addEventListener('click', simulatePaid);
    $('#pay-modal-close').addEventListener('click', () => $('#pay-modal').classList.remove('open'));
    $('#ticket-modal-close').addEventListener('click', () => {
      $('#ticket-modal').classList.remove('open');
      $('#sheet').classList.remove('open');
      $('#sheet-scrim').classList.remove('open');
      $('#sheet-form').style.display = '';
      $('#sheet-paid').style.display = 'none';
      $$('.seat').forEach((el) => el.classList.remove('seat--selected'));
      state.selectedSeat = null;
      state.myHold = null;   // flow complete — e-ticket delivered
      refreshOccupancy();
    });
    $('#bottom-cta').addEventListener('click', () => {
      // Resume payment for an active hold, else prompt seat selection
      if (!openPaidView()) {
        document.querySelector('#seatmap').scrollIntoView({ behavior: 'smooth' });
      }
    });
    $$('.pay-pill').forEach((el) => el.addEventListener('click', () => selectPayMethod(el.dataset.method)));
    if (scrim) scrim.addEventListener('click', () => closeSheet());
    startLiveSim();
  }

  // Admin page wiring
  if ($('#bgtbl')) initAdmin();

  // E-ticket page wiring
  if ($('#eticket')) initTicketPage();

  if (window.lucide) lucide.createIcons();
});

