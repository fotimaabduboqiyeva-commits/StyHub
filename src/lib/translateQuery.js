// A small Uzbek and Russian word list, so common searches also work in English-only sources.
// Words that are not listed are searched exactly as typed.
const WORDS = {
  // O‘zbekcha
  gul: 'flower', gullar: 'flowers', atirgul: 'rose', daraxt: 'tree', 'o‘rmon': 'forest', 'tog‘': 'mountain',
  'tog‘lar': 'mountains', dengiz: 'sea', daryo: 'river', 'ko‘l': 'lake', osmon: 'sky', quyosh: 'sun', oy: 'moon',
  yulduz: 'star', tabiat: 'nature', bahor: 'spring', yoz: 'summer', kuz: 'autumn', qish: 'winter', qor: 'snow',
  'yomg‘ir': 'rain', mushuk: 'cat', it: 'dog', kuchuk: 'puppy', ot: 'horse', qush: 'bird', baliq: 'fish',
  kapalak: 'butterfly', sher: 'lion', ayiq: 'bear', quyon: 'rabbit', hayvon: 'animal', hayvonlar: 'animals',
  mashina: 'car', velosiped: 'bicycle', samolyot: 'airplane', poyezd: 'train', kema: 'ship', uy: 'house',
  xona: 'room', yotoqxona: 'bedroom', oshxona: 'kitchen', mehmonxona: 'living room', 'bog‘': 'garden',
  shahar: 'city', qishloq: 'village', 'ko‘cha': 'street', maktab: 'school', masjid: 'mosque', kitob: 'book',
  kiyim: 'clothes', 'ko‘ylak': 'dress', poyabzal: 'shoes', sumka: 'bag', soat: 'watch', 'ko‘zoynak': 'glasses',
  taqinchoq: 'jewelry', uzuk: 'ring', soch: 'hair', 'bo‘yanish': 'makeup', ovqat: 'food', taom: 'food',
  taomlar: 'food', osh: 'plov', non: 'bread', tort: 'cake', shirinlik: 'dessert', meva: 'fruit',
  olma: 'apple', uzum: 'grapes', sabzavot: 'vegetables', choy: 'tea', qahva: 'coffee', muzqaymoq: 'ice cream',
  telefon: 'phone', kompyuter: 'computer', rasm: 'painting', 'san’at': 'art', musiqa: 'music', sayohat: 'travel',
  plyaj: 'beach', bola: 'child', bolalar: 'children', qiz: 'girl', ayol: 'woman', erkak: 'man', 'to‘y': 'wedding',
  sport: 'sport', futbol: 'football', 'o‘zbekiston': 'uzbekistan', toshkent: 'tashkent', samarqand: 'samarkand',
  buxoro: 'bukhara', xiva: 'khiva', moda: 'fashion', 'go‘zallik': 'beauty', texnologiya: 'technology',
  fotosurat: 'photography', aksessuar: 'accessories', interyer: 'interior',
  // Русский
  цветы: 'flowers', цветок: 'flower', роза: 'rose', дерево: 'tree', лес: 'forest', горы: 'mountains',
  гора: 'mountain', море: 'sea', река: 'river', озеро: 'lake', небо: 'sky', солнце: 'sun', луна: 'moon',
  природа: 'nature', весна: 'spring', лето: 'summer', осень: 'autumn', зима: 'winter', снег: 'snow',
  дождь: 'rain', кошка: 'cat', кот: 'cat', собака: 'dog', лошадь: 'horse', птица: 'bird', рыба: 'fish',
  бабочка: 'butterfly', животные: 'animals', машина: 'car', самолет: 'airplane', поезд: 'train', дом: 'house',
  комната: 'room', спальня: 'bedroom', кухня: 'kitchen', гостиная: 'living room', сад: 'garden',
  город: 'city', улица: 'street', книга: 'book', одежда: 'clothes', платье: 'dress', обувь: 'shoes',
  сумка: 'bag', часы: 'watch', очки: 'glasses', украшения: 'jewelry', кольцо: 'ring', волосы: 'hair',
  макияж: 'makeup', еда: 'food', хлеб: 'bread', торт: 'cake', десерт: 'dessert', фрукты: 'fruit',
  яблоко: 'apple', овощи: 'vegetables', чай: 'tea', кофе: 'coffee', мороженое: 'ice cream', телефон: 'phone',
  компьютер: 'computer', искусство: 'art', музыка: 'music', путешествия: 'travel', пляж: 'beach',
  дети: 'children', девушка: 'girl', свадьба: 'wedding', спорт: 'sport', футбол: 'football',
  узбекистан: 'uzbekistan', ташкент: 'tashkent', самарканд: 'samarkand', мода: 'fashion',
}

/**
 * Lower case without accents or apostrophes, so both Uzbek alphabets match:
 * "tog'", "tog‘" and "toğ" are the same word, as are "shahar" and "şahar".
 */
export const simplify = (text) =>
  String(text)
    .normalize('NFC')
    .toLowerCase()
    // These two stand for digraphs; ö and ğ only need their accents removed below.
    .replace(/ş/g, 'sh')
    .replace(/ç/g, 'ch')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/['’‘ʻʼ`´]/g, '')
    .trim()

const INDEX = new Map(Object.entries(WORDS).map(([word, english]) => [simplify(word), english]))

/** The English form of a listed word (also with the Uzbek plural "-lar"), otherwise null. */
export function translateWord(word) {
  const key = simplify(word)
  return INDEX.get(key) ?? (key.endsWith('lar') ? (INDEX.get(key.slice(0, -3)) ?? null) : null)
}

export const toEnglish = (query) =>
  query
    .trim()
    .split(/\s+/)
    .map((word) => translateWord(word) ?? word)
    .join(' ')
