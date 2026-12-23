/* Gọi Supabase một lần để project gói Free không bị tạm dừng, đồng thời báo lỗi khi không gọi được.
   Dùng địa chỉ và khóa công khai trong assets/config.js, chỉ đọc hàm leaderboard_week. Chạy: node tools/ping_supabase.js */
'use strict';

global.window = {};
require('../assets/config.js');

const cfg = global.window.HANADUL_CONFIG || {};
const url = String(cfg.supabaseUrl || '').trim().replace(/\/+$/, '');
const key = String(cfg.supabaseKey || '').trim();
const TRIES = 3;
const WAIT_MS = Number(process.env.PING_WAIT_MS || 20000);

async function ping() {
  const r = await fetch(url + '/rest/v1/rpc/leaderboard_week', {
    method: 'POST',
    headers: { apikey: key, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ p_ago: 0 }),
    signal: AbortSignal.timeout(30000)
  });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const rows = await r.json();
  if (!Array.isArray(rows)) throw new Error('Kết quả không phải danh sách');
  return rows.length;
}

async function main() {
  if (!url || !key) { console.log('Chưa cấu hình Supabase trong assets/config.js, bỏ qua.'); return; }
  for (let i = 1; i <= TRIES; i++) {
    try {
      console.log('Supabase trả lời, ' + (await ping()) + ' dòng trên bảng xếp hạng tuần này.');
      return;
    } catch (err) {
      const why = (err.cause && err.cause.code) || err.message;
      console.log('Lần ' + i + '/' + TRIES + ' lỗi: ' + why);
      if (i < TRIES) await new Promise((ok) => setTimeout(ok, WAIT_MS));
    }
  }
  console.log('::error::Không gọi được Supabase. Vào Supabase Dashboard xem project hanadul có bị tạm dừng không, nếu có thì bấm Resume project.');
  process.exitCode = 1;
}

main();
