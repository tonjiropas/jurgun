#!/bin/bash
# Double-click on a Mac to start Jurgun for everyone on the same Wi-Fi.
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "ยังไม่ได้ติดตั้ง Node.js  ดาวน์โหลดได้ที่ https://nodejs.org (เลือกเวอร์ชัน LTS) แล้วดับเบิลคลิกไฟล์นี้อีกครั้ง"
  open "https://nodejs.org"
  read -p "กด Enter เพื่อปิด"
  exit 1
fi
if [ ! -d node_modules ]; then
  echo "กำลังติดตั้ง (ครั้งแรกครั้งเดียว ใช้เวลาสักครู่)…"
  npm install || { read -p "ติดตั้งไม่สำเร็จ กด Enter เพื่อปิด"; exit 1; }
fi
if [ ! -f .next/BUILD_ID ] || [ -n "$(find app lib -newer .next/BUILD_ID -type f 2>/dev/null | head -1)" ]; then
  echo "กำลังเตรียมเกม…"
  npm run build || { read -p "เตรียมเกมไม่สำเร็จ กด Enter เพื่อปิด"; exit 1; }
fi
PORT=${PORT:-3000}
(sleep 4; open "http://localhost:$PORT") &
echo "เปิดเกมแล้ว ให้เพื่อนสแกน QR โค้ดในห้องรอ (ต้องต่อ Wi-Fi เดียวกัน)  ปิดหน้าต่างนี้เมื่อเลิกเล่น"
PORT=$PORT npm start
