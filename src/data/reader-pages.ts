import { DIVINE_NAMES } from './misc';

export type SpecialPageId = 'names' | 'dua' | 'symbols';

export interface SpecialReaderPage {
  id: SpecialPageId;
  /** Shown in the surah picker without a number. */
  label: string;
  /** Whether the page comes before Al-Fatiha or after An-Nas. */
  position: 'before' | 'after';
  title: string;
  subtitle: string;
}

/** Extra reading pages that are not surahs and are not part of search. */
export const SPECIAL_READER_PAGES: SpecialReaderPage[] = [
  {
    id: 'names',
    label: 'أسماء الله الحسنى',
    position: 'before',
    title: 'أسماء الله الحسنى',
    subtitle: `${DIVINE_NAMES.length} اسمًا`,
  },
  {
    id: 'dua',
    label: 'دعاء ختم القرآن',
    position: 'after',
    title: 'دعاء ختم القرآن',
    subtitle: 'دعاء الإمام علي بن الحسين زين العابدين (عليه السلام)',
  },
  {
    id: 'symbols',
    label: 'معاني رموز القرآن',
    position: 'after',
    title: 'معاني الرموز المستخدمة في نص القرآن',
    subtitle: 'علامات الوقف والضبط في المصحف',
  },
];

export const DIVINE_NAMES_LIST = DIVINE_NAMES;

export interface QuranSymbol {
  /** The mark as it appears in the Uthmani text. */
  glyph: string;
  name: string;
  meaning: string;
}

/** Marks that occur in the bundled Uthmani Quran text. */
export const QURAN_SYMBOLS: QuranSymbol[] = [
  {
    glyph: 'ۘ',
    name: 'مـ — الوقف اللازم',
    meaning: 'يجب الوقف هنا. الوصل قد يوهم معنى غير المراد.',
  },
  {
    glyph: 'ۖ',
    name: 'صلى — الوقف جائز والوصل أولى',
    meaning: 'يجوز الوقف والوصل، والوصل أفضل.',
  },
  {
    glyph: 'ۗ',
    name: 'قلى — الوقف جائز والوقف أولى',
    meaning: 'يجوز الوقف والوصل، والوقف أفضل.',
  },
  {
    glyph: 'ۚ',
    name: 'ج — الوقف جائز',
    meaning: 'يجوز الوقف والوصل على السواء.',
  },
  {
    glyph: 'ۙ',
    name: 'لا — لا تقف هنا',
    meaning: 'الوقف ممنوع هنا؛ لأن الكلام بعده مرتبط بما قبله.',
  },
  {
    glyph: 'ۛ',
    name: 'ثلاث نقاط — تعانق الوقف',
    meaning: 'تقف على أحد الموضعين ولا تقف على كليهما.',
  },
  {
    glyph: '۩',
    name: 'علامة السجدة',
    meaning: 'هذا موضع سجدة التلاوة.',
  },
  {
    glyph: '۞',
    name: 'علامة الحزب',
    meaning: 'بداية الحزب أو ربعه.',
  },
  {
    glyph: '۟',
    name: 'الصفر المستدير',
    meaning: 'فوق حرف زائد لا يُنطق في الوصل ولا في الوقف، مثل ألف «قالوا».',
  },
  {
    glyph: '۠',
    name: 'الصفر المستطيل',
    meaning: 'فوق ألف تُنطق عند الوقف وتسقط عند الوصل، مثل «أنا».',
  },
  {
    glyph: 'ۢ ۭ',
    name: 'الميم الصغيرة',
    meaning: 'إقلاب النون الساكنة أو التنوين ميمًا مخفاة مع الغنة، مثل «من بعد».',
  },
  {
    glyph: 'ۥ ۦ',
    name: 'الواو والياء الصغيرتان',
    meaning: 'صلة هاء الضمير: تُمد حركة الهاء بصوت خفيف، مثل «له» و«به».',
  },
  {
    glyph: 'ۧ',
    name: 'الياء الصغيرة',
    meaning: 'ياء محذوفة في الرسم تُنطق، مثل «النبيين» و«إبراهيم».',
  },
  {
    glyph: 'ۨ',
    name: 'النون الصغيرة',
    meaning: 'نون محذوفة في الرسم تُنطق، مثل «نُنجي».',
  },
  {
    glyph: 'ۣ',
    name: 'السين الصغيرة تحت الصاد',
    meaning: 'الحرف يُقرأ سينًا، مثل «المصيطرون».',
  },
  {
    glyph: 'ۜ',
    name: 'السين الصغيرة فوق الحرف',
    meaning: 'تدل على السكت اللطيف من غير تنفس، مثل «عوجا» و«مرقدنا». وفوق الصاد تدل على قراءتها سينًا، مثل «يبصط».',
  },
  {
    glyph: 'ٰ',
    name: 'الألف الصغيرة (الخنجرية)',
    meaning: 'ألف محذوفة في الرسم تُنطق مدًّا طبيعيًّا، مثل «الرحمن».',
  },
  {
    glyph: 'ٓ',
    name: 'المدّة',
    meaning: 'مدّ أطول من المد الطبيعي: متصل أو منفصل أو لازم، مثل «الضالين».',
  },
  {
    glyph: '۪',
    name: 'علامة الإمالة',
    meaning: 'تحت الراء في «مجراها»: تُمال فتحة الراء قليلًا نحو الكسرة.',
  },
  {
    glyph: '۫',
    name: 'علامة الإشمام',
    meaning: 'في «تأمنا»: تُضم الشفتان قليلًا بعد تسكين الحرف من غير صوت.',
  },
  {
    glyph: '۬',
    name: 'علامة التسهيل',
    meaning: 'فوق الهمزة الثانية في «أعجمي»: تُقرأ بين الهمزة والألف.',
  },
];
