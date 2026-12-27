import { useEffect, useRef, useState } from 'react';
import { registerModal } from '../lib/modalRegistry';
import { fetchEdition, TAFSIR_EDITIONS, TRANSLATION_EDITIONS } from '../lib/tafsirFetch';
import {
  ayahKey,
  loadHifz,
  loadNotes,
  loadTafsirEdition,
  saveHifz,
  saveNotes,
  saveTafsirEdition,
} from '../lib/storage';

interface Props {
  surah: number;
  ayah: number;
  onClose: () => void;
}

const GENERAL_EDITIONS = TAFSIR_EDITIONS.filter((item) => item.group === 'general');
const SHIA_EDITIONS = TAFSIR_EDITIONS.filter((item) => item.group === 'shia');

export function AyahInfoModal({ surah, ayah, onClose }: Props) {
  // Register this modal so the Android back button can close it.
  useEffect(() => registerModal(onClose), [onClose]);
  const [translation, setTranslation] = useState<string>('');
  const [tafsir, setTafsir] = useState<string>('');
  const [translationLoading, setTranslationLoading] = useState(true);
  const [tafsirLoading, setTafsirLoading] = useState(true);
  const translationTimedOutRef = useRef(false);
  const tafsirTimedOutRef = useRef(false);
  const [translationError, setTranslationError] = useState<string | null>(null);
  const [tafsirError, setTafsirError] = useState<string | null>(null);
  const [translationRetry, setTranslationRetry] = useState(0);
  const [tafsirRetry, setTafsirRetry] = useState(0);
  const [edition, setEdition] = useState<string>(loadTafsirEdition);
  const [translationEdition, setTranslationEdition] = useState<string>(() => localStorage.getItem('tafsir-translation-edition') || 'en.sahih');
  const [note, setNote] = useState<string>(() => loadNotes()[ayahKey(surah, ayah)] ?? '');
  const [noteSaved, setNoteSaved] = useState(false);
  const [inHifz, setInHifz] = useState<boolean>(() =>
    loadHifz().some((item) => item.surah === surah && item.ayah === ayah),
  );

  // Fetch the translation on its own, so a retry only re-runs this part.
  useEffect(() => {
    const controller = new AbortController();
    translationTimedOutRef.current = false;
    const timeout = window.setTimeout(() => {
      translationTimedOutRef.current = true;
      controller.abort();
    }, 15000);

    setTranslationLoading(true);
    setTranslationError(null);

    fetchEdition(surah, ayah, translationEdition, controller.signal)
      .then((t) => {
        if (controller.signal.aborted) {
          if (translationTimedOutRef.current) {
            setTranslationError('انتهت مهلة الاتصال. تحقق من الإنترنت وأعد المحاولة.');
            setTranslationLoading(false);
          }
          return;
        }
        if (t.ok && t.text) {
          setTranslation(t.text);
          setTranslationError(null);
        } else {
          setTranslationError(
            t.error === 'TIMEOUT'
              ? 'انتهت مهلة الاتصال. تحقق من الإنترنت وأعد المحاولة.'
              : t.error || 'لا توجد بيانات متاحة.',
          );
        }
      })
      .catch(() => {
        if (controller.signal.aborted && !translationTimedOutRef.current) return;
        setTranslationError(
          translationTimedOutRef.current
            ? 'انتهت مهلة الاتصال. تحقق من الإنترنت وأعد المحاولة.'
            : 'تعذّر جلب البيانات.',
        );
      })
      .finally(() => {
        if (translationTimedOutRef.current || !controller.signal.aborted) {
          setTranslationLoading(false);
        }
      });

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [surah, ayah, translationEdition, translationRetry]);

  // Fetch the tafsir on its own, so a retry only re-runs this part.
  useEffect(() => {
    const controller = new AbortController();
    tafsirTimedOutRef.current = false;
    const timeout = window.setTimeout(() => {
      tafsirTimedOutRef.current = true;
      controller.abort();
    }, 15000);

    setTafsirLoading(true);
    setTafsirError(null);

    fetchEdition(surah, ayah, edition, controller.signal)
      .then((tf) => {
        if (controller.signal.aborted) {
          if (tafsirTimedOutRef.current) {
            setTafsirError('انتهت مهلة الاتصال. تحقق من الإنترنت وأعد المحاولة.');
            setTafsirLoading(false);
          }
          return;
        }
        if (tf.ok && tf.text) {
          setTafsir(tf.text);
          setTafsirError(null);
        } else {
          setTafsirError(
            tf.error === 'TIMEOUT'
              ? 'انتهت مهلة الاتصال. تحقق من الإنترنت وأعد المحاولة.'
              : tf.error || 'لا توجد بيانات متاحة.',
          );
        }
      })
      .catch(() => {
        if (controller.signal.aborted && !tafsirTimedOutRef.current) return;
        setTafsirError(
          tafsirTimedOutRef.current
            ? 'انتهت مهلة الاتصال. تحقق من الإنترنت وأعد المحاولة.'
            : 'تعذّر جلب البيانات.',
        );
      })
      .finally(() => {
        if (tafsirTimedOutRef.current || !controller.signal.aborted) {
          setTafsirLoading(false);
        }
      });

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [surah, ayah, edition, tafsirRetry]);

  // Reset note/hifz state when the ayah changes.
  useEffect(() => {
    setNote(loadNotes()[ayahKey(surah, ayah)] ?? '');
    setNoteSaved(false);
    setInHifz(loadHifz().some((item) => item.surah === surah && item.ayah === ayah));
  }, [surah, ayah]);

  const tafsirLabel = TAFSIR_EDITIONS.find((item) => item.id === edition)?.label ?? 'الميسر';

  const changeEdition = (id: string) => {
    setEdition(id);
    saveTafsirEdition(id);
  };

  const changeTranslation = (id: string) => {
    setTranslationEdition(id);
    try {
      localStorage.setItem('tafsir-translation-edition', id);
    } catch (err) {
      console.warn(err);
      /* ignore */
    }
  };

  const saveNote = () => {
    const notes = loadNotes();
    const key = ayahKey(surah, ayah);
    if (note.trim()) notes[key] = note.trim();
    else delete notes[key];
    saveNotes(notes);
    setNoteSaved(true);
  };

  const toggleHifz = () => {
    const items = loadHifz();
    const exists = items.some((item) => item.surah === surah && item.ayah === ayah);
    const next = exists
      ? items.filter((item) => !(item.surah === surah && item.ayah === ayah))
      : [...items, { surah, ayah, step: 0, due: 0 }];
    saveHifz(next);
    setInHifz(!exists);
  };

  // Retry only the parts that failed; keep any already loaded text.
  const retryFailed = () => {
    if (translationError) setTranslationRetry((c) => c + 1);
    if (tafsirError) setTafsirRetry((c) => c + 1);
  };

  const loading = translationLoading || tafsirLoading;

  return (
    <div className="read-confirm-overlay" onClick={onClose}>
      <div className="read-confirm-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560, textAlign: 'right' }}>
        <h3 className="ayah-info-title">سورة({surah}) - آية({ayah})</h3>
        <label className="info-tafsir-select">
          <span>الترجمة:</span>
          <div className="select-wrap">
            <select className="surah-select" value={translationEdition} onChange={(e) => changeTranslation(e.target.value)}>
              {TRANSLATION_EDITIONS.map((item) => (
                <option key={item.id} value={item.id}>{item.label}</option>
              ))}
            </select>
          </div>
        </label>
        <label className="info-tafsir-select">
          <span>مصدر التفسير:</span>
          <div className="select-wrap">
            <select className="surah-select" value={edition} onChange={(e) => changeEdition(e.target.value)}>
            <optgroup label="تفاسير السنة">
              {GENERAL_EDITIONS.map((item) => (
                <option key={item.id} value={item.id}>{item.label}</option>
              ))}
            </optgroup>
            <optgroup label="تفاسير الشيعة">
              {SHIA_EDITIONS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </optgroup>
            </select>
          </div>
        </label>
        {loading && <p>جارٍ التحميل…</p>}
        {!loading && (
          <>
            <p><strong>الترجمة (English):</strong></p>
            {translationError ? <p dir="rtl">{translationError}</p> : <p className="ayah-info-translation" dir="ltr">{translation}</p>}
            <p><strong>التفسير ({tafsirLabel}):</strong></p>
            {tafsirError ? <p dir="rtl">{tafsirError}</p> : <p className="ayah-info-tafsir" dir="rtl">{tafsir}</p>}
            {(translationError || tafsirError) && (
              <div className="read-confirm-actions read-confirm-actions-left" style={{ marginTop: 8 }}>
                <button type="button" className="mode-btn" onClick={retryFailed}>إعادة المحاولة</button>
              </div>
            )}
          </>
        )}
        <div className="info-note-box">
          <label htmlFor="ayah-note-input"><strong>ملاحظة على الآية:</strong></label>
          <textarea
            id="ayah-note-input"
            className="info-note-input"
            rows={2}
            value={note}
            onChange={(e) => { setNote(e.target.value); setNoteSaved(false); }}
            placeholder="اكتب ملاحظتك هنا…"
          />
          <div className="info-note-actions info-note-actions-centered">
            <button type="button" className="mode-btn" onClick={saveNote}>حفظ الملاحظة</button>
            {noteSaved && <span className="info-note-saved">تم الحفظ</span>}
            <button
              type="button"
              className={`mode-btn${inHifz ? ' is-active' : ''}`}
              onClick={toggleHifz}
              aria-pressed={inHifz}
            >
              {inHifz ? 'إزالة من مراجعة الحفظ' : 'إضافة إلى مراجعة الحفظ'}
            </button>
          </div>
        </div>
        <div className="read-confirm-actions read-confirm-actions-left">
          <button type="button" className="mode-btn" onClick={onClose}>إغلاق</button>
        </div>
      </div>
    </div>
  );
}