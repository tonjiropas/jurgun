# Jurgun

> หน้าจอและชุดคำถามทั้งหมดเป็นภาษาไทย (เวอร์ชันภาษาอังกฤษเดิมอยู่ที่ git tag `english-v1`)
>
> **เล่นบน Mac (Wi-Fi เดียวกัน):** ติดตั้ง Node.js จาก https://nodejs.org ก่อน แล้วดับเบิลคลิก `เริ่มเกม.command` (ครั้งแรกถ้า Mac เตือน ให้คลิกขวา → Open) เกมจะเปิดในเบราว์เซอร์ กด "สร้างห้อง" แล้วให้เพื่อนสแกน QR โค้ด
>
> หรือใช้เทอร์มินัล: `npm install && npm run build && npm start`

A real-time party bluffing game for phones. Everyone sees a weird-but-true
question with a blank, secretly writes a believable fake answer, then votes on
which answer is the real one.

- **+1000** for finding the truth
- **+500** for every player who falls for your fake

## Run it

Needs Node.js 20 or newer.

```bash
npm install
npm run build
npm start
```

The server prints two addresses:

```
On this computer:   http://localhost:3000
On your Wi-Fi:      http://192.168.x.x:3000
```

Open the Wi-Fi address on your own phone, tap **Create room**, and have friends
on the same Wi-Fi scan the QR code (or open the address and type the 4-digit
code). Everyone, including the host, plays from their own phone.

For development with hot reload, use `npm run dev` instead of build + start.
Use `PORT=4000 npm start` to change the port.

### Try it alone

Open a few browser windows (use private/incognito windows so each one is a
different player), create a room in one and join from the others.

### Automated check

With the server running, `npm run simulate` plays a 3-round game with four bots
and checks joining, duplicate-name rejection, host-only controls, answer
merging, no voting for your own fake, scoring, and reconnecting.

## โหมด "รู้จักเพื่อน" (Know your friends)

Pick it in the lobby. Players take turns being the round's host, in join
order, starting with the room creator: players × turns each (default 3), so
4 players play 12 rounds. Each round shows "Host ตานี้: A" above a numbered
question about A. A types their real answer, everyone else writes a fake that
sounds like A, and a bot adds one more decoy from a list of common answers.
A doesn't vote or score that round. Anyone who writes exactly A's answer gets
+1000 straight away. There are 50 questions. `npm run simulate:friends` plays
a full 12-round game with bots.

## How it works

| Piece | File |
| --- | --- |
| Custom Node server: Next.js + Socket.IO on one port | `server.ts` |
| Game rules, rooms, timers, scoring (no networking) | `lib/game.ts` |
| Question decks | `lib/decks.ts` |
| Whole client UI (home, lobby, answer, vote, reveal, scores) | `app/Jurgun.tsx` |
| Bot test | `scripts/simulate.ts` |

The server is the source of truth. After every change it sends each player a
personalised view of the room, so nobody's browser ever sees other players'
fakes before voting, or the real answer before the reveal.

Rules worth knowing:

- 2 to 12 players. 90 s to write a fake, 45 s to vote; rounds move on early
  once everyone is done, and the host can skip ahead.
- Submitting the real answer as your "fake" is rejected (with common
  alternative spellings).
- Identical fakes are merged into one option and both authors score.
- Refreshing or losing signal is fine: your player id lives in
  `localStorage`, and you rejoin your seat automatically. If the host drops,
  hosting passes to another player.
- Rooms live in memory and are cleaned up 30 minutes after everyone leaves.
  Restarting the server ends all games.

## Adding questions

There are 5 Thai decks (69 questions). Thai answers are compared ignoring spaces and punctuation, so `ตา สองสี` matches `ตาสองสี`.

Add entries to a deck in `lib/decks.ts`:

```ts
['The prompt with a ___ for the blank.', 'real answer', ['other', 'accepted spellings']],
```

## เอาขึ้นออนไลน์ฟรีด้วย Render

1. เข้า https://render.com กด Sign in with GitHub
2. กด **New +** → **Blueprint** แล้วเลือก repo `jurgun`
3. Render จะอ่านไฟล์ `render.yaml` เอง กด **Apply** แล้วรอประมาณ 3–5 นาที
4. ได้ลิงก์แบบ `https://jurgun-xxxx.onrender.com` ส่งให้เพื่อนได้เลย

แพ็กเกจฟรีจะหลับเมื่อไม่มีคนใช้ 15 นาที คนแรกที่เปิดต้องรอราว 1 นาที และห้องที่ค้างอยู่จะหายไป
ทุกครั้งที่ push โค้ดใหม่ขึ้น GitHub Render จะอัปเดตเกมให้เอง

## Hosting online

Jurgun needs a long-running Node process for its WebSockets, so it suits hosts
like Render, Railway or Fly.io (build command `npm install && npm run build`,
start command `npm start`). Serverless hosts such as Vercel won't keep the
socket server alive.
