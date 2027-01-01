# Jurgun

Five party games in one app, picked on the first page: **รู้จักเพื่อน** (the bluffing game described
below), **สายลับอยู่ไหน**, **ใบ้ฝัน**, **คำต้องห้าม** and **ชาเย็น**. Each room plays one game; a room code works from anywhere.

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
- Two special cards per player per game, played while voting: **cut** removes one
  wrong answer for you, **bet** pays +2000 for a correct vote and costs 1000 for a wrong one
- The final screen gives out titles (best guesser, best liar, most fooled, and in friends
  mode the pair who know each other best) and a picture to save or share
- Players can add an optional profile photo, or pick an emoji (`lib/faces.ts`), on the name page or from the button at the top
  right during a game. The browser crops and shrinks it; the server keeps it in memory only
  while the player is in the room.
- 17 modes, listed with their difficulty (1 easiest to 10 hardest, shown after the name in the
  picker) in `lib/modes.ts`: **รู้จักเพื่อน** (guess the round host's own answer), **ละลายพฤติกรรม** (the same game
  with light questions for people who have just met, `lib/icebreak.ts`), **คลาสสิก** (trivia),
  **คำถามแปลก** (`lib/odd.ts`: silly questions for everyone, played like แซวเพื่อน),
  **คำถามสนุก** (`lib/fun.ts`: the same with everyday situations),
  **คำถามตลก** (`lib/joke.ts`: the same with jokes that have a blank to fill in), and
  **แซวเพื่อน** (`lib/tease.ts`): each question names one player, everyone writes an answer, the room
  votes for its favourite without seeing authors, and authors get **+500** per vote. It needs 3+
  players and has no truth, bot answer or special cards.
- Ten of the modes have 30 questions each. Played like รู้จักเพื่อน (`lib/more-guess.ts`): **ความรัก**,
  **วีรกรรมสุดเปิ่น**, **สมัยเรียน**, **เรื่องเงิน**, **ความฝันและอนาคต**, **เลือกอะไรดี**. Played like
  คำถามแปลก (`lib/more-vote.ts`): **เอาตัวรอด**, **พาดหัวข่าว**, **ชีวิตออฟฟิศ**, **ปาร์ตี้ผู้ใหญ่**.

## สายลับอยู่ไหน

3 to 12 players. Everyone gets the same secret place (`lib/places.ts`) and a job there, except one spy.
Players take turns to question anyone they like out loud; a circle on every phone shows whose turn it is. When the
clock runs out (2 to 12 minutes), they vote on who the spy is.
The vote starts early once more than half are ready. Before the vote, the spy may name the place once.

- Spy voted out: **+500** to everyone else, and **+500** more to those who voted for them
- Someone else voted out, or a tie: **+1000** to the spy
- Spy names the place: **+1500** to the spy if right, **+500** to everyone else if wrong

Rules are in `lib/spy.ts`, screens in `app/Spy.tsx`; `npm run simulate:spy` plays a full game with
bots and checks that nobody's phone is told who the spy is. What all games share is in `lib/room.ts`
and `app/shared.tsx`.

## ใบ้ฝัน

3 to 12 players, six picture cards each. The storyteller picks a card and gives a hint; everyone else slips
in one card that fits it, then guesses which one was the storyteller's.

- Found the storyteller's card: **+1000**
- Storyteller: **+1000** if some found it, but nothing if everyone or no one did
- Your card fooled someone: **+500** per player

The 300 pictures in `public/cards` are drawn by `scripts/cards`. Cards 1-100 are in `scenes.ts`, with their small
details in `second-looks.ts`; the rest are in `scenes-101.ts`, `scenes-149.ts`, `scenes-201.ts`, `scenes-226.ts`,
`scenes-251.ts` and `scenes-276.ts`, the last four built from the richer parts in `details.ts`. `npm run cards` draws them again
(`npm run cards 12 40` for a few) and needs Google Chrome. Rules are in `lib/dream.ts`, screens in `app/Dream.tsx`; test with
`npm run simulate:dream`.

## คำต้องห้าม

3 to 12 players. Everyone has a word that all the others can see but they can't. Talk out loud and trick your
friends into saying theirs. Tap **จับ!** when someone does; it counts once another player confirms it.

- Catch someone: **+500**, and they get a new word
- Never caught in a round: **+1000**

The host picks the words in the lobby: ง่าย, ปานกลาง, ยาก (how hard it is to lure someone into saying them),
ของใน 7-11, คำติดปาก, อาหารไทย or ท่องเที่ยว.

Under each friend's word is a suggestion for how to lure them into it (`lib/hints.ts`, one for every word). Players never
get the one for their own word.

Words and topics are in `lib/words.ts`, rules in `lib/word.ts`, screens in `app/Word.tsx`; test with
`npm run simulate:word`.

## ชาเย็น

2 to 12 players take turns being the guesser. Everyone else sees the same word and gives clues (talking, acting, leading
questions) until the guesser says it; then a new word comes up, until the time runs out (30 to 180 seconds, 60 unless changed).
The guesser's phone is never sent the word.

- Every word: **+500** for the guesser
- Afterwards the guesser picks whose clues were best: **+500**

The host picks one of twelve categories in the lobby. Words and clue ideas are in `lib/teawords.ts`, which reuses many from
คำต้องห้าม. Rules are in `lib/tea.ts`, screens in `app/Tea.tsx`; test with
`npm run simulate:tea`.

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

A strip at the top shows whose turn it is now and who comes next, looping through
everyone until the last turn. It shows in every mode except คลาสสิก, and in ใบ้ฝัน
(storytellers) and ชาเย็น (guessers). สายลับอยู่ไหน has its own asking circle, and
คำต้องห้าม has no turns. If someone leaves, nobody else loses their place in the
order (`npm run simulate:turns`).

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
