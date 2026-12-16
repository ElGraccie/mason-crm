// Запускається GitHub Actions щоранку: розшифровує базу паролем із секрету MCRM_PASS
// і надсилає ранкову зводку в Telegram-канал, підключений на сайті.
// Нічого з бази не друкується в лог.
const fs = require('fs');
const path = require('path');
const { webcrypto } = require('crypto');
const build = require('./summary.js');

const dir = process.argv[2] || 'db';
const pw = process.env.MCRM_PASS;
const b64d = s => Uint8Array.from(Buffer.from(s, 'base64'));

(async () => {
  if (!pw) { console.log('Секрет MCRM_PASS не додано — пропускаю.'); return; }
  const vault = JSON.parse(fs.readFileSync(path.join(dir, 'vault.json'), 'utf8'));
  const base = await webcrypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
  const key = await webcrypto.subtle.deriveKey({ name: 'PBKDF2', salt: b64d(vault.salt), iterations: 310000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  const enc = JSON.parse(fs.readFileSync(path.join(dir, 'data.enc'), 'utf8'));
  let D;
  try {
    D = JSON.parse(new TextDecoder().decode(await webcrypto.subtle.decrypt({ name: 'AES-GCM', iv: b64d(enc.iv) }, key, b64d(enc.ct))));
  } catch (_) { console.log('Не вдалося розшифрувати: пароль у MCRM_PASS не збігається з паролем сайту.'); process.exitCode = 1; return; }

  if (!D.tg || !D.tg.token || !D.tg.chat) { console.log('Telegram не підключено на сайті.'); return; }
  if (!D.tg.morning) { console.log('Ранкову зводку вимкнено в налаштуваннях сайту.'); return; }

  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Kyiv' }).format(new Date());
  const text = build(D, today);
  if (!text) { console.log('Нічого повідомляти.'); return; }

  const token = String(D.tg.token).trim();
  const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: D.tg.chat, text, parse_mode: 'HTML', disable_web_page_preview: true })
  });
  const j = await r.json().catch(() => ({}));
  if (!j.ok) { console.log('Telegram відповів помилкою:', j.description || r.status); process.exitCode = 1; return; }
  console.log('Зводку надіслано.');
})().catch(e => { console.log('Помилка:', e && e.message); process.exitCode = 1; });
