# STYLEHUB

Ilhom (inspiration) platformasi: rasmlarni topish, yoqtirish, saqlash va o'z kolleksiyalaringizga (board) tartiblash. Interfeys ingliz tilida.

## Ishga tushirish

Node.js 18+ kerak.

```bash
cd stylehub
npm install
npm run dev            # http://localhost:5190
```

| Buyruq | Vazifasi |
|--------|----------|
| `npm run dev` | Development server (port 5190, band bo'lsa xato beradi) |
| `npm run build` | Production build (`dist/` papkasi) |
| `npm run preview` | Build qilingan versiyani 5190-portda ko'rish |
| `npm run check:images` | Barcha rasm URL'lari HTTP 200 qaytarishini tekshirish (internet kerak, bir necha daqiqa) |

## Texnologiyalar

React 18, Vite, Tailwind CSS v3 (`darkMode: 'class'`), React Router (`HashRouter`, istalgan statik hostingda ishlaydi), lucide-react, @fontsource (Cormorant Garamond, Manrope).

## Tuzilma

```
scripts/check-images.mjs   rasm URL tekshiruvi
src/
  components/              layout, gallery, preview, boards, profile, search, ui
  pages/                   Home, Explore, Category, Search, Collections, BoardDetail, Profile, NotFound
  context/                 store, theme, toast, UI (dialoglar), sahifa joylashuvi
  data/                    rasmlar, kategoriyalar, mualliflar, boshlang'ich ma'lumotlar
  hooks/                   dialog, popover, infinite list, amallar
  lib/                     holat o'tishlari, qidiruv, masonry, URL va saqlash yordamchilari
```

## Saqlash qoidalari

1. Board'dagi har bir rasm "saved" ro'yxatida ham bo'ladi.
2. Board'ga qo'shish rasmni avtomatik saqlaydi.
3. Board'dan olib tashlash rasmni saved'dan o'chirmaydi.
4. Saved'dan olib tashlash rasmni barcha board'lardan chiqaradi (toast'dagi **Undo** qaytaradi).
5. Board o'chirilsa, rasmlari saved'da qoladi.

## Cheklovlar

- Backend yo'q. Ma'lumotlar faqat shu brauzerning `localStorage`'ida (`stylehub:data:v1`, `stylehub:theme:v1`). Boshqa qurilmada ko'rinmaydi.
- "Private board" faqat belgi: ilova bitta foydalanuvchili.
- Mualliflar, izohlar, bildirishnomalar va like sonlari demo ma'lumot. Rasmlar Unsplash'dan (`images.unsplash.com`), demo mualliflar rasmlarning haqiqiy fotograflari emas.
- Rasmlar internetdan yuklanadi; yuklanmasa, o'rnida placeholder chiqadi.


## Server

Hisoblar, kuzatish, chat va admin paneli uchun Node serveri `server/` papkasida. Shartnoma: `API.md`. Node 24 kerak (ichki `node:sqlite` ishlatiladi), ma’lumotlar bazasi — bitta SQLite fayli.

### O’rnatish

```
npm install
```

### Ishlab chiqish (development)

Ikkita terminal kerak:

```
# 1-terminal: API serveri (port 5191)
npm run server

# 2-terminal: veb-ilova (port 5190, /api va /ws ni 5191 ga uzatadi)
npm run dev
```

Brauzerda `http://localhost:5190` ni oching. Server kodi o’zgarganda avtomatik qayta ishga tushishi uchun `npm run dev:server` ishlating. Testlar: `npm run test:server` (vaqtinchalik bazada, haqiqiy bazaga tegmaydi).

### Production

```
npm start
```

Bu `vite build` qiladi va serverni ishga tushiradi: server `dist/` papkasini ham, `/api` va `/ws` ni ham bitta portdan beradi. HTTPS orqasida (reverse proxy) ishlatsangiz `TRUST_PROXY=1` va kerak bo’lsa `COOKIE_SECURE=1` qo’ying.

### Muhit o’zgaruvchilari

| O’zgaruvchi | Ma’nosi | Standart |
|---|---|---|
| `PORT` | Server porti | `5191` |
| `DB_PATH` | SQLite fayl yo’li | `server/data/stylehub.db` |
| `COOKIE_SECURE` | `1` bo’lsa sessiya cookie’si doim `Secure` bo’ladi | o’chiq |
| `TRUST_PROXY` | `1` bo’lsa `X-Forwarded-For/Proto/Host` ishonchli (faqat bitta proxy ortida yoqing) | o’chiq |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD` | Ikkalasi berilsa va admin yo’q bo’lsa, server ishga tushganda admin yaratadi | yo’q |
| `HOST` | Tinglanadigan manzil | `0.0.0.0` |

### Birinchi adminni yaratish

Standart admin yo’q. Terminalda:

```
npm run admin:create -- <username> <parol>
```

Foydalanuvchi bor bo’lsa, admin qilinadi (paroli almashadi, eski sessiyalari tugaydi). Parol shell tarixida qolmasligi uchun uni `ADMIN_PASSWORD` orqali ham berish mumkin: faqat username yozing. Parol 8–72 belgi.

### Zaxira nusxa (backup)

Barcha ma’lumot bitta faylda: `DB_PATH` (standart `server/data/stylehub.db`). Baza WAL rejimida, shuning uchun `-wal` va `-shm` fayllari ham bo’lishi mumkin. Eng xavfsiz yo’l — serverni to’xtatib, `.db` faylini nusxalash. Server ishlab turganda: `sqlite3 stylehub.db ".backup zaxira.db"` yoki `.db`, `.db-wal`, `.db-shm` uchalasini birga nusxalang. Fayl hech qachon git’ga tushmaydi.

### Hosting

Statik hosting (GitHub Pages, Netlify statik va h.k.) yetmaydi. Doimiy ishlaydigan Node jarayoni va doimiy disk (SQLite fayli o’chib ketmasligi uchun) bo’lgan hosting kerak: VPS, Fly.io (volume bilan), Railway/Render (persistent disk bilan).

### Google orqali kirish (ixtiyoriy)

Google bilan kirish faqat `GOOGLE_CLIENT_ID` berilganda yoqiladi; berilmasa, veb-ilovada Google haqida hech narsa ko’rinmaydi. Google Cloud Console’da "OAuth client ID" (turi: Web application) yarating, "Authorized JavaScript origins" ga ilova manzilini qo’shing (masalan `http://localhost:5190`) va id’ni loyiha papkasidagi `.env` fayliga yozing:

```
GOOGLE_CLIENT_ID=123456789-abcdef.apps.googleusercontent.com
```

`npm run server`, `npm run dev:server` va `npm start` bu faylni avtomatik o’qiydi (`node --env-file-if-exists=.env`); fayl bo’lmasa ham xato bermaydi. `.env` git’ga tushmaydi (`.gitignore` da bor). Boshqa o’zgaruvchilarni (`PORT`, `DB_PATH` va h.k.) ham shu faylga yozish mumkin.

Server Google tokenini o’zi tekshiradi (imzo, `iss`, `aud`, `exp`, tasdiqlangan e-pochta); e-pochta va Google `sub` bazada saqlanadi, lekin hech bir API javobida chiqmaydi. Google bilan kirgan akkauntning paroli bo’lmaydi: u parolni "Parolni o’zgartirish" orqali keyin qo’yishi mumkin, akkauntni o’chirish uchun esa o’z username’ini yozib tasdiqlaydi.
