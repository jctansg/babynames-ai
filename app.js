/* ============================================================================
 * Baby Names AI — app logic (ES module)
 *
 * The name bank, the English mood matcher and the local shortlist all run on
 * this device. Nothing is uploaded unless you configure an AI endpoint and ask
 * for a reading. State is stored under the original 'aikit.babynames' key so
 * existing shortlists survive the move from the single-file version.
 *
 * UI text goes through t() from i18n.js; the embedded bank and its bilingual
 * cautions stay in English because the matcher reads English mood words.
 * ========================================================================== */
import { t, applyStaticI18n } from './i18n.js';

'use strict';

/** Two-letter language of this page, from <html lang>. */
const PAGE_LANG = (document.documentElement.lang || 'en').slice(0, 2).toLowerCase();

/* Translate the static markup before state is restored or views are rendered. */
applyStaticI18n();

const LS_KEY = 'aikit.babynames'; /* kept from the Name Vibes launch so saved shortlists survive the rebrand */
const $ = (sel, root) => (root || document).querySelector(sel);
const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/**
 * Show a transient status message in #toastHost and fade it out.
 */
function toast(msg) {
  const host = $('#toastHost');
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.textContent = msg;
  host.appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .25s'; }, 2200);
  setTimeout(() => el.remove(), 2600);
}
/**
 * Escape then render the small Markdown subset used by curator notes.
 */
function renderMd(text) {
  let s = esc(String(text || ''));
  s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|\s)\*([^*\n]+)\*/g, '$1<em>$2</em>');
  s = s.replace(/^####\s*(.+)$/gm, '<h4>$1</h4>');
  const lines = s.split('\n');
  let out = ''; let inUl = false, inOl = false;
  for (const line of lines) {
    const ul = line.match(/^\s*[-*]\s+(.+)$/);
    const ol = line.match(/^\s*\d+\.\s+(.+)$/);
    if (ul) {
      if (!inUl) { if (inOl) { out += '</ol>'; inOl = false; } out += '<ul>'; inUl = true; }
      out += '<li>' + ul[1] + '</li>';
    } else if (ol) {
      if (!inOl) { if (inUl) { out += '</ul>'; inUl = false; } out += '<ol>'; inOl = true; }
      out += '<li>' + ol[1] + '</li>';
    } else {
      if (inUl) { out += '</ul>'; inUl = false; }
      if (inOl) { out += '</ol>'; inOl = false; }
      if (line.trim() === '') out += '<br>';
      else out += '<p>' + line + '</p>';
    }
  }
  if (inUl) out += '</ul>';
  if (inOl) out += '</ol>';
  return out;
}

/* -------------------------------------------------------------------------- *
 * Languages and the naming caution for each
 * -------------------------------------------------------------------------- */
/* Second-language options. Labels and native endonyms are shown in chips;
 * the caution notes are bilingual data and stay in English. */
const LANGS = {
  en: { label: 'English', native: 'English', note: 'English names in the bank are short and open; a name that crosses a second tradition keeps its story without needing another script.' },
  zh: { label: 'Chinese', native: '中文', note: 'Mandarin picks characters for meaning as well as sound, so confirm the characters with a native speaker — a near-homophone can quietly change the story. Pinyin is only a reading aid.' },
  ms: { label: 'Malay', native: 'Bahasa Melayu', note: 'Malay is read close to how it is spelled. Say the full name with the bin or binti line to test the rhythm, and check that a shortened form still sounds kind.' },
  ta: { label: 'Tamil', native: 'தமிழ்', note: 'Tamil separates short and long vowels, and a shortened spelling can become a different word. Ask a native speaker to read the name aloud, not just spell it.' },
  ja: { label: 'Japanese', native: '日本語', note: 'Japanese chooses kanji for sound, meaning and stroke count together. A katakana form keeps the sound but drops the meaning, so decide which one leads.' },
  ko: { label: 'Korean', native: '한국어', note: 'Korean names often share a generation syllable between siblings. Check the hanja meaning if the family uses one, and fix the English spelling early — the same name can be romanised several ways.' },
  ar: { label: 'Arabic', native: 'العربية', note: 'Written right to left, so the English spelling is a transliteration, not the name itself. Check the meaning and the spelling with the family — several English forms can be valid.' },
  hi: { label: 'Hindi', native: 'हिन्दी', note: 'Hindi distinguishes aspirated and retroflex consonants that English tends to flatten. Confirm the Devanagari spelling and the stress with a native speaker.' },
  es: { label: 'Spanish', native: 'Español', note: 'Spanish vowels are short and clean, and the written accent marks the stress. Dropping the accent can move the emphasis, so agree on one spelling for both countries.' },
  fr: { label: 'French', native: 'Français', note: 'French accents mark both sound and stress. Keep the accent on paper — dropping it can change the vowel, and English readers benefit from hearing the name once.' },
  id: { label: 'Indonesian', native: 'Bahasa Indonesia', note: 'Indonesian is read close to how it is spelled, with even vowels. Say the full name slowly and check that an English shortening still keeps the meaning.' },
  pt: { label: 'Portuguese', native: 'Português', note: 'Portuguese nasal vowels and the soft “ão” have no exact English equal. Ask a native speaker to say the name, and keep the written accent — it carries the stress.' },
  ru: { label: 'Russian', native: 'Русский', note: 'Russian names carry a stress and a soft or hard consonant that English tends to flatten. Confirm where the stress falls and how a patronymic will be shortened.' },
  vn: { label: 'Vietnamese', native: 'Tiếng Việt', note: 'Vietnamese is tonal, so a written name can change meaning with a different tone. Keep the diacritics and hear the name from a native speaker before fixing the English spelling.' },
  none: { label: 'English only', native: '', note: 'With English only, the local bank still leans on names that travel: short, open syllables that survive a second tradition without much repair.' }
};

/* -------------------------------------------------------------------------- *
 * The local name bank. Tags are the mood vocabulary; meanings are deliberately
 * hedged because traditions disagree and none of this replaces a native speaker.
 * -------------------------------------------------------------------------- */
/* Private name bank: n/g/o/s/p/m/t/b/x are data; meanings and bridge prose
 * stay in English because the mood matcher reads English tag words. */
const BANK = [
  { n: 'Mei', g: 'f', o: 'zh', s: '美', p: 'MAY', m: 'beautiful', t: ['flower', 'gentle', 'minimal', 'classic', 'short'], b: ['en', 'ja'], x: 'One syllable in Mandarin and English alike; 美 is “beautiful”, while Japanese 芽依 is a different, kind spelling.' },
  { n: 'An', g: 'u', o: 'zh', s: '安', p: 'AHN', m: 'peace, quiet safety', t: ['peace', 'soft', 'minimal', 'short', 'gentle'], b: ['en', 'ko'], x: 'The character means peace, and the sound is already an English word — nothing to repair on either side.' },
  { n: 'Ming', g: 'm', o: 'zh', s: '明', p: 'MING', m: 'bright, clear', t: ['light', 'wisdom', 'classic'], b: ['en', 'ko'], x: 'A one-syllable brightness that English can say as written; Korean 明 reads as myeong, a cousin rather than a twin.' },
  { n: 'Xinyi', g: 'f', o: 'zh', s: '欣怡', p: 'shin-YEE', m: 'joyful and harmonious', t: ['joy', 'gentle', 'lyrical'], b: ['en'], x: 'Two characters chosen for a happy meaning; English speakers usually land on “shin-YEE” after one hearing.' },
  { n: 'Kai', g: 'u', o: 'zh', s: '凯', p: 'KY', m: 'triumph; also “sea” in Hawaiian', t: ['strong', 'short', 'bold', 'water'], b: ['en', 'ja'], x: 'One open syllable that English, Mandarin and Japanese all already own — the meaning shifts, the ease does not.' },
  { n: 'Yun', g: 'u', o: 'zh', s: '云', p: 'YOON', m: 'cloud', t: ['sky', 'soft', 'minimal', 'night'], b: ['en', 'ko'], x: 'A soft, one-syllable cloud name; English needs only to keep the vowel round.' },
  { n: 'Lian', g: 'f', o: 'zh', s: '莲', p: 'LYEN', m: 'lotus', t: ['flower', 'gentle', 'classic', 'water'], b: ['en'], x: 'The lotus grows out of mud and opens clean — a meaning worth keeping in the family story.' },
  { n: 'Jia', g: 'f', o: 'zh', s: '佳', p: 'JYAH', m: 'fine, excellent', t: ['joy', 'warm', 'short', 'minimal'], b: ['en'], x: 'Short and open; the character carries the compliment, which is easy to explain in either language.' },

  { n: 'Aisyah', g: 'f', o: 'ms', s: 'عائشة', p: 'AH-yee-shah', m: 'living, alive', t: ['faith', 'classic', 'warm'], b: ['ar', 'en'], x: 'The Malay spelling of a name Arabic also owns; both families will recognise it immediately.' },
  { n: 'Rayyan', g: 'm', o: 'ms', s: 'ريان', p: 'ry-YAHN', m: 'gate of heaven; lush garden', t: ['faith', 'nature', 'strong'], b: ['ar', 'en'], x: 'A garden-and-gate meaning; English says it almost as written, with the stress on the second syllable.' },
  { n: 'Damia', g: 'f', o: 'ms', p: 'DAH-mee-ah', m: 'gentle rain', t: ['water', 'soft', 'nature', 'gentle'], b: ['ar', 'en'], x: 'Three open syllables and a rain meaning — kind in Malay and easy for English-speaking relatives.' },
  { n: 'Haris', g: 'm', o: 'ms', p: 'HA-ris', m: 'guardian; ploughman', t: ['strong', 'earthy', 'heritage'], b: ['ar', 'en'], x: 'A two-syllable guardian name; the r is tapped in Malay and softened in English, and both are accepted.' },
  { n: 'Nur', g: 'u', o: 'ms', s: 'نور', p: 'NOOR', m: 'light', t: ['light', 'faith', 'minimal', 'short'], b: ['ar', 'hi', 'en'], x: 'The same three letters mean light in Arabic, Malay and Urdu — one of the clearest bridges in the bank.' },
  { n: 'Sofia', g: 'f', o: 'ms', p: 'so-FEE-a', m: 'wisdom', t: ['wisdom', 'classic', 'light'], b: ['es', 'en'], x: '“Wisdom” in Greek and a familiar form in Malay, Spanish and English; only the spelling needs agreeing.' },
  { n: 'Zara', g: 'f', o: 'ms', s: 'زارا', p: 'ZAH-rah', m: 'blooming flower', t: ['flower', 'strong', 'short', 'modern'], b: ['ar', 'hi', 'en'], x: 'Two syllables and a clean z; the flower meaning travels, though English often stresses the first syllable harder.' },
  { n: 'Adam', g: 'm', o: 'ms', s: 'آدم', p: 'AH-dam', m: 'man of the earth', t: ['earthy', 'classic', 'faith'], b: ['ar', 'en'], x: 'The same ancient name in Malay, Arabic and English, with the stress moving only slightly.' },

  { n: 'Nila', g: 'f', o: 'ta', s: 'நிலா', p: 'ni-LAA', m: 'moon', t: ['moon', 'night', 'soft', 'nature'], b: ['en'], x: 'The moon at night in Tamil; English moves the stress to the first syllable, so agree on which one the family uses.' },
  { n: 'Arjun', g: 'm', o: 'ta', s: 'அர்ஜுன்', p: 'AR-jun', m: 'bright, shining', t: ['strong', 'classic', 'light'], b: ['hi', 'en'], x: 'A classical name shared with Hindi; the r is the only sound English rounds off, and the meaning stays intact.' },
  { n: 'Kavya', g: 'f', o: 'ta', s: 'காவ்யா', p: 'KAHV-yah', m: 'poem', t: ['lyrical', 'book', 'gentle'], b: ['hi', 'en'], x: 'The same word for a poem in Tamil and Hindi — a natural fit for a family that reads in both.' },
  { n: 'Kavin', g: 'm', o: 'ta', s: 'கவின்', p: 'KA-vin', m: 'beauty, grace', t: ['gentle', 'soft', 'lyrical'], b: ['en'], x: 'A soft two-syllable name; English needs no new letters, though the v is lighter in Tamil.' },
  { n: 'Meera', g: 'f', o: 'ta', s: 'மீரா', p: 'MEE-rah', m: 'sea; boundary', t: ['water', 'faith', 'soft'], b: ['hi', 'es', 'en'], x: 'A devotee’s name in South Asia and an ordinary word-name in Spanish and English — two peaceful readings, one shape.' },
  { n: 'Vaan', g: 'm', o: 'ta', s: 'வான்', p: 'VAAN', m: 'sky', t: ['sky', 'free', 'short'], b: ['en'], x: 'One long open syllable; English can keep it, though it will sound like “vahn” rather than the Tamil length.' },
  { n: 'Iniya', g: 'f', o: 'ta', s: 'இனியா', p: 'in-EE-yah', m: 'sweet', t: ['joy', 'soft', 'lyrical'], b: ['en'], x: 'Three soft syllables with nothing English lacks; the sweetness is in the meaning, not the spelling.' },
  { n: 'Surya', g: 'm', o: 'ta', s: 'சூரியா', p: 'SOOR-yah', m: 'sun', t: ['light', 'strong', 'classic'], b: ['hi', 'ms'], x: 'The sun in Tamil, Hindi and Malay (Suria) — a rare three-way bridge, though the final vowel changes.' },

  { n: 'Hana', g: 'f', o: 'ja', s: '花', p: 'HA-na', m: 'flower', t: ['flower', 'gentle', 'warm', 'short'], b: ['ko', 'en'], x: 'Flower in Japanese, “one” in Korean, happiness in Arabic — three traditions, three kind meanings, one easy sound.' },
  { n: 'Ren', g: 'u', o: 'ja', s: '蓮', p: 'REN', m: 'lotus', t: ['flower', 'minimal', 'short', 'nature'], b: ['zh', 'en'], x: 'One syllable; Japanese 蓮 is the lotus, Chinese 仁 is benevolence. English already has “Ren” as a name.' },
  { n: 'Sora', g: 'u', o: 'ja', s: '空', p: 'SO-ra', m: 'sky', t: ['sky', 'free', 'soft'], b: ['ko', 'en'], x: 'Sky in Japanese, a sea-shell in Korean; English says it without effort either way.' },
  { n: 'Yuki', g: 'f', o: 'ja', s: '雪', p: 'YU-ki', m: 'snow', t: ['soft', 'minimal', 'nature', 'night'], b: ['en'], x: 'Two light syllables; English keeps the shape and loses only the seasonal hint that the kanji carries.' },
  { n: 'Haru', g: 'u', o: 'ja', s: '春', p: 'HA-ru', m: 'spring', t: ['nature', 'warm', 'gentle', 'light'], b: ['zh', 'en'], x: 'Spring in both Japanese and Chinese, though the Chinese reading is “chūn” — the character is the bridge.' },
  { n: 'Aoi', g: 'u', o: 'ja', s: '葵', p: 'AH-oh-ee', m: 'hollyhock; blue', t: ['flower', 'water', 'minimal'], b: ['en'], x: 'Three clean vowels; English sometimes compresses it to two syllables, so say it once for the relatives.' },
  { n: 'Emi', g: 'f', o: 'ja', s: '恵美', p: 'EH-mee', m: 'blessing and beauty', t: ['faith', 'gentle', 'short', 'classic'], b: ['en'], x: 'Two syllables, both already in English; the characters carry the blessing, which is worth explaining once.' },

  { n: 'Jiwon', g: 'u', o: 'ko', s: '지원', p: 'jee-WON', m: 'wisdom and origin', t: ['wisdom', 'gentle', 'heritage', 'modern'], b: ['en'], x: 'The hanja can be chosen to mean wisdom, or a wish — decide which story the family tells before registering.' },
  { n: 'Minjun', g: 'm', o: 'ko', s: '민준', p: 'min-JOON', m: 'clever and handsome', t: ['wisdom', 'strong', 'modern'], b: ['en'], x: 'A very common modern Korean name; English says it almost exactly as written.' },
  { n: 'Seoyeon', g: 'f', o: 'ko', s: '서연', p: 'suh-YUN', m: 'auspicious and soft', t: ['gentle', 'lyrical', 'modern'], b: ['en'], x: 'Three syllables that English will soften; fix the romanisation early because several are in use.' },
  { n: 'Haneul', g: 'u', o: 'ko', s: '하늘', p: 'HA-nul', m: 'sky', t: ['sky', 'free', 'nature', 'modern'], b: ['en'], x: 'A native Korean word rather than a Sino-Korean name; English needs two clean syllables, “HA-nul”.' },
  { n: 'Yuna', g: 'f', o: 'ko', s: '유나', p: 'YOO-na', m: 'gentle, harmonious', t: ['soft', 'light', 'modern', 'short'], b: ['ja', 'en'], x: 'The same two syllables work as a Japanese katakana name, so neither side has to relearn it.' },
  { n: 'Doyun', g: 'm', o: 'ko', s: '도윤', p: 'doh-YOON', m: 'the way, allowed', t: ['gentle', 'modern', 'wisdom'], b: ['en'], x: 'A soft modern name; English speakers land on “doh-YOON” without much coaching.' },

  { n: 'Layla', g: 'f', o: 'ar', s: 'ليلى', p: 'LAY-la', m: 'night', t: ['night', 'soft', 'classic', 'lyrical'], b: ['en', 'ms'], x: 'Night in Arabic and a familiar name in English and Malay; the spelling changes (Layla, Leila) more than the sound.' },
  { n: 'Amal', g: 'u', o: 'ar', s: 'أمل', p: 'AH-mal', m: 'hope', t: ['faith', 'gentle', 'short', 'peace'], b: ['ms', 'hi', 'en'], x: 'Hope in Arabic and Malay; English needs only a clean two-syllable reading.' },
  { n: 'Zayd', g: 'm', o: 'ar', s: 'زيد', p: 'ZAYD', m: 'growth, abundance', t: ['nature', 'strong', 'short', 'earthy'], b: ['ms', 'en'], x: 'One syllable with a final d that English already pronounces; growth is the meaning to keep.' },
  { n: 'Maryam', g: 'f', o: 'ar', s: 'مريم', p: 'MAR-yam', m: 'beloved', t: ['faith', 'classic', 'gentle'], b: ['ms', 'hi', 'en'], x: 'A name shared across Arabic, Malay, Persian and Urdu — the spelling is the only thing to agree on.' },
  { n: 'Yusuf', g: 'm', o: 'ar', s: 'يوسف', p: 'YOO-suf', m: 'God increases', t: ['faith', 'classic', 'warm'], b: ['ms', 'en'], x: 'The Arabic form of Joseph, long used in Malay too; English relatives usually hear “YOO-suf” correctly at once.' },
  { n: 'Salma', g: 'f', o: 'ar', s: 'سلمى', p: 'SAL-ma', m: 'peace, safety', t: ['peace', 'soft', 'classic'], b: ['es', 'hi', 'ms'], x: 'Peace in Arabic and an ordinary Spanish and Urdu name; the meaning and the shape both travel.' },
  { n: 'Rumi', g: 'u', o: 'ar', s: 'رومي', p: 'ROO-mee', m: 'from Rome; the poet', t: ['book', 'lyrical', 'warm', 'heritage'], b: ['en', 'ja'], x: 'A poet’s name that English and Japanese already use as a word; the Arabic origin is worth telling.' },
  { n: 'Amani', g: 'u', o: 'ar', s: 'أماني', p: 'ah-MAH-nee', m: 'wishes; peace in Swahili', t: ['faith', 'peace', 'lyrical'], b: ['en'], x: 'Three open syllables; the meaning shifts from wishes to peace between Arabic and Swahili, both kind.' },

  { n: 'Aarav', g: 'm', o: 'hi', s: 'आरव', p: 'AH-rav', m: 'peaceful sound', t: ['peace', 'soft', 'modern'], b: ['en'], x: 'The double a is not a long vowel in English; teach relatives “AH-rav” once and it holds.' },
  { n: 'Anaya', g: 'f', o: 'hi', s: 'अनया', p: 'ah-NAH-yah', m: 'caring, without equal', t: ['gentle', 'faith', 'lyrical'], b: ['en'], x: 'Three soft syllables; English often compresses the middle, so the family should settle on one rhythm.' },
  { n: 'Dev', g: 'm', o: 'hi', s: 'देव', p: 'DEV', m: 'divine', t: ['faith', 'short', 'strong'], b: ['en'], x: 'One syllable, already spelled the same in English; the Hindi vowel is longer and softer than “rev”.' },
  { n: 'Isha', g: 'f', o: 'hi', s: 'ईशा', p: 'EE-shah', m: 'one who protects', t: ['faith', 'gentle', 'short'], b: ['en'], x: 'Two syllables with a sh English already has; the protection meaning is easy to explain.' },
  { n: 'Kiran', g: 'u', o: 'hi', s: 'किरण', p: 'KI-ran', m: 'ray of light', t: ['light', 'earthy', 'classic'], b: ['ta', 'en'], x: 'A ray of light in Hindi and Tamil; English tends to lengthen the first i, which the family can correct once.' },
  { n: 'Rohan', g: 'm', o: 'hi', s: 'रोहन', p: 'ROH-han', m: 'ascending', t: ['strong', 'modern', 'sky'], b: ['en'], x: 'Two open syllables and a rising meaning; nothing in the name resists an English reading.' },
  { n: 'Tara', g: 'f', o: 'hi', s: 'तारा', p: 'TAA-rah', m: 'star', t: ['night', 'light', 'classic'], b: ['ta', 'en'], x: 'Star in Hindi and Tamil, a hill in Irish English — a rare name where no tradition loses.' },
  { n: 'Asha', g: 'f', o: 'hi', s: 'आशा', p: 'AA-shah', m: 'hope', t: ['faith', 'joy', 'short'], b: ['en'], x: 'One word, one clear hope; English already has the sh and the open ending.' },
  { n: 'Neel', g: 'm', o: 'hi', s: 'नील', p: 'NEEL', m: 'blue', t: ['water', 'minimal', 'short'], b: ['ta', 'en'], x: 'The same sound as Neil, with a colour meaning in Hindi and Tamil; decide which spelling is official.' },

  { n: 'Luna', g: 'f', o: 'es', p: 'LOO-nah', m: 'moon', t: ['moon', 'night', 'soft', 'modern'], b: ['en'], x: 'The same word and the same moon in Spanish and English; nothing needs translating except the story.' },
  { n: 'Sol', g: 'u', o: 'es', p: 'SOL', m: 'sun', t: ['light', 'warm', 'short'], b: ['en'], x: 'One syllable of sun; English already knows it as a word and a name.' },
  { n: 'Alba', g: 'f', o: 'es', p: 'AL-bah', m: 'dawn', t: ['light', 'gentle', 'classic'], b: ['en'], x: 'Dawn in Spanish and Italian; the two clean syllables survive an English reading intact.' },
  { n: 'Mateo', g: 'm', o: 'es', p: 'ma-TEH-oh', m: 'gift of God', t: ['faith', 'warm', 'classic'], b: ['en'], x: 'English often says “ma-TAY-oh”; Spanish keeps “ma-TEH-oh”. Pick one for the household and let the rest follow.' },
  { n: 'Elio', g: 'm', o: 'es', p: 'EH-lee-oh', m: 'sun', t: ['light', 'warm', 'modern'], b: ['en'], x: 'A short sun name; English adds a y-glide, Spanish keeps the vowels clean — both are pleasant.' },
  { n: 'Ada', g: 'f', o: 'en', p: 'AY-dah', m: 'noble', t: ['noble', 'classic', 'short', 'wisdom'], b: ['es', 'ms'], x: 'Two syllables that Spanish and Malay read without difficulty; the “noble” meaning is the constant.' },
  { n: 'June', g: 'f', o: 'en', p: 'JOON', m: 'youth; the month', t: ['warm', 'classic', 'short', 'light'], b: ['es'], x: 'One syllable of summer; Spanish relatives will say “HOON-eh”, which is a different but affectionate reading.' },
  { n: 'Miles', g: 'm', o: 'en', p: 'MYLZ', m: 'soldier; gracious', t: ['strong', 'classic', 'modern'], b: ['es'], x: 'A familiar English name; Spanish needs two syllables (“MEE-les”), so decide which one is the everyday form.' },
  { n: 'Nora', g: 'f', o: 'en', p: 'NOR-ah', m: 'light, honour', t: ['light', 'classic', 'warm'], b: ['ar', 'es'], x: 'An English and Spanish name that also exists in Arabic as Noura — light in one tradition, honour in another.' },
  { n: 'Theo', g: 'm', o: 'en', p: 'THEE-oh', m: 'gift of God', t: ['faith', 'classic', 'warm', 'short'], b: ['es'], x: 'Two syllables; the th is the only sound some traditions reshape, and “TEH-oh” is an accepted cousin.' },
  { n: 'Iris', g: 'f', o: 'en', p: 'EYE-ris', m: 'rainbow', t: ['flower', 'light', 'classic', 'nature'], b: ['es'], x: 'A rainbow and a flower in one; Spanish reads it as “EE-ris”, which keeps the brightness.' },
  { n: 'Felix', g: 'm', o: 'en', p: 'FEE-liks', m: 'fortunate', t: ['joy', 'classic', 'strong'], b: ['es'], x: 'Fortunate in Latin and still fortunate in English and Spanish; only the vowel quality moves.' },
  { n: 'Eden', g: 'u', o: 'en', p: 'EE-den', m: 'delight, paradise', t: ['nature', 'peace', 'classic', 'gentle'], b: ['ar'], x: 'A garden name that Arabic also recognises; two syllables, no consonant either language avoids.' },
  { n: 'River', g: 'u', o: 'en', p: 'RIV-er', m: 'flowing water', t: ['water', 'free', 'nature', 'modern'], b: ['es'], x: 'A word-name that survives translation as a meaning even when the word changes; English keeps the flow.' },
  { n: 'Wren', g: 'u', o: 'en', p: 'REN', m: 'small bird', t: ['nature', 'minimal', 'short', 'modern'], b: ['zh'], x: 'One syllable and a small bird; Chinese relatives will hear “Ren”, which is a name in its own right.' },
  /* French */
  { n: 'Amélie', g: 'f', o: 'fr', p: 'ah-may-LEE', m: 'industrious; beloved', t: ['gentle', 'classic', 'lyrical'], b: ['en', 'es'], x: 'The accented é carries the French sound; English and Spanish relatives can say “ah-may-LEE” without changing the spelling.' },
  { n: 'Luc', g: 'm', o: 'fr', p: 'look', m: 'light', t: ['light', 'short', 'minimal'], b: ['en', 'es'], x: 'One syllable of light shared with Spanish and English; only the rounded French u needs a listen.' },
  { n: 'Camille', g: 'u', o: 'fr', p: 'kah-MEEL', m: 'helper; young helper', t: ['gentle', 'modern', 'short'], b: ['en', 'es'], x: 'Unisex in French and an ordinary name in English and Spanish; agree on the stress once.' },
  { n: 'Élodie', g: 'f', o: 'fr', p: 'ay-loh-DEE', m: 'foreign riches', t: ['joy', 'lyrical', 'classic'], b: ['en'], x: 'Three clear syllables; the accent keeps the opening “ay” that English tends to drop.' },
  { n: 'Théo', g: 'm', o: 'fr', p: 'TAY-oh', m: 'gift of God', t: ['faith', 'short', 'warm'], b: ['en', 'es'], x: 'The French th is a plain t; English and Spanish cousins spell it Theo and Teo.' },
  { n: 'Margot', g: 'f', o: 'fr', p: 'mar-GOH', m: 'pearl; child of Marguerite', t: ['flower', 'classic', 'gentle'], b: ['en'], x: 'The final t is silent in French; English speakers may say it, so decide which sound the family likes.' },

  /* Indonesian */
  { n: 'Ayu', g: 'f', o: 'id', p: 'AH-yoo', m: 'beautiful, graceful', t: ['gentle', 'short', 'minimal'], b: ['ms', 'en'], x: 'Two open syllables shared with Malay; English needs no new letters, just the long “oo”.' },
  { n: 'Putri', g: 'f', o: 'id', p: 'POO-tree', m: 'princess', t: ['noble', 'classic', 'gentle'], b: ['ms', 'en'], x: 'The Malay and Indonesian princess name; English says it as written once the stress is set.' },
  { n: 'Bima', g: 'm', o: 'id', p: 'BEE-mah', m: 'hero, warrior', t: ['strong', 'classic', 'bold'], b: ['ms', 'en'], x: 'A two-syllable hero name from wayang; English keeps the shape with the stress on the first syllable.' },
  { n: 'Sari', g: 'f', o: 'id', p: 'SAH-ree', m: 'essence; flower', t: ['flower', 'short', 'nature'], b: ['ms', 'en'], x: 'Short and open in Indonesian, Malay and English; the meaning stays close in both traditions.' },
  { n: 'Dewi', g: 'f', o: 'id', p: 'DAY-wee', m: 'goddess, fair one', t: ['faith', 'gentle', 'classic'], b: ['ms', 'en'], x: 'An old Javanese word for a goddess; English reads it with a long “ay” and no difficulty.' },
  { n: 'Raka', g: 'm', o: 'id', p: 'RAH-kah', m: 'eldest brother', t: ['heritage', 'strong', 'short'], b: ['ms', 'en'], x: 'Two clean syllables; the family meaning of “eldest” travels even when the word does not.' },

  /* Portuguese */
  { n: 'Ana', g: 'f', o: 'pt', p: 'AH-nah', m: 'grace', t: ['gentle', 'short', 'classic'], b: ['es', 'en'], x: 'Two open syllables that Portuguese, Spanish and English all own; only the stress moves slightly.' },
  { n: 'Mateus', g: 'm', o: 'pt', p: 'mah-TAY-oosh', m: 'gift of God', t: ['faith', 'classic', 'warm'], b: ['es', 'en'], x: 'The Portuguese cousin of Matthew; the final “sh” is the one sound English reshapes.' },
  { n: 'Beatriz', g: 'f', o: 'pt', p: 'bee-ah-TREESH', m: 'bringer of joy', t: ['joy', 'classic', 'lyrical'], b: ['es', 'en'], x: 'The z is a soft “sh” in Portuguese; Spanish says “beah-TREETH”, so agree on one form.' },
  { n: 'Caio', g: 'm', o: 'pt', p: 'KAH-yoo', m: 'rejoice; happy', t: ['joy', 'short', 'modern'], b: ['es', 'en'], x: 'A short Latin name; English speakers settle on “KAH-yoo” after one hearing.' },
  { n: 'Luísa', g: 'f', o: 'pt', p: 'loo-EE-zah', m: 'famous warrior', t: ['strong', 'gentle', 'classic'], b: ['es', 'en'], x: 'The accent keeps the stress in Portuguese; Spanish and English use Luisa and Louisa.' },
  { n: 'Tomás', g: 'm', o: 'pt', p: 'too-MAHSH', m: 'twin', t: ['classic', 'warm', 'short'], b: ['es', 'en'], x: 'The final s softens to “sh” in Portuguese; Spanish Tomás keeps a crisp s.' },

  /* Russian */
  { n: 'Anya', g: 'f', o: 'ru', s: 'Аня', p: 'AH-nyah', m: 'grace; Russian Anna', t: ['gentle', 'classic', 'short'], b: ['en', 'hi'], x: 'The Russian form of Anna; English says “AH-nyah” easily, and the soft n is the only new sound.' },
  { n: 'Misha', g: 'u', o: 'ru', s: 'Миша', p: 'MEE-shah', m: 'bear; gift', t: ['warm', 'strong', 'short'], b: ['en'], x: 'A familiar short form of Mikhail; English already has the “sh”, so nothing needs repairing.' },
  { n: 'Sasha', g: 'u', o: 'ru', s: 'Саша', p: 'SAH-shah', m: 'defender; helper', t: ['strong', 'gentle', 'modern'], b: ['en'], x: 'Unisex in Russian and widely used as a name in English; the stress is the only thing to agree on.' },
  { n: 'Ivan', g: 'm', o: 'ru', s: 'Иван', p: 'ee-VAHN', m: 'God is gracious', t: ['classic', 'faith', 'strong'], b: ['en', 'es'], x: 'The Russian form of John; English relatives will hear “ee-VAHN” after one correction.' },
  { n: 'Nadia', g: 'f', o: 'ru', s: 'Надя', p: 'NAH-dyah', m: 'hope', t: ['faith', 'joy', 'gentle'], b: ['es', 'en'], x: '“Hope” in Russian and an ordinary name in Spanish and English — a meaning that travels intact.' },
  { n: 'Kirill', g: 'm', o: 'ru', s: 'Кирилл', p: 'kee-REEL', m: 'lord, master', t: ['wisdom', 'classic', 'strong'], b: ['en'], x: 'Two syllables with a rolled r in Russian; English keeps the shape with “kee-REEL”.' },

  /* Vietnamese */
  { n: 'Linh', g: 'u', o: 'vn', p: 'LIN', m: 'spirit; delicate', t: ['gentle', 'minimal', 'short'], b: ['en', 'zh'], x: 'One syllable that English can say as written; Chinese relatives may hear a name of its own in 灵.' },
  { n: 'An', g: 'u', o: 'vn', p: 'AHN', m: 'peace, safety', t: ['peace', 'short', 'minimal'], b: ['en', 'zh'], x: 'The same open syllable as Chinese 安; both traditions read it as peace.' },
  { n: 'Mai', g: 'f', o: 'vn', p: 'MY', m: 'plum blossom; the month of May', t: ['flower', 'classic', 'short'], b: ['en', 'zh'], x: 'A flower name in Vietnamese and a familiar month-name in English; the sound is already shared.' },
  { n: 'Nam', g: 'm', o: 'vn', p: 'NAHM', m: 'south; a boy’s name', t: ['earthy', 'short', 'modern'], b: ['en'], x: 'One closed syllable that English says easily; the meaning is a direction rather than a quality.' },
  { n: 'Hà', g: 'f', o: 'vn', p: 'HAH', m: 'river; summer', t: ['water', 'nature', 'short'], b: ['en'], x: 'The Hà river and a summer word; English keeps the short “ah” with the final h silent.' },
  { n: 'Bảo', g: 'm', o: 'vn', p: 'BAO', m: 'precious, treasure', t: ['joy', 'warm', 'classic'], b: ['en'], x: 'Two vowel sounds in one syllable; English speakers settle on “bow” after one hearing.' },
];

const GENDER = { f: 'girl', m: 'boy', u: 'either' };
const ORIGIN = { en: 'English', zh: 'Chinese', ms: 'Malay', ta: 'Tamil', ja: 'Japanese', ko: 'Korean', ar: 'Arabic', hi: 'Hindi', es: 'Spanish', fr: 'French', id: 'Indonesian', pt: 'Portuguese', ru: 'Russian', vn: 'Vietnamese' };

/* Mood words → tags. Order matters only for the note, not the score. */
const MOODS = [
  { re: /cozy|cosy|snug|blanket|hibernate|hygge|fireside|warmth/i, tags: ['warm', 'soft', 'classic'], label: 'cozy' },
  { re: /rain|monsoon|drizzle|storm|petrichor|wet|overcast/i, tags: ['water', 'soft', 'night'], label: 'rainy' },
  { re: /library|book|old.world|vintage|antique|heritage|tradition|ancestor|grandma|grandmother|poet|poetry|literature|archive|brass|leather/i, tags: ['book', 'classic', 'heritage', 'wisdom'], label: 'old-world' },
  { re: /short|punchy|one.syllable|crisp|simple|minimal|clean|fussy|pared.back/i, tags: ['short', 'minimal'], label: 'short and clear' },
  { re: /bold|strong|brave|fierce|power|warrior|courage|steel/i, tags: ['strong', 'bold'], label: 'bold' },
  { re: /quiet|still|calm|slow|peace|serene|hush|gentle|tender/i, tags: ['peace', 'soft', 'gentle'], label: 'quiet' },
  { re: /moon|lunar|night|midnight|star|dream|sleep|dark|velvet/i, tags: ['moon', 'night', 'soft'], label: 'moonlit' },
  { re: /garden|flower|bloom|floral|rose|blossom|botanical|spring/i, tags: ['flower', 'gentle', 'nature'], label: 'garden' },
  { re: /forest|tree|wood|green|moss|earth|clay|soil|earthy|rustic|linen/i, tags: ['nature', 'earthy'], label: 'earthy' },
  { re: /sea|ocean|wave|tide|water|river|lake|island|salt/i, tags: ['water', 'nature', 'free'], label: 'coastal' },
  { re: /sun|sunny|gold|golden|honey|light|dawn|morning|amber/i, tags: ['light', 'warm', 'joy'], label: 'sunlit' },
  { re: /faith|prayer|blessed|blessing|sacred|spirit|devotion|church|temple|mosque|soul/i, tags: ['faith', 'gentle'], label: 'devotional' },
  { re: /joy|happy|laugh|delight|cheer|bright|play/i, tags: ['joy', 'light'], label: 'bright' },
  { re: /royal|noble|king|queen|prince|princess|regal|old money|estate/i, tags: ['noble', 'classic'], label: 'noble' },
  { re: /wise|wisdom|scholar|teacher|knowledge|learn|study/i, tags: ['wisdom', 'book'], label: 'scholarly' },
  { re: /sky|cloud|breeze|wind|air|open|free|horizon/i, tags: ['sky', 'free'], label: 'open-air' },
  { re: /modern|contemporary|sleek|cool|edgy|future|architectural/i, tags: ['modern', 'minimal'], label: 'modern' },
  { re: /sweet|lyrical|poetic|musical|song|melody|soft/i, tags: ['lyrical', 'gentle'], label: 'lyrical' }
];


/* Display keys for the English mood labels; tag tokens remain data. */
const MOOD_KEYS = {
  'cozy': 'mood.cozy', 'rainy': 'mood.rainy', 'old-world': 'mood.oldWorld',
  'short and clear': 'mood.shortClear', 'bold': 'mood.bold', 'quiet': 'mood.quiet',
  'moonlit': 'mood.moonlit', 'garden': 'mood.garden', 'earthy': 'mood.earthy',
  'coastal': 'mood.coastal', 'sunlit': 'mood.sunlit', 'devotional': 'mood.devotional',
  'bright': 'mood.bright', 'noble': 'mood.noble', 'scholarly': 'mood.scholarly',
  'open-air': 'mood.openAir', 'modern': 'mood.modern', 'lyrical': 'mood.lyrical'
};

/* -------------------------------------------------------------------------- *
 * State
 * -------------------------------------------------------------------------- */
const DEFAULT_CFG = { baseUrl: 'https://api.openai.com/v1', apiKey: '', model: 'gpt-4o-mini', temperature: 0.8 };
const DEFAULT_STATE = {
  theme: 'light', cfg: Object.assign({}, DEFAULT_CFG), entry: '', lang: 'zh', gender: 'u',
  match: null, saved: []
};
/**
 * Read and sanitize persisted state; invalid values fall back to defaults.
 */
function loadState() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); } catch (e) { d = null; }
  const out = Object.assign({}, DEFAULT_STATE, d || {});
  out.cfg = Object.assign({}, DEFAULT_CFG, (d && d.cfg) || {});
  out.lang = LANGS[out.lang] ? out.lang : 'zh';
  out.gender = ['f', 'm', 'u'].indexOf(out.gender) >= 0 ? out.gender : 'u';
  out.match = (d && d.match && Array.isArray(d.match.picks) && d.match.picks.length) ? d.match : null;
  out.saved = Array.isArray(d && d.saved) ? d.saved.filter(x => x && x.n) : [];
  if (out.match) {
    out.match.picks = out.match.picks.filter(x => x && x.n);
    if (!out.match.picks.length) out.match = null;
  }
  out.entry = typeof out.entry === 'string' ? out.entry : '';
  out.theme = out.theme === 'dark' ? 'dark' : 'light';
  return out;
}
const S = loadState();
let saveTimer = 0;
/**
 * Persist the portable subset of state under the legacy localStorage key.
 */
function save() {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify({
      theme: S.theme, cfg: S.cfg, entry: S.entry, lang: S.lang, gender: S.gender, match: S.match, saved: S.saved
    }));
  } catch (e) { toast(t('error.storageFull')); }
}
/**
 * Debounce saves while the user types a mood.
 */
function saveSoon() { clearTimeout(saveTimer); saveTimer = setTimeout(save, 400); }

/* -------------------------------------------------------------------------- *
 * Mood matching on this device
 * -------------------------------------------------------------------------- */
/**
 * Find whose mood regexes match the entry text. Regexes and tags stay English;
 * only the human-readable label is translated for display.
 */
function detectMoods(text) {
  const found = [];
  MOODS.forEach(m => {
    if (m.re.test(text)) found.push(m);
  });
  return found;
}
/**
 * Collect the unique tag tokens of the matched moods.
 */
function moodTags(moods) {
  const set = new Set();
  moods.forEach(m => m.tags.forEach(t => set.add(t)));
  return set;
}
/**
 * Deterministic string hash used to break scoring ties.
 */
function hash(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}
/**
 * Weight a bank entry by its origin and bridge languages.
 */
function langScore(name, lang) {
  /* 'none' means this page's language only, not English only. */
  if (lang === 'none') return name.o === PAGE_LANG ? 1.2 : 0;
  let s = 0;
  if (name.o === lang) s += 3.6;
  if (name.b.indexOf(lang) >= 0) s += 2.4;
  if (name.o === 'en' && name.b.indexOf(lang) >= 0) s += 0.4;
  return s;
}
/**
 * Rank the local bank, enforce second-language representation and write notes.
 */
function pickLocal(text, lang, gender) {
  const moods = detectMoods(text);
  const tags = moodTags(moods);
  const seen = new Set();
  const pool = BANK.filter(n => gender === 'u' || n.g === gender || n.g === 'u');
  const ranked = pool.map(name => {
    let score = 0;
    name.t.forEach(t => { if (tags.has(t)) score += 3; });
    score += langScore(name, lang);
    score += (hash(text + '|' + name.n) % 9) / 10;
    return { name: name, score: score };
  }).sort((a, b) => b.score - a.score);

  const picks = ranked.slice(0, 8).map(r => r.name);
  /* Make sure the second language is actually represented, not just mentioned. */
  if (lang !== 'none') {
    const inLang = n => n.o === lang || n.b.indexOf(lang) >= 0;
    let count = picks.filter(inLang).length;
    if (count < 4) {
      const spare = ranked.map(r => r.name).filter(n => inLang(n) && picks.indexOf(n) < 0);
      for (let i = 0; i < spare.length && count < 4; i++) {
        for (let j = picks.length - 1; j >= 0; j--) {
          if (!inLang(picks[j])) { picks[j] = spare[i]; count++; break; }
        }
      }
    }
  }
  picks.forEach(p => seen.add(p.n));

  /* Display labels are translated; tags stay English (they index the bank). */
  const labels = moods.map(m => t(MOOD_KEYS[m.label] || 'mood.lyrical'));
  const tagWords = Array.from(tags).slice(0, 4);
  const name = lang === 'none' ? pageLangLabel() : t('lang.' + lang);
  let note;
  if (!picks.length) {
    note = t('note.noMatch');
  } else {
    note = t('note.askingHead') + (labels.length
      ? t('note.askingWithMoods', { labels: labels.slice(0, 4).join(', '), tags: tagWords.length ? tagWords.join(', ') : t('note.openSounds') })
      : t(lang === 'none' || lang === 'en' ? 'note.askingNoMoodsOnly' : 'note.askingNoMoods', { lang: name }))
      + '\n\n' + t('note.acrossHead') + LANGS[lang].note
      + '\n\n' + t('note.howToRead');
  }
  return { moods: labels, tags: tagWords, picks: picks, note: note };
}
/**
 * Wrap the chosen names into a match object with provenance.
 */
function localPicks(text, lang, gender) {
  const res = pickLocal(text, lang, gender);
  return {
    at: new Date().toISOString(),
    entry: text,
    lang: lang,
    gender: gender || 'u',
    moods: res.moods,
    tags: res.tags,
    note: res.note,
    src: 'local',
    picks: res.picks.map(p => ({
      n: p.n, g: p.g, oc: p.o, o: ORIGIN[p.o] || p.o, bl: p.b || [],
      s: p.s || '', p: p.p, m: p.m, br: p.x, fit: fitLine(p, res.tags)
    }))
  };
}
/**
 * Explain why a name fits the detected mood tags.
 */
function fitLine(p, tags) {
  const hits = p.t.filter(t => tags.indexOf(t) >= 0);
  if (hits.length) return t('fit.carries', { tags: hits.slice(0, 2).join(' and ') });
  return t('fit.quiet');
}
/**
 * Translated label for a second-language code.
 */
function langLabel(code) { return t('lang.' + (LANGS[code] ? code : 'none')); }
/** Native-language name of the page's own language (used by the '… only' chip). */
function pageLangLabel() { return t('lang.' + PAGE_LANG); }

/* -------------------------------------------------------------------------- *
 * AI endpoint (OpenAI-compatible chat completions)
 * -------------------------------------------------------------------------- */
/**
 * Turn a base URL into a chat-completions endpoint.
 */
function resolveEndpoint(raw) {
  let u = String(raw || '').trim().replace(/\s+/g, '');
  if (!u) return '';
  u = u.replace(/\/+$/, '');
  if (/\/chat\/completions$/i.test(u)) return u;
  if (/\/v\d+[a-z0-9]*$/i.test(u)) return u + '/chat/completions';
  return u + '/v1/chat/completions';
}
/**
 * Build request headers with an optional Bearer token.
 */
function authHeaders(cfg) {
  const h = { 'Content-Type': 'application/json' };
  if (cfg.apiKey && cfg.apiKey.trim()) h.Authorization = 'Bearer ' + cfg.apiKey.trim();
  return h;
}
/**
 * Map fetch failures to short user-facing messages.
 */
function describeFetchError(err) {
  if (err && err.name === 'AbortError') return t('error.stopped');
  if (err && err.status) return err.message;
  if (err instanceof TypeError) return t('error.unreachable');
  return (err && err.message) || t('error.generic');
}
/**
 * Call an OpenAI-compatible chat endpoint and validate the reply.
 */
async function chat(messages, opts) {
  opts = opts || {};
  const cfg = opts.cfg || S.cfg;
  const url = resolveEndpoint(cfg.baseUrl);
  if (!url) throw new Error(t('error.noEndpoint'));
  if (!cfg.model) throw new Error(t('error.noModel'));
  const body = {
    model: cfg.model, messages: messages,
    temperature: Number(cfg.temperature), max_tokens: opts.maxTokens || 1400,
    stream: false
  };
  let res;
  try {
    res = await fetch(url, { method: 'POST', headers: authHeaders(cfg), body: JSON.stringify(body), signal: opts.signal });
  } catch (err) { throw new Error(describeFetchError(err)); }
  if (!res.ok) {
    let detail = '';
    try {
      const txt = await res.text();
      try { const j = JSON.parse(txt); detail = (j && j.error && (j.error.message || j.error)) || j.message || ''; }
      catch (e) { detail = /^\s*</.test(txt) ? '' : txt; }
    } catch (e) {}
    const err = new Error(t('error.requestFailed', { status: res.status }) + (detail ? ': ' + String(detail).slice(0, 240) : t('error.noApiReply')));
    err.status = res.status;
    throw err;
  }
  let data;
  try { data = await res.json(); } catch (e) { throw new Error(t('error.noJson')); }
  const msg = data && data.choices && data.choices[0] && data.choices[0].message;
  let content = msg ? msg.content : '';
  if (Array.isArray(content)) content = content.map(c => (c && (c.text || c.content)) || '').join('');
  content = String(content || '');
  if (!content.trim()) throw new Error(t('error.emptyReply'));
  return content;
}

/**
 * Build the system prompt and user brief for the curator model.
 */
function aiMessages(text, lang, gender) {
  const second = lang === 'none' ? t('entry.onlyLanguage', { lang: pageLangLabel() })
    : lang === 'en' ? t('lang.en') : t('lang.' + lang) + ' (' + LANGS[lang].native + ')';
  const genderLine = t(gender === 'f' ? 'ai.girlRule' : gender === 'm' ? 'ai.boyRule' : 'ai.anyRule');
  const system = [
    'You are the name matchmaker inside Baby Names AI, a baby-name notebook for multilingual families, especially in Singapore and Malaysia.',
    'A parent writes a mood, aesthetic or quote. You return baby names that carry that feeling and that work in English and in a second language or tradition.',
    '',
    'RULES:',
    '- Return 8 names, no duplicates. At least 3 should be rooted in the second language/tradition; the rest may cross over from English or another tradition, but every name must be sayable by an English speaker and by a speaker of the second language.',
    '- Give the name in Latin letters. Add the native script only when the name genuinely has one (characters, Hangul, Arabic, Devanagari, Tamil). Never invent a script.',
    '- Pronunciation: a simple English respelling with stressed syllables in CAPS, e.g. "shin-YEE".',
    '- Meaning: one short plain gloss. Hedge disputed etymologies ("often glossed…"). Do not invent a meaning.',
    '- fit: one sentence on why this name matches THIS mood, not a generic compliment.',
    '- br: one sentence on how it reads across the two languages — sound, spelling, a false friend, or the character that carries the meaning. Be honest about a mismatch.',
    '- Gender: ' + genderLine + '. Mark each name girl (f), boy (m) or unisex (u).',
    '- note: 60–110 words of warm, concrete curator’s notes on the mood, the two-language balancing act, and what to check with a native speaker. Plain text, **bold** allowed for a lead-in, no headings.',
    '- Do not claim a name is lucky, destined, or religiously correct. No advice about naming law beyond "check locally".',
    t('ai.outputLanguage'),
    '- If the second language is English only, choose names that cross at least two traditions and explain the crossing.',
    '',
    'Return ONLY valid JSON, no markdown fence, in this shape:',
    '{"note":"…","picks":[{"n":"Mei","s":"美","p":"MAY","m":"beautiful","o":"Chinese","g":"f","fit":"…","br":"…"}]}',
    'o must be a short tradition label such as Chinese, Malay, Tamil, Japanese, Korean, Arabic, Hindi, Spanish or English.'
  ].join('\n');
  const brief = [
    'MOOD / AESTHETIC / QUOTE: ' + text,
    'PAGE LANGUAGE: ' + t('ai.pageLanguage'),
    'SECOND LANGUAGE: ' + second,
    'GENDER: ' + genderLine,
    '',
    'Curate the eight names.'
  ].join('\n');
  return [{ role: 'system', content: system }, { role: 'user', content: brief }];
}

/**
 * Parse, clamp and dedupe the eight names from a model reply.
 */
function parsePicks(raw) {
  let s = String(raw || '').trim();
  s = s.replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim();
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error(t('error.replyNotJson'));
  let data;
  try { data = JSON.parse(s.slice(a, b + 1)); } catch (e) { throw new Error(t('error.replyInvalidJson')); }
  const list = Array.isArray(data) ? data : data.picks;
  if (!Array.isArray(list) || !list.length) throw new Error(t('error.noNames'));
  const picks = [];
  list.forEach(item => {
    if (!item) return;
    const n = String(item.n || item.name || '').trim();
    if (!n) return;
    if (picks.some(p => p.n.toLowerCase() === n.toLowerCase())) return;
    picks.push({
      n: n.slice(0, 40),
      s: String(item.s || '').trim().slice(0, 30),
      p: String(item.p || item.pron || '').trim().slice(0, 60),
      m: String(item.m || item.meaning || '').trim().slice(0, 160),
      o: String(item.o || item.origin || '').trim().slice(0, 40),
      g: (item.g === 'f' || item.g === 'm') ? item.g : 'u',
      fit: String(item.fit || item.why || '').trim().slice(0, 260),
      br: String(item.br || item.bridge || '').trim().slice(0, 320)
    });
  });
  if (!picks.length) throw new Error(t('error.noUsableNames'));
  return {
    picks: picks.slice(0, 8),
    note: String(data.note || '').trim().slice(0, 2000)
  };
}

let aiAbort = null;
/**
 * Ask the configured model to curate the current match.
 */
async function requestAi() {
  if (!S.match) return;
  if (!S.cfg.apiKey) { openSettings(); toast(t('toast.needKey')); return; }
  if (aiAbort) aiAbort.abort();
  aiAbort = new AbortController();
  S.match.curating = true;
  S.match.err = '';
  renderMatch();
  try {
    const raw = await chat(aiMessages(S.match.entry, S.match.lang, S.match.gender || S.gender), { signal: aiAbort.signal, maxTokens: 1600 });
    const parsed = parsePicks(raw);
    S.match.picks = parsed.picks;
    S.match.note = parsed.note || S.match.note;
    S.match.src = 'ai';
    S.match.at = new Date().toISOString();
    S.match.err = '';
  } catch (err) {
    if (err && err.name === 'AbortError') S.match.err = t('error.curateStopped');
    else S.match.err = describeFetchError(err);
    S.match.src = 'local';
  } finally {
    aiAbort = null;
    S.match.curating = false;
    save();
    renderMatch();
    renderNotes();
  }
}

/* -------------------------------------------------------------------------- *
 * Rendering
 * -------------------------------------------------------------------------- */
/**
 * Check whether a name is already in the shortlist.
 */
function isSaved(n) { return S.saved.some(x => x.n.toLowerCase() === String(n).toLowerCase()); }
/**
 * Build the HTML for one name card.
 */
function nameCard(p) {
  const saved = isSaved(p.n);
  const bridge = S.match && S.match.lang !== 'none' && p.oc && p.oc !== S.match.lang
    && (p.bl || []).indexOf(S.match.lang) >= 0;
  return '<article class="nameCard' + (saved ? ' saved' : '') + '">'
    + '<div class="nameTop"><div class="nameTitle"><h3>' + esc(p.n) + '</h3>'
    + (p.s ? '<span class="script" lang="' + esc((S.match && S.match.lang) || '') + '">' + esc(p.s) + '</span>' : '')
    + '<span class="gTag">' + esc(t('gender.' + (p.g || 'u'))) + '</span></div>'
    + '<button class="saveBtn" type="button" data-save="' + esc(p.n) + '" aria-pressed="' + (saved ? 'true' : 'false') + '">' + (saved ? esc(t('card.saved')) : esc(t('card.save'))) + '</button></div>'
    + (p.p ? '<p class="say"><span>' + esc(t('card.sayLabel')) + '</span>' + esc(p.p) + '</p>' : '')
    + (p.m ? '<p class="meaning">' + esc(p.m) + '</p>' : '')
    + '<div class="metaRow">'
    + (p.o ? '<span class="oTag">' + esc(p.o) + '</span>' : '')
    + (bridge ? '<span class="oTag bridge">' + esc(t('card.bridgeTag', { lang: langLabel(S.match.lang) })) + '</span>' : '')
    + '</div>'
    + (p.fit ? '<p class="fit"><b>' + esc(t('card.whyLabel')) + '</b> ' + esc(p.fit) + '</p>' : '')
    + '<p class="fine" style="margin-top:1px">' + esc(p.br || '') + '</p>'
    + '</article>';
}

/**
 * Render match metadata, AI bar, name cards and the result footer.
 */
function renderMatch() {
  const m = S.match;
  if (!m) return;
  $('#result').hidden = false;
  $('#matchMeta').textContent = t('meta.names', { n: m.picks.length })
    + (m.lang === 'none' ? t('entry.onlyLanguage', { lang: pageLangLabel() })
      : m.lang === 'en' ? t('lang.en') : t('meta.englishPlus', { lang: langLabel(m.lang) }))
    + (m.gender === 'f' ? t('meta.girl') : m.gender === 'm' ? t('meta.boy') : '')
    + (m.src === 'ai' ? t('meta.byAi') : t('meta.localBank'));

  const bar = $('#aiBar');
  bar.className = 'aiBar' + (m.err ? ' err' : (m.src === 'ai' ? ' on' : ''));
  if (m.curating) {
    bar.hidden = false;
    bar.innerHTML = t('aiBar.reading');
  } else if (m.err) {
    bar.hidden = false;
    bar.innerHTML = t('aiBar.error') + esc(m.err) + t('aiBar.errSuffix')
      + '<button class="linkBtn" type="button" data-open-settings>' + esc(t('ui.checkSettings')) + '</button>';
  } else if (m.src === 'ai') {
    bar.hidden = false;
    bar.innerHTML = t('aiBar.on', { lang: esc(langLabel(m.lang)) }) + t('aiBar.onSuffix')
      + '<button class="linkBtn" type="button" id="recurate">' + esc(t('ui.recurate')) + '</button>';
  } else if (!S.cfg.apiKey) {
    bar.hidden = false;
    bar.innerHTML = t('aiBar.local') + t('aiBar.localSuffix')
      + '<button class="linkBtn" type="button" data-open-settings>' + esc(t('header.connect')) + '</button>';
  } else {
    bar.hidden = false;
    bar.innerHTML = t('aiBar.localWithAi')
      + '<button class="linkBtn" type="button" id="recurate">' + esc(t('ui.curateThese')) + '</button>';
  }

  $('#nameGrid').innerHTML = m.picks.map(nameCard).join('');
  const savedCount = m.picks.filter(p => isSaved(p.n)).length;
  $('#resultFoot').innerHTML = t('result.savedCount', { n: savedCount, total: m.picks.length })
    + '<button class="linkBtn" type="button" data-open-shortlist>' + esc(t('ui.openShortlist')) + '</button>';
  updateShortlistChrome();
  renderNotes();
}

/**
 * Render local or AI notes and sync the notes modal buttons.
 */
function renderNotes() {
  const m = S.match;
  if (!m) return;
  const streaming = !!m.curating;
  $('#notesText').innerHTML = renderMd(m.note || '') + (streaming ? '<span class="caret" aria-hidden="true"></span>' : '');
  const aiBtn = $('#aiBtn');
  aiBtn.hidden = streaming;
  aiBtn.textContent = m.src === 'ai' ? t('notes.rewrite') : (S.cfg.apiKey ? t('notes.curate') : t('header.connect'));
  $('#stopBtn').hidden = !streaming;
  const err = $('#notesErr');
  if (m.err) { err.hidden = false; err.textContent = t('notes.aiPrefix') + m.err; }
  else { err.hidden = true; err.textContent = ''; }
}

/**
 * Adapt the language chips to this page: hide the chip for the page's own
 * language (a "second" language must be different), relabel the 'none' chip as
 * "<page language> only", and reset a saved choice that equals the page language.
 */
function adaptLangChips() {
  const chips = $$('#langChips .langChip');
  chips.forEach(b => {
    const code = b.getAttribute('data-lang');
    if (code === PAGE_LANG) {
      b.hidden = true;
      b.setAttribute('aria-pressed', 'false');
    }
  });
  const noneChip = $('#langChips [data-lang="none"]');
  if (noneChip) noneChip.textContent = t('entry.onlyLanguage', { lang: pageLangLabel() });
  if (S.lang === PAGE_LANG) { S.lang = 'none'; save(); }
}

/**
 * Reflect the selected second language in the chip aria-pressed state.
 */
function syncLangChips() {
  $$('#langChips .langChip').forEach(b => {
    b.setAttribute('aria-pressed', String(b.getAttribute('data-lang') === S.lang));
  });
}
/**
 * Reflect the selected gender in the chip aria-pressed state.
 */
function syncGenderChips() {
  $$('#genderChips .langChip').forEach(b => {
    b.setAttribute('aria-pressed', String(b.getAttribute('data-gender') === S.gender));
  });
}

/**
 * Update the shortlist count dot in the top bar.
 */
function updateShortlistChrome() {
  const n = S.saved.length;
  const dot = $('#slCount');
  dot.hidden = !n;
  dot.textContent = n > 99 ? '99+' : String(n);
}

/**
 * Render shortlist KPIs and saved-name rows.
 */
function renderShortlist() {
  const host = $('#slList');
  const girls = S.saved.filter(x => x.g === 'f').length;
  const boys = S.saved.filter(x => x.g === 'm').length;
  const either = S.saved.filter(x => x.g === 'u').length;
  $('#slKpis').innerHTML = [
    [t('kpi.saved'), S.saved.length, t(S.saved.length ? 'kpi.onDevice' : 'kpi.nothing')],
    [t('gender.f'), girls, t('kpi.savedSuffix')],
    [t('gender.m'), boys, t('kpi.savedSuffix')],
    [t('gender.u'), either, t('kpi.savedSuffix')]
  ].map(k => '<div class="kpi"><label>' + esc(k[0]) + '</label><b>' + k[1] + '</b><span>' + esc(k[2]) + '</span></div>').join('');

  if (!S.saved.length) {
    host.innerHTML = '<p class="empty wide">' + esc(t('shortlist.empty')) + '</p>';
    return;
  }
  host.innerHTML = S.saved.map(p => {
    const lang = p.lang && p.lang !== 'none' ? langLabel(p.lang) : pageLangLabel();
    return '<article class="slRow">'
      + '<div class="nm"><b>' + esc(p.n) + '</b>' + (p.s ? '<span class="sc">' + esc(p.s) + '</span>' : '')
      + (p.p ? '<span class="pr">' + esc(p.p) + '</span>' : '')
      + (p.m ? '<span class="mn">' + esc(p.m) + '</span>' : '')
      + '<span class="slLang"><span class="oTag">' + esc(p.oc ? t('origin.' + p.oc) : p.o) + '</span><span class="oTag">' + esc(lang) + '</span></span>'
      + '</div>'
      + '<button class="slDel" type="button" data-remove="' + esc(p.n) + '" aria-label="' + esc(t('shortlist.removeAria', { n: p.n })) + '">×</button>'
      + '</article>';
  }).join('');
}

/**
 * Add or remove a name from the shortlist.
 */
function toggleSave(n) {
  const p = S.match && S.match.picks.find(x => x.n === n);
  if (!p) return;
  if (isSaved(n)) {
    S.saved = S.saved.filter(x => x.n.toLowerCase() !== n.toLowerCase());
    toast(t('toast.removedFull', { n: n }));
  } else {
    S.saved.push({
      n: p.n, s: p.s || '', p: p.p || '', m: p.m || '', o: p.o || '', oc: p.oc || '',
      g: p.g || 'u', br: p.br || '', lang: S.match.lang || 'none', at: new Date().toISOString()
    });
    toast(t('toast.savedFull', { n: n }));
  }
  save();
  renderMatch();
  renderShortlist();
}

/* -------------------------------------------------------------------------- *
 * Copy + share
 * -------------------------------------------------------------------------- */
/**
 * Copy text with a hidden-textarea fallback.
 */
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch (e) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
    ta.remove();
    return ok;
  }
}
/**
 * Format a list of names as plain text lines.
 */
function picksText(list) {
  return list.map(p => {
    const bits = [p.n + (p.s ? ' (' + p.s + ')' : '')];
    if (p.p) bits.push(t('copy.say') + p.p);
    if (p.m) bits.push(p.m);
    if (p.o) bits.push(p.o);
    return '· ' + bits.join(' — ');
  }).join('\n');
}
/**
 * Copy the current match as plain text.
 */
async function copyAll() {
  if (!S.match) return;
  const lines = [t('copy.header', { entry: S.match.entry }),
    (S.match.lang === 'none' ? t('entry.onlyLanguage', { lang: pageLangLabel() })
      : S.match.lang === 'en' ? t('lang.en') : t('meta.englishPlus', { lang: langLabel(S.match.lang) })), '',
    picksText(S.match.picks),
    '', t('copy.footer')];
  if (await copyText(lines.join('\n'))) toast(t('toast.namesCopied'));
  else toast(t('toast.copyFailed'));
}
/**
 * Copy the saved shortlist plus the page URL.
 */
async function copyShortlist() {
  if (!S.saved.length) { toast(t('toast.slEmpty')); return; }
  const lines = [t('copy.slHeader'), '', picksText(S.saved), '', location.href];
  if (await copyText(lines.join('\n'))) toast(t('toast.slCopied'));
  else toast(t('toast.copyFailed'));
}
/**
 * Share with the Web Share API, falling back to copy.
 */
async function shareApp() {
  const parts = [t('share.titleLine')];
  const list = S.saved.length ? S.saved.slice(0, 5) : (S.match ? S.match.picks.slice(0, 5) : []);
  if (list.length) {
    parts.push(list.map(p => p.n + (p.p ? ' (' + p.p + ')' : '') + (p.m ? ' — ' + p.m : '')).join(' · '));
  }
  const text = parts.join('\n');
  /* Native share sheet when the browser offers it (title + text + URL). */
  if (navigator.share) {
    try { await navigator.share({ title: document.title, text: text, url: location.href }); return; }
    catch (e) { if (e && e.name === 'AbortError') return; }
  }
  if (await copyText(text + '\n' + location.href)) toast(t('toast.shareCopied'));
  else toast(t('toast.shareFailed'));
}

/* -------------------------------------------------------------------------- *
 * Settings
 * -------------------------------------------------------------------------- */
/**
 * Write a connection test result with an ok/bad class.
 */
function setTest(msg, kind) {
  const el = $('#testResult');
  el.textContent = msg;
  el.className = 'testResult' + (kind ? ' ' + kind : '');
}
/**
 * Read the settings sheet into a config object.
 */
function readCfgForm() {
  return {
    baseUrl: $('#cfgUrl').value.trim().replace(/\/+$/, ''),
    apiKey: $('#cfgKey').value.trim(),
    model: $('#cfgModel').value.trim(),
    temperature: Number($('#cfgTemp').value)
  };
}
/**
 * Populate and open the settings sheet.
 */
function openSettings() {
  $('#cfgUrl').value = S.cfg.baseUrl;
  $('#cfgKey').value = S.cfg.apiKey;
  $('#cfgModel').value = S.cfg.model;
  $('#cfgTemp').value = S.cfg.temperature;
  $('#tempOut').textContent = Number(S.cfg.temperature).toFixed(1);
  $('#cfgResolved').textContent = resolveEndpoint(S.cfg.baseUrl) || '—';
  $('#cfgKey').type = 'password';
  $('#toggleKey').textContent = t('ui.show');
  $('#modelChips').hidden = true;
  setTest('');
  openModal('settings');
  setTimeout(() => $('#cfgUrl').focus(), 40);
}
/**
 * Verify the endpoint with a one-word chat request.
 */
async function testConnection() {
  const cfg = readCfgForm();
  if (!cfg.baseUrl || !cfg.model) { setTest(t('settings.needBoth'), 'bad'); return; }
  setTest(t('settings.testing', { model: cfg.model }));
  try {
    const out = await chat([{ role: 'user', content: t('settings.testPrompt') }], { cfg: cfg, maxTokens: 12 });
    setTest(t('settings.connected', { text: String(out).trim().slice(0, 60) }), 'ok');
  } catch (err) { setTest(describeFetchError(err), 'bad'); }
}
/**
 * List endpoint models as clickable chips.
 */
async function fetchModels() {
  const cfg = readCfgForm();
  if (!cfg.baseUrl) { setTest(t('settings.needEndpoint'), 'bad'); return; }
  const url = resolveEndpoint(cfg.baseUrl).replace(/\/chat\/completions$/i, '') + '/models';
  setTest(t('settings.listing'));
  try {
    const res = await fetch(url, { headers: authHeaders(cfg) });
    if (!res.ok) { setTest(t('settings.listFailed', { status: res.status }), 'bad'); return; }
    const data = await res.json();
    const list = ((data && (data.data || data.models)) || []).map(m => (m && (m.id || m.name)) || '').filter(Boolean).slice(0, 120);
    if (!list.length) { setTest(t('settings.listEmpty'), 'bad'); return; }
    const box = $('#modelChips');
    box.hidden = false;
    box.innerHTML = list.map(id => '<button type="button" data-model="' + esc(id) + '">' + esc(id) + '</button>').join('');
    setTest(t('settings.listFound', { n: list.length }), 'ok');
    $$('button', box).forEach(b => b.addEventListener('click', () => { $('#cfgModel').value = b.getAttribute('data-model'); }));
  } catch (err) { setTest(describeFetchError(err), 'bad'); }
}

/* -------------------------------------------------------------------------- *
 * Modals, shortlist page, theme
 * -------------------------------------------------------------------------- */
const MODALS = { notes: '#notesModal', settings: '#settingsModal' };
let openStack = [];
/**
 * Lock background scrolling while a modal is open.
 */
function syncScrollLock() { document.body.classList.toggle('noScroll', openStack.length > 0); }
/**
 * Show a modal and push it onto the escape-key stack.
 */
function openModal(name) {
  const el = $(MODALS[name]);
  if (!el) return;
  if (openStack.indexOf(name) < 0) openStack.push(name);
  el.hidden = false;
  syncScrollLock();
}
/**
 * Hide a modal and remove it from the stack.
 */
function closeModal(name) {
  const el = $(MODALS[name]);
  if (el) el.hidden = true;
  openStack = openStack.filter(n => n !== name);
  syncScrollLock();
}
/**
 * Close every registered modal.
 */
function closeAllModals() {
  Object.keys(MODALS).forEach(closeModal);
  openStack = [];
  syncScrollLock();
}
/**
 * Replace the home view with the shortlist page.
 */
function openShortlist() {
  closeAllModals();
  renderShortlist();
  $('#homeView').hidden = true;
  $('#shortlistView').hidden = false;
  window.scrollTo({ top: 0, behavior: 'auto' });
}
/**
 * Return from the shortlist to the home view.
 */
function closeShortlist() {
  $('#shortlistView').hidden = true;
  $('#homeView').hidden = false;
  window.scrollTo({ top: 0, behavior: 'auto' });
}
/**
 * Swap the connect button for the model pill when configured.
 */
function updateAiChrome() {
  const on = !!(S.cfg.apiKey && S.cfg.model);
  $('#connectBtn').hidden = on;
  const pill = $('#statusPill');
  pill.hidden = !on;
  if (on) {
    $('#statusText').textContent = S.cfg.model;
    pill.title = t('settings.pillTitle', { model: S.cfg.model });
  }
  $('#settingsBtn').hidden = !on;
}

/**
 * Apply the saved theme and update the browser theme colour.
 */
function applyTheme() {
  document.documentElement.setAttribute('data-theme', S.theme);
  $('#themeColor').setAttribute('content', S.theme === 'dark' ? '#0e1117' : '#f4f0e6');
}
/**
 * Update the entry character counter.
 */
function updateCharCount() {
  $('#charCount').textContent = t('entry.charCount', { n: $('#entry').value.length });
}

/**
 * Validate the entry, build local picks and reveal the results.
 */
function runMatch() {
  const text = $('#entry').value.trim();
  const note = $('#entryNote');
  if (text.length < 3) {
    note.className = 'fine note err';
    note.textContent = t('entry.tooShort');
    $('#entry').focus();
    return;
  }
  note.className = 'fine note';
  note.textContent = t('entry.disclaimer');
  S.entry = text;
  S.match = localPicks(text, S.lang, S.gender);
  save();
  renderMatch();
  if (S.cfg.apiKey) requestAi();
  setTimeout(() => $('#result').scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
}

/* -------------------------------------------------------------------------- *
 * Wiring
 * -------------------------------------------------------------------------- */
/**
 * Bind all controls and delegated click/keydown handlers.
 */
function wire() {
  $('#brandHome').addEventListener('click', () => {
    if (!$('#shortlistView').hidden) closeShortlist();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    $('#entry').focus({ preventScroll: true });
  });
  $('#themeBtn').addEventListener('click', () => {
    S.theme = S.theme === 'dark' ? 'light' : 'dark';
    applyTheme(); save();
  });

  // entry
  $('#entry').addEventListener('input', () => {
    S.entry = $('#entry').value;
    updateCharCount();
    saveSoon();
  });
  $('#entry').addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); runMatch(); }
  });
  $('#clearEntry').addEventListener('click', () => {
    $('#entry').value = ''; S.entry = ''; updateCharCount(); save();
    $('#entry').focus();
  });
  $('#matchForm').addEventListener('submit', e => { e.preventDefault(); runMatch(); });

  // language chips
  $$('#langChips .langChip').forEach(b => b.addEventListener('click', () => {
    S.lang = b.getAttribute('data-lang');
    syncLangChips();
    save();
    if (S.match) runMatch();
  }));
  $$('#genderChips .langChip').forEach(b => b.addEventListener('click', () => {
    S.gender = b.getAttribute('data-gender');
    syncGenderChips();
    save();
    if (S.match) runMatch();
  }));

  // results
  $('#copyBtn').addEventListener('click', copyAll);
  $('#notesBtn').addEventListener('click', () => { renderNotes(); openModal('notes'); });
  $('#nameGrid').addEventListener('click', e => {
    const btn = e.target.closest('[data-save]');
    if (btn) toggleSave(btn.getAttribute('data-save'));
  });
  document.addEventListener('click', e => {
    if (e.target.closest('[data-open-settings]')) { openSettings(); return; }
    if (e.target.closest('[data-open-shortlist]')) { openShortlist(); return; }
    if (e.target.closest('#recurate')) {
      if (!S.cfg.apiKey) openSettings();
      else requestAi();
      return;
    }
    if (e.target.closest('#open-shortlist')) { openShortlist(); return; }
    const rm = e.target.closest('[data-remove]');
    if (rm) {
      const n = rm.getAttribute('data-remove');
      S.saved = S.saved.filter(x => x.n.toLowerCase() !== n.toLowerCase());
      save(); renderShortlist(); renderMatch();
      toast(t('toast.removedShort', { n: n }));
    }
  });

  // modals
  $$('[data-close]').forEach(el => el.addEventListener('click', () => closeModal(el.getAttribute('data-close'))));
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const sheet = $('#contactSheet');
    if (sheet && !sheet.hidden) { closeContact(); return; }
    const top = openStack[openStack.length - 1];
    if (top) closeModal(top);
    else if (!$('#shortlistView').hidden) closeShortlist();
  });

  // notes
  $('#aiBtn').addEventListener('click', () => {
    if (!S.cfg.apiKey) { openSettings(); toast(t('toast.connectToCurate')); return; }
    requestAi();
  });
  $('#stopBtn').addEventListener('click', () => { if (aiAbort) aiAbort.abort(); });
  $('#notesCfgBtn').addEventListener('click', openSettings);

  // ai status + share
  $('#connectBtn').addEventListener('click', openSettings);
  $('#statusPill').addEventListener('click', openSettings);
  $('#settingsBtn').addEventListener('click', openSettings);
  $('#shareBtn').addEventListener('click', shareApp);
  /* Footer chrome: native share sheet and contact dialog. */
  const footShare = $('#footShare');
  if (footShare) footShare.addEventListener('click', shareApp);
  $$('[data-contact-open]').forEach(el => el.addEventListener('click', openContact));
  $$('[data-close-contact]').forEach(el => el.addEventListener('click', closeContact));
  const contactForm = $('#contactForm');
  if (contactForm) contactForm.addEventListener('submit', submitContact);

  // shortlist page
  $('#shortlistBtn').addEventListener('click', openShortlist);
  $('#shortlistBack').addEventListener('click', closeShortlist);
  $('#copyShortlist').addEventListener('click', copyShortlist);
  $('#clearShortlist').addEventListener('click', () => {
    if (!S.saved.length) { toast(t('toast.slAlreadyEmpty')); return; }
    if (!confirm(t('shortlist.confirmClear'))) return;
    S.saved = [];
    save(); renderShortlist(); renderMatch();
    toast(t('toast.slCleared'));
  });

  // settings
  $('#settingsForm').addEventListener('submit', e => {
    e.preventDefault();
    S.cfg = readCfgForm();
    if (!S.cfg.apiKey && S.match) { S.match.err = ''; S.match.src = 'local'; }
    save(); closeModal('settings');
    updateAiChrome();
    renderMatch();
    renderNotes();
    toast(t(S.cfg.apiKey ? 'toast.cfgSavedAi' : 'toast.cfgSavedLocal'));
  });
  $('#testCfg').addEventListener('click', testConnection);
  $('#fetchModels').addEventListener('click', fetchModels);
  $('#toggleKey').addEventListener('click', () => {
    const input = $('#cfgKey');
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    $('#toggleKey').textContent = t(show ? 'ui.hide' : 'ui.show');
  });
  $('#cfgUrl').addEventListener('input', () => {
    $('#cfgResolved').textContent = resolveEndpoint($('#cfgUrl').value) || '—';
  });
  $('#cfgTemp').addEventListener('input', () => { $('#tempOut').textContent = Number($('#cfgTemp').value).toFixed(1); });
}



/* -------------------------------------------------------------------------- *
 * Footer contact sheet — shared chrome, posts to the same relay as other AIKit apps.
 * -------------------------------------------------------------------------- */
/** Open the contact sheet and focus its first field. */
function openContact() {
  const sheet = $('#contactSheet');
  if (!sheet) return;
  const status = $('#contactStatus');
  status.hidden = true;
  status.textContent = '';
  status.className = 'cStatus fine';
  sheet.hidden = false;
  const name = $('#cfName');
  if (name) name.focus();
}

/** Close the contact sheet. */
function closeContact() {
  const sheet = $('#contactSheet');
  if (sheet) sheet.hidden = true;
}

/** Validate the contact form and POST it to the AIKit relay. */
async function submitContact(ev) {
  ev.preventDefault();
  const form = $('#contactForm');
  const btn = $('#cfSend');
  if (!form || !btn || btn.disabled) return;
  const status = $('#contactStatus');
  const say = (msg, ok) => {
    status.hidden = false;
    status.textContent = msg;
    status.className = 'cStatus fine ' + (ok ? 'ok' : 'err');
  };
  const name = $('#cfName').value.trim();
  const email = $('#cfEmail').value.trim();
  const message = $('#cfMessage').value.trim();
  if (!name) { say(t('contact.needName'), false); return; }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { say(t('contact.needEmail'), false); return; }
  if (message.length < 10) { say(t('contact.tooShort'), false); return; }

  btn.disabled = true;
  const label = btn.querySelector('span');
  const before = label ? label.textContent : '';
  if (label) label.textContent = t('contact.sending');
  const body = new URLSearchParams({
    name: name, email: email, message: message,
    /* honeypot: bots fill this hidden field, humans never see it */
    website: form.querySelector('[name="website"]').value || ''
  });
  try {
    const res = await fetch('https://jctansg.alwaysdata.net/contact/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: body
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.ok) { form.reset(); say(t('contact.sent'), true); }
    else say(t('contact.failed'), false);
  } catch (e) { say(t('contact.failed'), false); }
  finally { btn.disabled = false; if (label) label.textContent = before; }
}

/* -------------------------------------------------------------------------- *
 * Language picker — shared by the twelve localized pages.
 * -------------------------------------------------------------------------- */
/**
 * Wire #langSelect: mark the current page, toggle the menu, and navigate when
 * a language is chosen. Escape and outside clicks close the menu.
 */
function wireChrome() {
  const select = $('#langSelect');
  if (!select) return;
  const btn = select.querySelector('.lang-btn');
  const menu = select.querySelector('.lang-menu');
  const items = Array.from(menu.querySelectorAll('li'));
  const full = btn.querySelector('.lang-full');
  const code = btn.querySelector('.lang-code');
  const current = location.pathname.split('/').pop() || 'index.html';
  items.forEach(li => {
    const on = li.dataset.value === current;
    li.setAttribute('aria-selected', String(on));
    if (on) { full.textContent = li.dataset.full; code.textContent = li.dataset.code; }
  });
  const close = () => { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
  btn.addEventListener('click', e => {
    e.stopPropagation();
    const open = menu.hidden;
    menu.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
  });
  items.forEach(li => li.addEventListener('click', () => { location.href = li.dataset.value; }));
  document.addEventListener('click', e => { if (!select.contains(e.target)) close(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
}

/**
 * Restore state, render views and wire the controls.
 */
function init() {
  applyTheme();
  updateAiChrome();
  adaptLangChips();
  syncLangChips();
  syncGenderChips();
  if (S.entry) { $('#entry').value = S.entry; }
  updateCharCount();
  if (S.match) {
    S.match.curating = false;
    renderMatch();
  }
  renderShortlist();
  updateShortlistChrome();
  wire();
  wireChrome();
}

init();
