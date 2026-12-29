import { useEffect, useMemo, useState, type FormEvent } from 'react';
import './DDayCounter.css';

type Exam = {
  id: string;
  name: string;
  date: string; // YYYY-MM-DD
};

const STORAGE_KEY = 'planner.exams';
const DAY_MS = 24 * 60 * 60 * 1000;

const dateFormatter = new Intl.DateTimeFormat('ko-KR', {
  year: 'numeric',
  month: 'long',
  day: 'numeric',
  weekday: 'short',
});

/** 'YYYY-MM-DD'를 UTC가 아닌 로컬 자정 기준 Date로 바꾼다. */
function parseLocalDate(value: string): Date {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function todayString(): string {
  const now = new Date();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${m}-${d}`;
}

/**
 * 'YYYY-MM-DD'를 1970-01-01부터 센 날짜 번호로 바꾼다.
 * Date.UTC는 시간대·서머타임과 무관해서 하루 차이가 항상 정확히 DAY_MS이다.
 * (로컬 자정끼리 빼면 서머타임이나 날짜변경선 이동으로 하루가 23·25시간이거나 통째로 없을 수 있다.)
 */
function toDayNumber(value: string): number {
  const [y, m, d] = value.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / DAY_MS;
}

/** 두 날짜 사이의 달력상 일수. today는 사용자 로컬 기준 오늘(todayString). */
function daysUntil(date: string, today: string): number {
  return toDayNumber(date) - toDayNumber(today);
}

function dDayLabel(days: number): string {
  if (days === 0) return 'D-Day 🔥';
  return days > 0 ? `D-${days}` : `D+${-days}`;
}

function urgency(days: number): 'today' | 'soon' | 'normal' | 'past' {
  if (days === 0) return 'today';
  if (days < 0) return 'past';
  if (days <= 7) return 'soon';
  return 'normal';
}

function loadExams(): Exam[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (e): e is Exam =>
        typeof e?.id === 'string' &&
        typeof e?.name === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(e?.date),
    );
  } catch {
    return [];
  }
}

type ExamEditFormProps = {
  exam: Exam;
  variant: 'hero' | 'item';
  onSave: (name: string, date: string) => void;
  onCancel: () => void;
};

function ExamEditForm({ exam, variant, onSave, onCancel }: ExamEditFormProps) {
  const [name, setName] = useState(exam.name);
  const [date, setDate] = useState(exam.date);

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || !date) return;
    onSave(trimmed, date);
  }

  return (
    <form
      className={`dday__editor dday__editor--${variant}`}
      onSubmit={handleSubmit}
      onKeyDown={(e) => e.key === 'Escape' && onCancel()}
      aria-label={`${exam.name} 수정`}
    >
      <input
        className="dday__input dday__editor-name"
        type="text"
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={40}
        aria-label="시험 이름"
        autoFocus
        required
      />
      <input
        className="dday__input"
        type="date"
        value={date}
        onChange={(e) => setDate(e.target.value)}
        aria-label="시험 날짜"
        required
      />
      <button type="button" className="dday__cancel" onClick={onCancel}>
        취소
      </button>
      <button type="submit" className="dday__add">
        저장
      </button>
    </form>
  );
}

export default function DDayCounter() {
  const [exams, setExams] = useState<Exam[]>(loadExams);
  const [today, setToday] = useState(todayString);
  const [name, setName] = useState('');
  const [date, setDate] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);

  // 저장
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(exams));
  }, [exams]);

  // 자정이 지나면 D-Day를 다시 계산
  useEffect(() => {
    const timer = setInterval(() => setToday(todayString()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const sorted = useMemo(() => {
    const withDays = exams.map((exam) => ({ ...exam, days: daysUntil(exam.date, today) }));
    const upcoming = withDays.filter((e) => e.days >= 0).sort((a, b) => a.days - b.days);
    const past = withDays.filter((e) => e.days < 0).sort((a, b) => b.days - a.days);
    return [...upcoming, ...past];
  }, [exams, today]);

  const featured = sorted[0]?.days >= 0 ? sorted[0] : undefined;
  const rest = featured ? sorted.slice(1) : sorted;

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || !date) return;
    setExams((prev) => [...prev, { id: crypto.randomUUID(), name: trimmed, date }]);
    setName('');
    setDate('');
  }

  function handleRemove(id: string) {
    setExams((prev) => prev.filter((exam) => exam.id !== id));
    if (editingId === id) setEditingId(null);
  }

  function handleUpdate(id: string, newName: string, newDate: string) {
    setExams((prev) =>
      prev.map((exam) => (exam.id === id ? { ...exam, name: newName, date: newDate } : exam)),
    );
    setEditingId(null);
  }

  function renderActions(exam: Exam, hero = false) {
    const mod = hero ? ' dday__icon-btn--hero' : '';
    return (
      <span className={hero ? 'dday__actions dday__actions--hero' : 'dday__actions'}>
        <button
          type="button"
          className={`dday__icon-btn${mod}`}
          onClick={() => setEditingId(exam.id)}
          aria-label={`${exam.name} 수정`}
          title="수정"
        >
          ✎
        </button>
        <button
          type="button"
          className={`dday__icon-btn${mod}`}
          onClick={() => handleRemove(exam.id)}
          aria-label={`${exam.name} 삭제`}
          title="삭제"
        >
          ×
        </button>
      </span>
    );
  }

  return (
    <section className="dday" aria-labelledby="dday-title">
      <h2 id="dday-title" className="dday__title">
        🎯 시험 D-Day
      </h2>

      {featured && editingId === featured.id ? (
        <ExamEditForm
          exam={featured}
          variant="hero"
          onSave={(n, d) => handleUpdate(featured.id, n, d)}
          onCancel={() => setEditingId(null)}
        />
      ) : featured ? (
        <div className={`dday__hero dday__hero--${urgency(featured.days)}`}>
          <span className="dday__hero-label">가장 가까운 시험</span>
          <strong className="dday__hero-count">{dDayLabel(featured.days)}</strong>
          <span className="dday__hero-name">{featured.name}</span>
          <span className="dday__hero-date">
            {dateFormatter.format(parseLocalDate(featured.date))}
          </span>
          {featured.days === 0 && <span className="dday__hero-cheer">오늘이에요! 화이팅 💪</span>}
          {renderActions(featured, true)}
        </div>
      ) : (
        <div className="dday__empty">
          <span className="dday__empty-icon" aria-hidden="true">
            🗓️
          </span>
          <p>다가오는 시험이 없어요.</p>
          <p className="dday__empty-hint">아래에서 시험을 추가해 보세요.</p>
        </div>
      )}

      {rest.length > 0 && (
        <ul className="dday__list">
          {rest.map((exam) =>
            editingId === exam.id ? (
              <li key={exam.id}>
                <ExamEditForm
                  exam={exam}
                  variant="item"
                  onSave={(n, d) => handleUpdate(exam.id, n, d)}
                  onCancel={() => setEditingId(null)}
                />
              </li>
            ) : (
              <li key={exam.id} className={`dday__item dday__item--${urgency(exam.days)}`}>
                <span className="dday__badge">{dDayLabel(exam.days)}</span>
                <span className="dday__item-text">
                  <span className="dday__item-name">{exam.name}</span>
                  <span className="dday__item-date">
                    {dateFormatter.format(parseLocalDate(exam.date))}
                  </span>
                </span>
                {renderActions(exam)}
              </li>
            ),
          )}
        </ul>
      )}

      <form className="dday__form" onSubmit={handleSubmit}>
        <input
          className="dday__input"
          type="text"
          placeholder="시험 이름 (예: 정보처리기사 필기)"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={40}
          aria-label="시험 이름"
          required
        />
        <input
          className="dday__input dday__input--date"
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          aria-label="시험 날짜"
          required
        />
        <button type="submit" className="dday__add">
          추가
        </button>
      </form>
    </section>
  );
}
