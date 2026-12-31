import type { Mode } from './types';

export interface ModeInfo {
  id: Mode;
  emoji: string;
  name: string;
  /** how hard it is to think of an answer: 1 easiest, 10 hardest */
  level: number;
  /** guess: find the round host's true answer; vote: no truth, pick a favourite; trivia: find the fact */
  kind: 'guess' | 'vote' | 'trivia';
  /** one line in the lobby */
  about: string;
  /** vote modes: what kind of question it is, in "ทุกคนได้…ข้อเดียวกัน" */
  what?: string;
  /** vote modes: the questions have a ____ to fill in */
  blank?: boolean;
}

const GUESS = 'ผลัดกันเป็น host ตอบเรื่องตัวเองตามจริง คนอื่นแต่งคำตอบหลอก แล้วทายว่าข้อไหนคือคำตอบของ host';
const VOTE = 'แล้วโหวตข้อที่ชอบที่สุดโดยยังไม่รู้ว่าใครเขียน';

/** Every mode of รู้จักเพื่อน, in the order the picker shows them: easiest first, ties in the order listed here. */
export const MODES: ModeInfo[] = ([
  { id: 'friends', emoji: '🫶', name: 'รู้จักเพื่อน', level: 6, kind: 'guess', about: 'ผลัดกันเป็น host ทีละคน host ตอบคำถามเกี่ยวกับตัวเองตามจริง คนอื่นแต่งคำตอบหลอก (มีบอทช่วยหลอกอีกข้อ) แล้วทายว่าข้อไหนคือคำตอบของ host' },
  { id: 'tease', emoji: '😜', name: 'แซวเพื่อน', level: 4, kind: 'vote', about: `คำถามแต่ละข้อมีชื่อเพื่อนในห้องหนึ่งคน ทุกคนแต่งคำตอบแซว ${VOTE}` },
  { id: 'icebreak', emoji: '🧊', name: 'ละลายพฤติกรรม', level: 1, kind: 'guess', about: `คำถามเบา ๆ สำหรับกลุ่มที่เพิ่งรู้จักกัน ${GUESS}` },
  { id: 'odd', emoji: '🤪', name: 'คำถามแปลก', level: 9, kind: 'vote', what: 'คำถามหลุดโลก', about: `คำถามหลุดโลกที่มีเพื่อนในห้องเป็นตัวเอก ทุกคนตอบข้อเดียวกัน ตอบให้ฮาที่สุด ${VOTE}` },
  { id: 'fun', emoji: '🥳', name: 'คำถามสนุก', level: 5, kind: 'vote', what: 'คำถามฮา ๆ ในชีวิตประจำวัน', about: `เรื่องฮาในชีวิตประจำวัน โดยมีเพื่อนในห้องเป็นตัวเอก ทุกคนตอบข้อเดียวกัน ${VOTE}` },
  { id: 'joke', emoji: '🤣', name: 'คำถามตลก', level: 7, kind: 'vote', blank: true, what: 'มุกที่เว้นช่องว่างไว้', about: `มุกที่เล่าค้างไว้ โดยมีเพื่อนในห้องเป็นตัวเอก ทุกคนเติมช่องว่างให้ฮาที่สุด ${VOTE}` },
  { id: 'love', emoji: '💘', name: 'ความรัก', level: 5, kind: 'guess', about: `เรื่องหัวใจ สเปก และเดตของเพื่อน ${GUESS}` },
  { id: 'blunder', emoji: '🙈', name: 'วีรกรรมสุดเปิ่น', level: 4, kind: 'guess', about: `เรื่องน่าอายที่เกิดขึ้นจริง ${GUESS}` },
  { id: 'school', emoji: '🎒', name: 'สมัยเรียน', level: 3, kind: 'guess', about: `เรื่องสมัยใส่ชุดนักเรียน ${GUESS}` },
  { id: 'money', emoji: '💸', name: 'เรื่องเงิน', level: 3, kind: 'guess', about: `นิสัยใช้เงินและของที่ซื้อแล้วเสียดาย ${GUESS}` },
  { id: 'future', emoji: '✨', name: 'ความฝันและอนาคต', level: 6, kind: 'guess', about: `ความฝันและแผนชีวิต ${GUESS}` },
  { id: 'choose', emoji: '⚖️', name: 'เลือกอะไรดี', level: 2, kind: 'guess', about: `มีสองทางให้เลือก ต้องบอกว่าเลือกอะไรและเพราะอะไร ${GUESS}` },
  { id: 'survive', emoji: '🧟', name: 'เอาตัวรอด', level: 7, kind: 'vote', what: 'สถานการณ์คับขันสุดเพี้ยน', about: `ซอมบี้บุก ติดเกาะ โลกแตก โดยมีเพื่อนในห้องเป็นตัวเอก ทุกคนตอบข้อเดียวกัน ${VOTE}` },
  { id: 'headline', emoji: '📰', name: 'พาดหัวข่าว', level: 8, kind: 'vote', blank: true, what: 'พาดหัวข่าวที่เว้นช่องว่างไว้', about: `ข่าวด่วนที่มีเพื่อนในห้องเป็นตัวเอก ทุกคนเติมช่องว่างให้ฮาที่สุด ${VOTE}` },
  { id: 'office', emoji: '💼', name: 'ชีวิตออฟฟิศ', level: 5, kind: 'vote', what: 'เรื่องฮาในที่ทำงาน', about: `ประชุม ลางาน และเจ้านาย โดยมีเพื่อนในห้องเป็นตัวเอก ทุกคนตอบข้อเดียวกัน ${VOTE}` },
  { id: 'party', emoji: '🔞', name: 'ปาร์ตี้ผู้ใหญ่', level: 6, kind: 'vote', what: 'คำถามแซวแรงสำหรับวงผู้ใหญ่', about: `สำหรับผู้ใหญ่ แซวแรงขึ้นเรื่องปาร์ตี้และความเมา โดยมีเพื่อนในห้องเป็นตัวเอก ${VOTE}` },
  { id: 'classic', emoji: '🎭', name: 'คลาสสิก', level: 10, kind: 'trivia', about: 'ทุกคนแต่งคำตอบหลอกให้คำถามความรู้แปลก ๆ แล้วทายว่าข้อไหนจริง' },
] satisfies ModeInfo[]).sort((a, b) => a.level - b.level);

const BY_ID = new Map(MODES.map((m) => [m.id, m]));
export const modeInfo = (id: Mode) => BY_ID.get(id)!;
