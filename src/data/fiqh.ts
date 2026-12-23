/** Content of the «الفقه» section: acts of worship per Sayyid Ali Khamenei, with a comparison table. */

export interface FiqhContent {
  verse: string;
  verseRef: string;
  differenceTitle: string;
  conclusionTitle: string;
  /** Conclusion text; `{name}` is replaced with the selected reference name. */
  conclusion: string;
  dua: string;
}

export const FIQH: FiqhContent = {
  verse: '﴿إِنَّ الصَّلَاةَ كَانَتْ عَلَى الْمُؤْمِنِينَ كِتَابًا مَّوْقُوتًا﴾',
  verseRef: 'النساء: 103',
  differenceTitle: 'نقاط الخلاف',
  conclusionTitle: 'خاتمة',
  conclusion:
    'لا يُغني في الفروض الخاصة والاستثناءات الدقيقة عن مراجعة الرسائل العملية المعتمدة, أو الاستعلام المباشر من مكتب المرجع "{name}" العظام (دام ظله).',
  dua: '﴿رَبَّنَا تَقَبَّلْ مِنَّا إِنَّكَ أَنتَ السَّمِيعُ الْعَلِيمُ﴾',
};
