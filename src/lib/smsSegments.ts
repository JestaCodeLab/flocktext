/**
 * SMS length maths. Keep in sync with api/utils/smsSegments.js.
 * GSM-7 ("plain"): 160 chars per SMS, 153 per part when split.
 * One non-GSM character (curly quote, emoji, ɛ/ɔ) makes the whole message unicode: 70 / 67.
 */
const GSM_BASIC = new Set(
  '@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&\'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà'.split(''),
);
const GSM_EXTENDED = new Set('^{}\\[~]|€'.split(''));

export const UNICODE_MAX_CHARS = 402;

export type SmsInfo = {
  encoding: 'gsm' | 'unicode';
  length: number;
  perSingle: number;
  perPart: number;
  segments: number;
};

export function analyzeSms(body: string): SmsInfo {
  let length = 0;
  let info: Omit<SmsInfo, 'segments' | 'length'> = { encoding: 'gsm', perSingle: 160, perPart: 153 };
  for (const ch of body) {
    if (GSM_BASIC.has(ch)) length += 1;
    else if (GSM_EXTENDED.has(ch)) length += 2;
    else {
      info = { encoding: 'unicode', perSingle: 70, perPart: 67 };
      length = body.length;
      break;
    }
  }
  const segments = length <= info.perSingle ? 1 : Math.ceil(length / info.perPart);
  return { ...info, length, segments };
}

export const countSegments = (body: string) => analyzeSms(body).segments;
export const isOverUnicodeLimit = (body: string) => body.length > UNICODE_MAX_CHARS && analyzeSms(body).encoding === 'unicode';

// Swap look-alike "smart" characters for their plain GSM equivalents.
export function plainifyText(text: string) {
  return text
    .replace(/[\u2018\u2019\u201B\u2032]/g, "'")
    .replace(/[\u201C\u201D\u201F\u2033]/g, '"')
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[\u00A0\u2009\u200A\u202F]/g, ' ')
    .replace(/[\u200B\u200C\u200D\uFEFF]/g, '');
}
