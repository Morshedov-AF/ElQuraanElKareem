import { SearchIcon } from './Icons';
import { formatNumber } from '../lib/arabic';

export function BookSearchRow({
  draft,
  onDraftChange,
  onSearch,
  onPrev,
  onNext,
  resultIndex,
  total,
  searching = false,
  inputId,
  placeholder = 'اكتب كلمة…',
  ariaLabel = 'بحث',
  children,
}: {
  draft: string;
  onDraftChange: (value: string) => void;
  onSearch: () => void;
  onPrev: () => void;
  onNext: () => void;
  resultIndex: number;
  total: number;
  searching?: boolean;
  inputId?: string;
  placeholder?: string;
  ariaLabel?: string;
  children?: React.ReactNode;
}) {
  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      onSearch();
    }
  };

  return (
    <div className="mafatih-search-row" role="search" aria-label={ariaLabel}>
      <div className="mafatih-search-input-wrap">
        <input
          id={inputId}
          type="search"
          className="ayah-jump-input mafatih-search-input"
          placeholder={placeholder}
          value={draft}
          onChange={(event) => onDraftChange(event.target.value)}
          onKeyDown={handleKeyDown}
          autoComplete="off"
        />
        <button
          type="button"
          className="mafatih-search-submit"
          onClick={onSearch}
          aria-label="بدء البحث"
        >
          <SearchIcon size={16} />
        </button>
      </div>
      {children}
      <button type="button" className="mafatih-page-nav-btn" onClick={onPrev} aria-label="النتيجة السابقة">
        ‹
      </button>
      <span className="mafatih-search-count">
        {total > 0 ? `${formatNumber(resultIndex + 1)} / ${formatNumber(total)}` : '0'}
      </span>
      <button type="button" className="mafatih-page-nav-btn" onClick={onNext} aria-label="النتيجة التالية">
        ›
      </button>
      {searching && <span className="mafatih-search-hint app-instruction">جارٍ البحث…</span>}
    </div>
  );
}
