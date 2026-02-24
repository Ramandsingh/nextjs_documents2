'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useReceipts } from '@/app/context/receipt-context';
import { useAuth } from '@/app/context/auth-context';
import { processReceipts } from '@/app/actions';
import { VerifyRow } from '@/lib/types';
import * as XLSX from 'xlsx';

// ── Expense Categories (matching Thakral One Expense Claim Template) ──
const EXPENSE_CATEGORY_GROUPS: { group: string; items: string[] }[] = [
  {
    group: 'Transport',
    items: [
      'Air-ticket',
      'Airport Tax',
      'Local Transport',
    ],
  },
  {
    group: 'Accommodation',
    items: [
      'Hotel / Accommodation',
      'Hotel - Laundry',
      'Hotel - Meals',
      'Hotel - Telephone / Internet',
      'Hotel - Transport',
    ],
  },
  {
    group: 'Meals & Entertainment',
    items: [
      'Meals',
      'Entertainment',
    ],
  },
  {
    group: 'Other',
    items: [
      'Gifts',
      'Laundry',
      'Telephone / Internet',
      'VISA',
      'Per Diem',
      'Miscellaneous',
    ],
  },
];

// Flat list for searching
const EXPENSE_CATEGORIES = EXPENSE_CATEGORY_GROUPS.flatMap((g) => g.items);

// ── All World Currencies ──
const CURRENCIES = [
  'AED', 'AFN', 'ALL', 'AMD', 'ANG', 'AOA', 'ARS', 'AUD', 'AWG', 'AZN',
  'BAM', 'BBD', 'BDT', 'BGN', 'BHD', 'BIF', 'BMD', 'BND', 'BOB', 'BRL',
  'BSD', 'BTN', 'BWP', 'BYN', 'BZD', 'CAD', 'CDF', 'CHF', 'CLP', 'CNY',
  'COP', 'CRC', 'CUP', 'CVE', 'CZK', 'DJF', 'DKK', 'DOP', 'DZD', 'EGP',
  'ERN', 'ETB', 'EUR', 'FJD', 'FKP', 'GBP', 'GEL', 'GHS', 'GIP', 'GMD',
  'GNF', 'GTQ', 'GYD', 'HKD', 'HNL', 'HRK', 'HTG', 'HUF', 'IDR', 'ILS',
  'INR', 'IQD', 'IRR', 'ISK', 'JMD', 'JOD', 'JPY', 'KES', 'KGS', 'KHR',
  'KMF', 'KPW', 'KRW', 'KWD', 'KYD', 'KZT', 'LAK', 'LBP', 'LKR', 'LRD',
  'LSL', 'LYD', 'MAD', 'MDL', 'MGA', 'MKD', 'MMK', 'MNT', 'MOP', 'MRU',
  'MUR', 'MVR', 'MWK', 'MXN', 'MYR', 'MZN', 'NAD', 'NGN', 'NIO', 'NOK',
  'NPR', 'NZD', 'OMR', 'PAB', 'PEN', 'PGK', 'PHP', 'PKR', 'PLN', 'PYG',
  'QAR', 'RON', 'RSD', 'RUB', 'RWF', 'SAR', 'SBD', 'SCR', 'SDG', 'SEK',
  'SGD', 'SHP', 'SLE', 'SOS', 'SRD', 'SSP', 'STN', 'SYP', 'SZL', 'THB',
  'TJS', 'TMT', 'TND', 'TOP', 'TRY', 'TTD', 'TWD', 'TZS', 'UAH', 'UGX',
  'USD', 'UYU', 'UZS', 'VES', 'VND', 'VUV', 'WST', 'XAF', 'XCD', 'XOF',
  'XPF', 'YER', 'ZAR', 'ZMW', 'ZWL',
];

// ── Calendar Date Picker ──
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];
const DAY_LABELS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function parseDateString(dateStr: string): Date {
  // Try parsing "7-Feb-26", "07/02/2026", "2026-02-07", etc.
  const months: Record<string, number> = {
    jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
    jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
  };
  // "7-Feb-26" or "7-Feb-2026"
  const m1 = dateStr.match(/^(\d{1,2})-(\w{3})-(\d{2,4})$/);
  if (m1) {
    const mo = months[m1[2].toLowerCase()];
    let yr = parseInt(m1[3]);
    if (yr < 100) yr += 2000;
    if (mo !== undefined) return new Date(yr, mo, parseInt(m1[1]));
  }
  const d = new Date(dateStr);
  if (!isNaN(d.getTime())) return d;
  return new Date();
}

function formatDateFromObj(d: Date): string {
  const day = d.getDate();
  const monthsShort = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const year = d.getFullYear().toString().slice(-2);
  return `${day}-${monthsShort[d.getMonth()]}-${year}`;
}

function CalendarPicker({
  value,
  onChange,
  onClose,
}: {
  value: string;
  onChange: (val: string) => void;
  onClose: () => void;
}) {
  const selected = parseDateString(value);
  const [viewMonth, setViewMonth] = useState(selected.getMonth());
  const [viewYear, setViewYear] = useState(selected.getFullYear());
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const anchorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (anchorRef.current) {
      const rect = anchorRef.current.getBoundingClientRect();
      const calHeight = 320;
      const spaceBelow = window.innerHeight - rect.bottom;
      const calWidth = Math.min(280, window.innerWidth - 16);
      setPos({
        top: spaceBelow < calHeight && rect.top > spaceBelow ? rect.top - calHeight - 4 : rect.bottom + 4,
        left: Math.max(8, Math.min(rect.left, window.innerWidth - calWidth - 8)),
      });
    }
  }, []);

  // Close on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('[data-calendar]') && !target.closest('[data-calendar-anchor]')) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [onClose]);

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
  const today = new Date();

  const prevMonth = () => {
    if (viewMonth === 0) { setViewMonth(11); setViewYear((y) => y - 1); }
    else setViewMonth((m) => m - 1);
  };
  const nextMonth = () => {
    if (viewMonth === 11) { setViewMonth(0); setViewYear((y) => y + 1); }
    else setViewMonth((m) => m + 1);
  };

  const selectDay = (day: number) => {
    const d = new Date(viewYear, viewMonth, day);
    onChange(formatDateFromObj(d));
    onClose();
  };

  const isSelected = (day: number) =>
    selected.getDate() === day && selected.getMonth() === viewMonth && selected.getFullYear() === viewYear;

  const isToday = (day: number) =>
    today.getDate() === day && today.getMonth() === viewMonth && today.getFullYear() === viewYear;

  return (
    <>
      <div ref={anchorRef} data-calendar-anchor className="w-full h-0" />
      {pos && (
        <div
          data-calendar
          className="fixed bg-white rounded-xl shadow-2xl border border-slate-200 p-3 select-none"
          style={{ top: pos.top, left: pos.left, width: Math.min(280, window.innerWidth - 16), zIndex: 9999 }}
        >
          {/* Month/Year Header */}
          <div className="flex items-center justify-between mb-3">
            <button
              onClick={prevMonth}
              className="p-2.5 sm:p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-700 transition-colors"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <span className="text-sm font-semibold text-slate-800">
              {MONTH_NAMES[viewMonth]} {viewYear}
            </span>
            <button
              onClick={nextMonth}
              className="p-2.5 sm:p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-700 transition-colors"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </div>

          {/* Day Labels */}
          <div className="grid grid-cols-7 mb-1">
            {DAY_LABELS.map((d) => (
              <div key={d} className="text-center text-xs font-semibold text-slate-400 uppercase py-1">
                {d}
              </div>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-0.5">
            {/* Empty cells before first day */}
            {Array.from({ length: firstDayOfWeek }).map((_, i) => (
              <div key={`e-${i}`} />
            ))}
            {/* Day cells */}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const day = i + 1;
              const sel = isSelected(day);
              const td = isToday(day);
              return (
                <button
                  key={day}
                  onClick={() => selectDay(day)}
                  className={`w-8 h-8 mx-auto rounded-lg text-sm font-medium transition-all
                    ${sel
                      ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-md'
                      : td
                      ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-300'
                      : 'text-slate-700 hover:bg-slate-100'
                    }`}
                >
                  {day}
                </button>
              );
            })}
          </div>

          {/* Quick actions */}
          <div className="flex items-center justify-between mt-3 pt-2 border-t border-slate-100">
            <button
              onClick={() => { onChange(formatDateFromObj(today)); onClose(); }}
              className="text-xs font-medium text-emerald-600 hover:text-emerald-700 px-2 py-1 rounded hover:bg-emerald-50 transition-colors"
            >
              Today
            </button>
            <button
              onClick={onClose}
              className="text-xs font-medium text-slate-400 hover:text-slate-600 px-2 py-1 rounded hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </>
  );
}

// ── Searchable Dropdown Component ──
function SearchableSelect({
  value,
  options,
  groups,
  onChange,
  onClose,
  placeholder,
  minWidth,
}: {
  value: string;
  options: string[];
  groups?: { group: string; items: string[] }[];
  onChange: (val: string) => void;
  onClose: () => void;
  placeholder?: string;
  minWidth?: number;
}) {
  const [search, setSearch] = useState('');
  const [highlightIdx, setHighlightIdx] = useState(-1);
  const [dropdownPos, setDropdownPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const filtered = search
    ? options.filter((o) => o.toLowerCase().includes(search.toLowerCase()))
    : options;

  // Position dropdown and focus input
  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.focus();
      const rect = inputRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const dropdownHeight = Math.min(filtered.length * 32 + 8, 256);
      // Show above if not enough space below
      if (spaceBelow < dropdownHeight && rect.top > spaceBelow) {
        setDropdownPos({ top: rect.top - dropdownHeight - 4, left: rect.left, width: rect.width });
      } else {
        setDropdownPos({ top: rect.bottom + 4, left: rect.left, width: rect.width });
      }
    }
  }, []);

  // Recalculate position when filtered list changes
  useEffect(() => {
    if (inputRef.current) {
      const rect = inputRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const dropdownHeight = Math.min(filtered.length * 32 + 8, 256);
      if (spaceBelow < dropdownHeight && rect.top > spaceBelow) {
        setDropdownPos({ top: rect.top - dropdownHeight - 4, left: rect.left, width: rect.width });
      } else {
        setDropdownPos({ top: rect.bottom + 4, left: rect.left, width: rect.width });
      }
    }
    setHighlightIdx(-1);
  }, [search, filtered.length]);

  // Scroll highlighted item into view
  useEffect(() => {
    if (highlightIdx >= 0 && listRef.current) {
      const items = listRef.current.querySelectorAll('[data-option]');
      items[highlightIdx]?.scrollIntoView({ block: 'nearest' });
    }
  }, [highlightIdx]);

  // Scroll current value into view on open
  useEffect(() => {
    if (listRef.current && !search) {
      const currentIdx = options.indexOf(value);
      if (currentIdx >= 0) {
        const items = listRef.current.querySelectorAll('[data-option]');
        items[currentIdx]?.scrollIntoView({ block: 'center' });
      }
    }
  }, [dropdownPos]);

  const select = (val: string) => {
    onChange(val);
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (highlightIdx >= 0 && highlightIdx < filtered.length) {
        select(filtered[highlightIdx]);
      } else if (search.trim()) {
        select(search.trim());
      } else {
        onClose();
      }
    } else if (e.key === 'Escape') {
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIdx((p) => Math.min(filtered.length - 1, p + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIdx((p) => Math.max(0, p - 1));
    }
  };

  return (
    <>
      <input
        ref={inputRef}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={() => {
          setTimeout(() => {
            // If user typed something, use it; otherwise keep original value
            if (search.trim()) {
              onChange(search.trim());
            }
            onClose();
          }, 200);
        }}
        placeholder={placeholder}
        className="w-full px-2 py-1 border-2 border-emerald-400 rounded-md text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-emerald-300 bg-white"
      />
      {dropdownPos && (
        <div
          ref={listRef}
          className="fixed bg-white border border-slate-200 rounded-lg shadow-2xl max-h-64 overflow-auto"
          style={{
            top: dropdownPos.top,
            left: dropdownPos.left,
            width: Math.max(dropdownPos.width, minWidth ?? 200),
            zIndex: 9999,
          }}
        >
          {filtered.length > 0 ? (
            groups && !search ? (
              // Grouped display (no search active)
              (() => {
                let flatIdx = 0;
                return groups.map((g) => {
                  const groupItems = g.items.filter((item) => filtered.includes(item));
                  if (groupItems.length === 0) return null;
                  return (
                    <div key={g.group}>
                      <div className="px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-slate-400 bg-slate-50 sticky top-0">
                        {g.group}
                      </div>
                      {groupItems.map((opt) => {
                        const idx = flatIdx++;
                        return (
                          <div
                            key={opt}
                            data-option
                            onMouseDown={(e) => { e.preventDefault(); select(opt); }}
                            className={`px-4 py-2 text-sm cursor-pointer transition-colors ${
                              idx === highlightIdx
                                ? 'bg-emerald-100 text-emerald-800'
                                : opt === value
                                ? 'bg-emerald-50 text-emerald-700 font-medium'
                                : 'text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {opt}
                          </div>
                        );
                      })}
                    </div>
                  );
                });
              })()
            ) : (
              // Flat display (search active or no groups)
              filtered.map((opt, i) => (
                <div
                  key={opt}
                  data-option
                  onMouseDown={(e) => { e.preventDefault(); select(opt); }}
                  className={`px-3 py-2 text-sm cursor-pointer transition-colors ${
                    i === highlightIdx
                      ? 'bg-emerald-100 text-emerald-800'
                      : opt === value
                      ? 'bg-emerald-50 text-emerald-700 font-medium'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {opt}
                </div>
              ))
            )
          ) : (
            <div className="px-3 py-2 text-xs text-slate-400 italic">
              No matches — press Enter to use &quot;{search}&quot;
            </div>
          )}
        </div>
      )}
    </>
  );
}

// ── Live Exchange Rate Popup ──
const POPULAR_CURRENCIES = ['USD', 'EUR', 'GBP', 'AUD', 'SGD', 'JPY', 'CNY', 'PHP', 'INR', 'MYR', 'THB', 'IDR', 'HKD', 'KRW', 'NZD', 'AED', 'CHF', 'CAD'];

const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: '$', EUR: '\u20AC', GBP: '\u00A3', JPY: '\u00A5', AUD: 'A$', CAD: 'C$', CHF: 'Fr',
  CNY: '\u00A5', HKD: 'HK$', SGD: 'S$', NZD: 'NZ$', KRW: '\u20A9', INR: '\u20B9',
  PHP: '\u20B1', THB: '\u0E3F', MYR: 'RM', IDR: 'Rp', AED: 'AED', VND: '\u20AB',
  TWD: 'NT$', BDT: '\u09F3', LKR: 'Rs', ZAR: 'R',
};

function ExchangeRatePopup({
  foreignCurrency,
  baseCurrency,
  rate,
  allRates,
  onClose,
}: {
  foreignCurrency: string;
  baseCurrency: string;
  rate: number;
  allRates: Record<string, number>;
  onClose: () => void;
}) {
  const [foreignAmount, setForeignAmount] = useState('1');
  const [baseAmount, setBaseAmount] = useState(rate > 0 ? rate.toFixed(4) : '0');
  const [activeInput, setActiveInput] = useState<'foreign' | 'base'>('foreign');
  const [liveRate, setLiveRate] = useState(rate);
  const [refreshing, setRefreshing] = useState(false);
  const [lastRefresh, setLastRefresh] = useState(new Date());
  const [pulse, setPulse] = useState(false);
  const [clock, setClock] = useState(new Date());

  // Cross rates for popular currencies (how much 1 unit of foreignCurrency buys)
  const crossRates = POPULAR_CURRENCIES
    .filter((c) => c !== foreignCurrency && c !== baseCurrency)
    .slice(0, 8)
    .map((c) => {
      const foreignPerBase = allRates[foreignCurrency] || 1;
      const cPerBase = allRates[c] || 1;
      // 1 foreign = (cPerBase / foreignPerBase) of c
      const crossRate = foreignPerBase > 0 ? cPerBase / foreignPerBase : 0;
      return { currency: c, rate: crossRate };
    });

  // Auto-refresh every 30s
  useEffect(() => {
    const interval = setInterval(async () => {
      setRefreshing(true);
      try {
        const res = await fetch(`/api/exchange-rates?base=${baseCurrency}&_t=${Date.now()}`);
        if (res.ok) {
          const data = await res.json();
          const foreignPerBase = data.rates?.[foreignCurrency];
          if (foreignPerBase && foreignPerBase > 0) {
            const newRate = 1 / foreignPerBase;
            setLiveRate(newRate);
            setLastRefresh(new Date());
            setPulse(true);
            setTimeout(() => setPulse(false), 600);
          }
        }
      } catch { /* silent */ }
      setRefreshing(false);
    }, 30000);
    return () => clearInterval(interval);
  }, [baseCurrency, foreignCurrency]);

  // Tick clock every second
  useEffect(() => {
    const tick = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(tick);
  }, []);

  // Recalculate when rate changes
  useEffect(() => {
    if (activeInput === 'foreign') {
      const num = parseFloat(foreignAmount);
      if (!isNaN(num) && liveRate > 0) {
        setBaseAmount((num * liveRate).toFixed(4));
      }
    }
  }, [liveRate, activeInput, foreignAmount]);

  const handleForeignChange = (val: string) => {
    setForeignAmount(val);
    setActiveInput('foreign');
    const num = parseFloat(val);
    if (!isNaN(num) && liveRate > 0) {
      setBaseAmount((num * liveRate).toFixed(4));
    } else {
      setBaseAmount('');
    }
  };

  const handleBaseChange = (val: string) => {
    setBaseAmount(val);
    setActiveInput('base');
    const num = parseFloat(val);
    if (!isNaN(num) && liveRate > 0) {
      setForeignAmount((num / liveRate).toFixed(4));
    } else {
      setForeignAmount('');
    }
  };

  const inverseRate = liveRate > 0 ? 1 / liveRate : 0;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center" onClick={onClose}>
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" />

      {/* Popup */}
      <div
        className="relative w-full max-w-sm sm:max-w-lg mx-4 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
        style={{ animation: 'popIn 0.25s cubic-bezier(0.16, 1, 0.3, 1)' }}
      >
        {/* Header gradient */}
        <div className="relative bg-gradient-to-br from-emerald-500 via-teal-500 to-cyan-500 px-4 sm:px-6 pt-4 sm:pt-5 pb-14">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(255,255,255,0.15),transparent_70%)]" />
          <button
            onClick={onClose}
            className="absolute top-3 right-3 p-1.5 rounded-full bg-white/20 hover:bg-white/30 text-white/80 hover:text-white transition-all"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>

          <div className="relative flex items-center justify-between">
            <div>
              <p className="text-emerald-100 text-xs font-medium uppercase tracking-wider mb-1">Live Exchange Rate</p>
              <div className="flex items-center space-x-2">
                <span className="text-white text-2xl font-bold">{foreignCurrency}</span>
                <svg className="w-5 h-5 text-white/60" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3" />
                </svg>
                <span className="text-white text-2xl font-bold">{baseCurrency}</span>
              </div>
            </div>
            <div className="text-right">
              <p className="text-white font-medium text-sm">
                {clock.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
              </p>
              <p className="text-white font-mono text-lg font-bold tabular-nums tracking-wide">
                {clock.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
              </p>
              <div className="flex items-center space-x-1.5 justify-end mt-1">
                {refreshing && (
                  <svg className="w-3 h-3 animate-spin text-white/60" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                )}
                <div className={`w-2 h-2 rounded-full ${refreshing ? 'bg-yellow-300' : 'bg-green-300'} ${!refreshing ? 'animate-pulse' : ''}`} />
                <span className="text-white/80 text-xs font-medium">Daily Rate</span>
              </div>
            </div>
          </div>
        </div>

        {/* Rate card — overlaps header */}
        <div className="bg-white px-4 sm:px-6">
          <div className={`-mt-8 bg-white rounded-xl shadow-lg border border-slate-100 p-4 transition-all duration-300 ${pulse ? 'ring-2 ring-emerald-400 ring-opacity-50' : ''}`}>
            <div className="flex items-center justify-between mb-3">
              <div>
                <p className="text-slate-400 text-xs uppercase tracking-wider font-semibold">1 {foreignCurrency} =</p>
                <p className={`text-2xl sm:text-3xl font-bold text-slate-800 font-mono tracking-tight transition-all duration-300 ${pulse ? 'text-emerald-600' : ''}`}>
                  {liveRate.toFixed(6)}
                  <span className="text-sm sm:text-base font-semibold text-slate-500 ml-1.5">{baseCurrency}</span>
                </p>
              </div>
              <div className="text-right">
                <p className="text-slate-400 text-xs uppercase tracking-wider font-semibold">1 {baseCurrency} =</p>
                <p className="text-lg font-semibold text-slate-600 font-mono">
                  {inverseRate.toFixed(4)}
                  <span className="text-xs font-medium text-slate-400 ml-1">{foreignCurrency}</span>
                </p>
              </div>
            </div>

            {/* Converter */}
            <div className="flex items-end gap-3">
              <div className="flex-1">
                <label className="flex items-center gap-1.5 text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                  <span className="inline-flex items-center justify-center w-5 h-5 rounded bg-slate-200 text-xs font-bold text-slate-600">{CURRENCY_SYMBOLS[foreignCurrency] || '?'}</span>
                  {foreignCurrency}
                </label>
                <input
                  type="number"
                  value={foreignAmount}
                  onChange={(e) => handleForeignChange(e.target.value)}
                  onFocus={() => setActiveInput('foreign')}
                  className={`w-full px-3 py-2.5 bg-slate-50 border rounded-lg font-mono text-base sm:text-sm text-right focus:outline-none focus:ring-2 focus:ring-emerald-300 focus:border-emerald-400 transition-all ${activeInput === 'foreign' ? 'border-emerald-300 bg-emerald-50/30' : 'border-slate-200'}`}
                  placeholder="0.00"
                />
              </div>

              <div className="flex-shrink-0 w-9 h-9 mb-0.5 rounded-full bg-gradient-to-br from-emerald-400 to-teal-400 flex items-center justify-center shadow-sm">
                <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
                </svg>
              </div>

              <div className="flex-1">
                <label className="flex items-center gap-1.5 text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                  <span className="inline-flex items-center justify-center w-5 h-5 rounded bg-slate-200 text-xs font-bold text-slate-600">{CURRENCY_SYMBOLS[baseCurrency] || '?'}</span>
                  {baseCurrency}
                </label>
                <input
                  type="number"
                  value={baseAmount}
                  onChange={(e) => handleBaseChange(e.target.value)}
                  onFocus={() => setActiveInput('base')}
                  className={`w-full px-3 py-2.5 bg-slate-50 border rounded-lg font-mono text-base sm:text-sm text-right focus:outline-none focus:ring-2 focus:ring-emerald-300 focus:border-emerald-400 transition-all ${activeInput === 'base' ? 'border-emerald-300 bg-emerald-50/30' : 'border-slate-200'}`}
                  placeholder="0.00"
                />
              </div>
            </div>
          </div>

          {/* Cross Rates */}
          <div className="mt-4 pb-5">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
              Quick Reference &mdash; 1 {foreignCurrency} in other currencies
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {crossRates.map(({ currency, rate: cr }) => (
                <div
                  key={currency}
                  className="bg-slate-50 hover:bg-emerald-50 rounded-lg px-2 py-1.5 text-center transition-colors cursor-default group"
                >
                  <p className="text-xs font-bold text-slate-400 group-hover:text-emerald-500 transition-colors">{currency}</p>
                  <p className="text-xs font-mono font-semibold text-slate-700 group-hover:text-emerald-700 transition-colors">
                    {cr >= 100 ? cr.toFixed(1) : cr >= 1 ? cr.toFixed(3) : cr.toFixed(5)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>

        <style>{`
          @keyframes popIn {
            0% { opacity: 0; transform: scale(0.95) translateY(10px); }
            100% { opacity: 1; transform: scale(1) translateY(0); }
          }
        `}</style>
      </div>
    </div>
  );
}

// ── Helpers ──
function mapToExpenseCategory(items: { category: string }[], storeName: string): string {
  // Check store name for clues
  const store = storeName.toLowerCase();
  if (/uber|lyft|taxi|cab|grab|bolt|didi/i.test(store)) return 'Local Transport';
  if (/hotel|hilton|marriott|hyatt|sheraton|inn|lodge|motel|airbnb/i.test(store)) return 'Hotel / Accommodation';
  if (/airline|airways|aviation|airport/i.test(store)) return 'Air-ticket';

  const cats = items.map((i) => i.category);
  const freq: Record<string, number> = {};
  for (const c of cats) {
    freq[c] = (freq[c] || 0) + 1;
  }
  const top = Object.entries(freq).sort((a, b) => b[1] - a[1])[0];
  if (!top) return 'Miscellaneous';
  const map: Record<string, string> = {
    'Food': 'Meals',
    'Beverages': 'Meals',
    'Travel & Transportation': 'Local Transport',
    'Services': 'Miscellaneous',
    'Personal Care': 'Miscellaneous',
    'Beauty & Health': 'Miscellaneous',
    'Household Items': 'Miscellaneous',
    'Electronics & Appliances': 'Miscellaneous',
    'Clothing & Accessories': 'Miscellaneous',
    'Stationery': 'Miscellaneous',
    'Entertainment & Media': 'Entertainment',
    'Sports & Outdoors': 'Miscellaneous',
    'Pet Supplies': 'Miscellaneous',
    'Baby Products': 'Miscellaneous',
  };
  return map[top[0]] || 'Miscellaneous';
}

function formatDate(datetime: string): string {
  if (!datetime || datetime === 'unknown') return 'Unknown';
  const d = new Date(datetime.replace(/\./g, '-').replace(/\s+/g, 'T'));
  if (isNaN(d.getTime())) return datetime.split(' ')[0] || datetime;
  const day = d.getDate();
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const month = months[d.getMonth()];
  const year = d.getFullYear().toString().slice(-2);
  return `${day}-${month}-${year}`;
}

// ── Main Page ──
export default function VerifyPage() {
  const router = useRouter();
  const receipts = useReceipts();
  const { processedData, fileUrls } = receipts;
  const [activeIndex, setActiveIndex] = useState(0);
  const [rows, setRows] = useState<VerifyRow[]>([]);
  const [editingCell, setEditingCell] = useState<{ row: number; field: keyof VerifyRow } | null>(null);
  const [editValue, setEditValue] = useState('');
  const [zoom, setZoom] = useState(1);
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [baseCurrency, setBaseCurrency] = useState('AUD');
  const [exchangeRates, setExchangeRates] = useState<Record<string, number>>({});
  const [ratesLoading, setRatesLoading] = useState(false);
  const [ratesLastUpdated, setRatesLastUpdated] = useState('');
  const [showCategorySummary, setShowCategorySummary] = useState(false);
  const [exportLoading, setExportLoading] = useState(false);
  const [employeeName, setEmployeeName] = useState('');
  const [travelFrom, setTravelFrom] = useState('');
  const [travelTo, setTravelTo] = useState('');
  const [projectPurpose, setProjectPurpose] = useState('');
  const [showExportModal, setShowExportModal] = useState(false);
  const [ratePopup, setRatePopup] = useState<{ foreignCurrency: string; rate: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [mobileExportOpen, setMobileExportOpen] = useState(false);
  const [processingCount, setProcessingCount] = useState(0);
  const [processedSoFar, setProcessedSoFar] = useState(0);
  const imageContainerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragCounterRef = useRef(0);
  const mobileExportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [authLoading, isAuthenticated, router]);

  // Close mobile export dropdown on outside click
  useEffect(() => {
    if (!mobileExportOpen) return;
    const handler = (e: MouseEvent) => {
      if (mobileExportRef.current && !mobileExportRef.current.contains(e.target as Node)) {
        setMobileExportOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [mobileExportOpen]);

  // Fetch exchange rates when base currency changes
  useEffect(() => {
    let cancelled = false;
    async function fetchRates() {
      setRatesLoading(true);
      try {
        const res = await fetch(`/api/exchange-rates?base=${baseCurrency}`);
        if (!res.ok) throw new Error('Failed to fetch rates');
        const data = await res.json();
        if (!cancelled) {
          setExchangeRates(data.rates || {});
          setRatesLastUpdated(data.last_updated || '');
        }
      } catch (err) {
        console.error('Exchange rate fetch error:', err);
      } finally {
        if (!cancelled) setRatesLoading(false);
      }
    }
    fetchRates();
    return () => { cancelled = true; };
  }, [baseCurrency]);

  useEffect(() => {
    if (processedData.length === 0) return;
    const built: VerifyRow[] = processedData.map((r, i) => ({
      receiptNo: i + 1,
      date: formatDate(r.datetime),
      category: mapToExpenseCategory(r.items, r.store_name),
      details: r.store_name !== 'unknown' ? r.store_name : 'Unknown Store',
      currency: r.currency !== 'unknown' ? r.currency : 'USD',
      amount: r.total_price,
      exchangeRate: 1,
      baseAmount: r.total_price,
      originalIndex: i,
    }));
    setRows(built);
  }, [processedData]);

  // Recalculate exchange rates + base amounts whenever rates or rows change
  useEffect(() => {
    if (Object.keys(exchangeRates).length === 0) return;
    setRows((prev) =>
      prev.map((row) => {
        if (row.currency === baseCurrency) {
          return { ...row, exchangeRate: 1, baseAmount: row.amount };
        }
        // Rate: how many base currency units per 1 foreign currency unit
        const foreignPerBase = exchangeRates[row.currency];
        if (foreignPerBase && foreignPerBase > 0) {
          const rate = 1 / foreignPerBase;
          return { ...row, exchangeRate: rate, baseAmount: Math.round(row.amount * rate * 100) / 100 };
        }
        return { ...row, exchangeRate: 0, baseAmount: 0 };
      })
    );
  }, [exchangeRates, baseCurrency]);

  // Keyboard navigation (only when not editing)
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (editingCell) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => Math.max(0, prev - 1));
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => Math.min(processedData.length - 1, prev + 1));
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [processedData.length, editingCell]);

  useEffect(() => {
    if (editingCell && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editingCell]);

  useEffect(() => {
    const activeRow = document.querySelector(`[data-row="${activeIndex}"]`);
    activeRow?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [activeIndex]);

  const startEdit = (rowIdx: number, field: keyof VerifyRow) => {
    setEditingCell({ row: rowIdx, field });
    setEditValue(String(rows[rowIdx][field]));
  };

  const updateField = (rowIdx: number, field: keyof VerifyRow, value: string) => {
    setRows((prev) => {
      const updated = [...prev];
      const r = { ...updated[rowIdx] };
      if (field === 'amount') {
        const num = parseFloat(value);
        if (!isNaN(num)) {
          r.amount = Math.round(num * 100) / 100;
          r.baseAmount = Math.round(r.amount * r.exchangeRate * 100) / 100;
        }
      } else if (field === 'receiptNo') {
        const num = parseInt(value);
        if (!isNaN(num)) r.receiptNo = num;
      } else if (field === 'currency') {
        r.currency = value;
        // Recalculate exchange rate for new currency
        if (value === baseCurrency) {
          r.exchangeRate = 1;
          r.baseAmount = r.amount;
        } else {
          const foreignPerBase = exchangeRates[value];
          if (foreignPerBase && foreignPerBase > 0) {
            r.exchangeRate = 1 / foreignPerBase;
            r.baseAmount = Math.round(r.amount * r.exchangeRate * 100) / 100;
          }
        }
      } else {
        (r as Record<string, unknown>)[field] = value;
      }
      updated[rowIdx] = r;
      return updated;
    });
  };

  const commitEdit = () => {
    if (!editingCell) return;
    updateField(editingCell.row, editingCell.field, editValue);
    setEditingCell(null);
  };

  const cancelEdit = () => setEditingCell(null);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') commitEdit();
    else if (e.key === 'Escape') cancelEdit();
  };

  // Export
  const exportCSV = useCallback(() => {
    const header = `Receipt No,Date,Expense Category,Details of Expense,Currency,Amount,Exchange Rate,${baseCurrency} Amount`;
    const csvRows = rows.map(
      (r) => `${r.receiptNo},"${r.date}","${r.category}","${r.details}","${r.currency}",${r.amount},${r.exchangeRate.toFixed(6)},${r.baseAmount.toFixed(2)}`
    );
    const baseTotal = rows.reduce((sum, r) => sum + r.baseAmount, 0);
    csvRows.push(`,"","","Total","","","",${baseTotal.toFixed(2)}`);
    const csv = [header, ...csvRows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `expense_report_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, [rows, baseCurrency]);

  const exportExcel = useCallback(() => {
    const wsData = [
      ['Receipt No', 'Date', 'Expense Category', 'Details of Expense', 'Currency', 'Amount', 'Exchange Rate', `${baseCurrency} Amount`],
      ...rows.map((r) => [r.receiptNo, r.date, r.category, r.details, r.currency, r.amount, r.exchangeRate, r.baseAmount]),
      ['', '', '', 'Total', '', '', '', rows.reduce((sum, r) => sum + r.baseAmount, 0)],
    ];
    const ws = XLSX.utils.aoa_to_sheet(wsData);
    ws['!cols'] = [
      { wch: 12 }, { wch: 12 }, { wch: 28 }, { wch: 30 }, { wch: 10 }, { wch: 15 }, { wch: 14 }, { wch: 15 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Expense Report');
    XLSX.writeFile(wb, `expense_report_${new Date().toISOString().slice(0, 10)}.xlsx`);
  }, [rows, baseCurrency]);

  const exportExpenseClaim = useCallback(async () => {
    setExportLoading(true);
    try {
      const payload = {
        employee_name: employeeName,
        base_currency: baseCurrency,
        travel_from: travelFrom,
        travel_to: travelTo,
        project_purpose: projectPurpose,
        rows: rows.map((r) => ({
          receipt_no: r.receiptNo,
          date: r.date,
          category: r.category,
          details: r.details,
          foreign_currency: r.currency,
          foreign_amount: r.amount,
          exchange_rate: r.exchangeRate,
          base_amount: r.baseAmount,
        })),
      };
      const res = await fetch('/api/export-expense-claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Expense_Claim_${employeeName.replace(/\s+/g, '_') || 'Report'}_${new Date().toISOString().slice(0, 10)}.xlsm`;
      a.click();
      URL.revokeObjectURL(url);
      setShowExportModal(false);
    } catch (err) {
      console.error('Export error:', err);
      alert('Failed to export expense claim. Make sure the receipt processing service is running.');
    } finally {
      setExportLoading(false);
    }
  }, [rows, baseCurrency, employeeName, travelFrom, travelTo, projectPurpose]);

  // ── Add more receipts ──
  const addReceipts = useCallback(async (files: File[]) => {
    if (files.length === 0 || isProcessing) return;
    setIsProcessing(true);
    setProcessingCount(files.length);
    setProcessedSoFar(0);

    try {
      // Process in batches of 4 for parallelism + live progress
      const BATCH_SIZE = 4;
      const allNewData: import('@/lib/types').ReceiptData[] = [];

      for (let i = 0; i < files.length; i += BATCH_SIZE) {
        const batch = files.slice(i, i + BATCH_SIZE);
        const result = await processReceipts(batch);
        allNewData.push(...result.processedData);
        setProcessedSoFar(Math.min(i + BATCH_SIZE, files.length));
      }

      // Append to context
      const updatedData = [...processedData, ...allNewData];
      receipts.setProcessedData(updatedData);

      // Append file URLs
      const newUrls = files.map((f) => URL.createObjectURL(f));
      receipts.setFileUrls([...fileUrls, ...newUrls]);
      receipts.setUploadedFiles([...receipts.uploadedFiles, ...files]);

      // Append rows
      const startNo = rows.length + 1;
      const newRows: VerifyRow[] = allNewData.map((r, i) => {
        const cur = r.currency !== 'unknown' ? r.currency : 'USD';
        let rate = 1;
        if (cur !== baseCurrency && exchangeRates[cur] && exchangeRates[cur] > 0) {
          rate = 1 / exchangeRates[cur];
        }
        return {
          receiptNo: startNo + i,
          date: formatDate(r.datetime),
          category: mapToExpenseCategory(r.items, r.store_name),
          details: r.store_name !== 'unknown' ? r.store_name : 'Unknown Store',
          currency: cur,
          amount: r.total_price,
          exchangeRate: rate,
          baseAmount: Math.round(r.total_price * rate * 100) / 100,
          originalIndex: processedData.length + i,
        };
      });
      setRows((prev) => [...prev, ...newRows]);

      // Jump to first new receipt
      setActiveIndex(processedData.length);
    } catch (e) {
      console.error('Error processing additional receipts:', e);
      alert(e instanceof Error ? e.message : 'Failed to process receipts.');
    } finally {
      setIsProcessing(false);
      setProcessingCount(0);
      setProcessedSoFar(0);
    }
  }, [isProcessing, processedData, fileUrls, rows.length, receipts, baseCurrency, exchangeRates]);

  // Drag & drop handlers for left panel
  const handleDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current++;
    if (e.dataTransfer.types.includes('Files')) {
      setIsDragging(true);
    }
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current--;
    if (dragCounterRef.current === 0) {
      setIsDragging(false);
    }
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = 0;
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files).filter(
      (f) => f.type.startsWith('image/') || f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.heic')
    );
    if (files.length > 0) addReceipts(files);
  }, [addReceipts]);

  const handleFileInput = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) addReceipts(files);
    e.target.value = ''; // Reset so same file can be re-selected
  }, [addReceipts]);

  if (authLoading) {
    return <div className="flex min-h-screen items-center justify-center text-lg">Loading...</div>;
  }

  if (processedData.length === 0) {
    return (
      <div className="flex min-h-screen items-center justify-center flex-col space-y-4">
        <p className="text-slate-600 text-lg">No receipts to verify. Please process receipts first.</p>
        <button
          onClick={() => router.push('/')}
          className="px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-medium"
        >
          Go Back
        </button>
      </div>
    );
  }

  const baseTotal = rows.reduce((sum, r) => sum + r.baseAmount, 0);
  const currentFileUrl = fileUrls[activeIndex] || null;

  // Category summary for the expense claim
  const categorySummary = EXPENSE_CATEGORIES.reduce((acc, cat) => {
    const catRows = rows.filter((r) => r.category === cat);
    if (catRows.length > 0) {
      acc.push({
        category: cat,
        count: catRows.length,
        total: catRows.reduce((sum, r) => sum + r.baseAmount, 0),
      });
    }
    return acc;
  }, [] as { category: string; count: number; total: number }[]);

  // Which fields use dropdown vs text input
  const isDropdownField = (field: keyof VerifyRow) => field === 'category' || field === 'currency';

  return (
    <div className="h-screen flex flex-col bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-50 text-slate-900 overflow-hidden">
      {/* Header */}
      <header className="flex-shrink-0 backdrop-blur-sm bg-white/80 border-b border-slate-200/50 px-3 sm:px-6 py-2 sm:py-3 flex justify-between items-center z-50" style={{ paddingTop: `max(0.5rem, env(safe-area-inset-top, 0px))` }}>
        <div className="flex items-center space-x-2 sm:space-x-4 min-w-0">
          <button
            onClick={() => router.push('/')}
            className="flex items-center space-x-1 sm:space-x-2 text-slate-600 hover:text-slate-900 transition-colors flex-shrink-0"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            <span className="font-medium hidden sm:inline">Back to Dashboard</span>
          </button>
          <div className="h-6 w-px bg-slate-300 hidden sm:block" />
          <h1 className="text-sm sm:text-xl font-bold bg-gradient-to-r from-emerald-600 to-teal-600 bg-clip-text text-transparent truncate">
            <span className="hidden sm:inline">SmartScan Verification</span>
            <span className="sm:hidden">Verify</span>
          </h1>
        </div>
        <div className="flex items-center space-x-1.5 sm:space-x-3 flex-shrink-0">
          {/* Base Currency Selector */}
          <div className="flex items-center space-x-1 sm:space-x-1.5">
            <span className="text-xs font-medium text-slate-500 hidden sm:inline">Base:</span>
            <select
              value={baseCurrency}
              onChange={(e) => setBaseCurrency(e.target.value)}
              className="px-1.5 sm:px-2 py-1.5 text-sm font-mono font-semibold bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-300 focus:border-emerald-400 cursor-pointer"
            >
              {['AUD', 'USD', 'EUR', 'GBP', 'SGD', 'PHP', 'INR', 'JPY', 'CNY', 'MYR', 'THB', 'IDR', 'HKD', 'NZD', 'KRW', 'VND', 'AED', 'CHF', 'CAD', 'BDT', 'LKR', 'NPR', 'TWD', 'BND', 'KHR', 'LAK', 'MMK', 'MVR', 'ZAR', 'HUF'].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            {ratesLoading && (
              <svg className="w-4 h-4 animate-spin text-emerald-500" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
            )}
          </div>
          <div className="h-6 w-px bg-slate-200" />
          {/* Hidden file input */}
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*,.pdf,.heic,.HEIC"
            className="hidden"
            onChange={handleFileInput}
          />
          {/* Add Receipt Button */}
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={isProcessing}
            className="px-2 sm:px-4 py-2 bg-white border border-blue-300 hover:border-blue-500 hover:bg-blue-50 text-blue-700 rounded-lg font-medium text-sm transition-all flex items-center space-x-1 sm:space-x-2 disabled:opacity-50"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            <span className="hidden sm:inline">Add Receipt</span>
            <span className="sm:hidden">Add</span>
          </button>
          {/* Desktop: individual export buttons */}
          <div className="hidden md:block h-6 w-px bg-slate-200" />
          <button
            onClick={exportCSV}
            className="hidden md:flex px-3 py-2 bg-white border border-slate-300 hover:border-emerald-400 hover:bg-emerald-50 text-slate-700 rounded-lg font-medium text-sm transition-all items-center space-x-1.5"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <span>CSV</span>
          </button>
          <button
            onClick={exportExcel}
            className="hidden md:flex px-3 py-2 bg-white border border-slate-300 hover:border-emerald-400 hover:bg-emerald-50 text-slate-700 rounded-lg font-medium text-sm transition-all items-center space-x-1.5"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <span>Excel</span>
          </button>
          <button
            onClick={() => setShowExportModal(true)}
            className="hidden md:flex px-4 py-2 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white rounded-lg font-medium text-sm transition-all items-center space-x-2 shadow-md"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <span>Expense Claim</span>
          </button>
          {/* Mobile: Export dropdown */}
          <div ref={mobileExportRef} className="relative md:hidden">
            <button
              onClick={() => setMobileExportOpen((v) => !v)}
              className="px-2.5 py-2 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white rounded-lg font-medium text-sm transition-all flex items-center space-x-1.5 shadow-md"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <span>Export</span>
              <svg className={`w-3 h-3 transition-transform ${mobileExportOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>
            {mobileExportOpen && (
              <div className="absolute right-0 top-full mt-1 w-48 bg-white rounded-lg shadow-xl border border-slate-200 py-1 z-50">
                <button
                  onClick={() => { exportCSV(); setMobileExportOpen(false); }}
                  className="w-full px-4 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50 flex items-center space-x-2"
                >
                  <svg className="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  <span>Export CSV</span>
                </button>
                <button
                  onClick={() => { exportExcel(); setMobileExportOpen(false); }}
                  className="w-full px-4 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50 flex items-center space-x-2"
                >
                  <svg className="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  <span>Export Excel</span>
                </button>
                <div className="border-t border-slate-100 my-1" />
                <button
                  onClick={() => { setShowExportModal(true); setMobileExportOpen(false); }}
                  className="w-full px-4 py-2.5 text-left text-sm text-emerald-700 font-medium hover:bg-emerald-50 flex items-center space-x-2"
                >
                  <svg className="w-4 h-4 text-emerald-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  <span>Expense Claim</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Split View */}
      <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
        {/* Left Panel — Receipt Image Viewer (accepts drag & drop) */}
        <div
          className="h-1/2 md:h-auto md:w-1/2 flex flex-col border-b md:border-b-0 md:border-r border-slate-200/50 bg-slate-100/50 relative"
          onDragEnter={handleDragEnter}
          onDragLeave={handleDragLeave}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
        >
          <div className="flex-shrink-0 flex items-center justify-between px-2 sm:px-4 py-1.5 sm:py-2 bg-white/60 border-b border-slate-200/30">
            <button
              onClick={() => setActiveIndex((p) => Math.max(0, p - 1))}
              disabled={activeIndex === 0}
              className="p-2.5 sm:p-2 rounded-lg hover:bg-slate-200 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <span className="text-sm font-medium text-slate-600">
              Receipt {activeIndex + 1} of {processedData.length}
            </span>
            <button
              onClick={() => setActiveIndex((p) => Math.min(processedData.length - 1, p + 1))}
              disabled={activeIndex === processedData.length - 1}
              className="p-2.5 sm:p-2 rounded-lg hover:bg-slate-200 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </div>

          <div className="flex-shrink-0 flex items-center justify-center gap-1 sm:gap-0.5 px-2 sm:px-4 py-1.5 bg-white/40 flex-wrap">
            <button
              onClick={() => setZoom((z) => Math.max(0.25, z - 0.25))}
              className="p-2.5 sm:p-1.5 rounded hover:bg-slate-200 text-slate-600 transition-colors"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 12H4" />
              </svg>
            </button>
            <span className="text-xs font-mono text-slate-500 w-12 text-center">{Math.round(zoom * 100)}%</span>
            <button
              onClick={() => setZoom((z) => Math.min(4, z + 0.25))}
              className="p-2.5 sm:p-1.5 rounded hover:bg-slate-200 text-slate-600 transition-colors"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
            </button>
            <button
              onClick={() => setZoom(1)}
              className="p-2.5 sm:p-1.5 rounded hover:bg-slate-200 text-slate-600 transition-colors text-xs font-medium"
            >
              Fit
            </button>
          </div>

          <div ref={imageContainerRef} className="flex-1 overflow-auto flex items-start justify-center p-4">
            {currentFileUrl ? (
              <img
                src={currentFileUrl}
                alt={`Receipt ${activeIndex + 1}`}
                className="max-w-full rounded-lg shadow-lg transition-transform duration-200"
                style={{ transform: `scale(${zoom})`, transformOrigin: 'top center' }}
                draggable={false}
              />
            ) : (
              <div className="flex flex-col items-center justify-center h-full text-slate-400 space-y-2">
                <svg className="w-16 h-16" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
                <p className="text-sm">No image preview available</p>
              </div>
            )}
          </div>

          {/* Drag overlay */}
          {isDragging && (
            <div className="absolute inset-0 z-40 bg-gradient-to-br from-blue-500/20 to-indigo-500/20 backdrop-blur-sm flex items-center justify-center pointer-events-none">
              <div className="bg-white/90 rounded-2xl shadow-2xl border-2 border-dashed border-blue-400 px-10 py-8 flex flex-col items-center space-y-3">
                <div className="w-16 h-16 rounded-full bg-gradient-to-r from-blue-500 to-indigo-500 flex items-center justify-center">
                  <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                  </svg>
                </div>
                <p className="text-lg font-semibold text-slate-800">Drop receipts here</p>
                <p className="text-sm text-slate-500">Images, PDFs, or HEIC files</p>
              </div>
            </div>
          )}

          {/* Processing overlay */}
          {isProcessing && (
            <div className="absolute inset-0 z-40 bg-white/80 backdrop-blur-sm flex items-center justify-center">
              <div className="flex flex-col items-center space-y-4 w-48">
                <div className="w-14 h-14 rounded-full bg-gradient-to-r from-blue-500 to-indigo-500 flex items-center justify-center">
                  <svg className="w-7 h-7 text-white animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                </div>
                <p className="text-2xl font-bold text-slate-800">
                  {processedSoFar}<span className="text-slate-400">/{processingCount}</span>
                </p>
                {/* Progress bar */}
                <div className="w-full bg-slate-200 rounded-full h-2">
                  <div
                    className="bg-gradient-to-r from-blue-500 to-indigo-500 rounded-full h-2 transition-all duration-500 ease-out"
                    style={{ width: `${processingCount > 0 ? (processedSoFar / processingCount) * 100 : 0}%` }}
                  />
                </div>
                <p className="text-sm text-slate-500">
                  Processing receipt{processingCount !== 1 ? 's' : ''}...
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Right Panel — Editable Summary Table */}
        <div className="h-1/2 md:h-auto md:w-1/2 flex flex-col bg-white/60">
          <div className="flex-shrink-0 px-4 py-3 bg-white/80 border-b border-slate-200/30 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-700 uppercase tracking-wide">Expense Summary</h2>
            <p className="text-xs text-slate-500">Double-click to edit</p>
          </div>

          <div className="flex-1 overflow-auto table-scroll-wrapper">
            <div className="min-w-[640px]">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10">
                <tr className="bg-slate-100/90 backdrop-blur-sm">
                  <th className="px-2 py-2.5 text-left font-semibold text-slate-600 w-10">#</th>
                  <th className="px-2 py-2.5 text-left font-semibold text-slate-600 w-24">Date</th>
                  <th className="px-2 py-2.5 text-left font-semibold text-slate-600 w-40">Category</th>
                  <th className="px-2 py-2.5 text-left font-semibold text-slate-600">Details</th>
                  <th className="px-2 py-2.5 text-left font-semibold text-slate-600 w-16">Cur</th>
                  <th className="px-2 py-2.5 text-right font-semibold text-slate-600 w-22">Amount</th>
                  <th className="px-2 py-2.5 text-right font-semibold text-slate-600 w-16">Rate</th>
                  <th className="px-2 py-2.5 text-right font-semibold text-slate-600 w-22">{baseCurrency}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, idx) => {
                  const isActive = idx === activeIndex;
                  return (
                    <tr
                      key={idx}
                      data-row={idx}
                      onClick={() => setActiveIndex(idx)}
                      className={`cursor-pointer transition-colors border-b border-slate-100 ${
                        isActive
                          ? 'bg-emerald-50 border-l-4 border-l-emerald-500'
                          : 'hover:bg-slate-50 border-l-4 border-l-transparent'
                      }`}
                    >
                      {/* Receipt # */}
                      <td className="px-2 py-2.5">
                        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-200 text-slate-700 text-xs font-bold">
                          {row.receiptNo}
                        </span>
                      </td>

                      {/* Date — calendar picker */}
                      <td
                        className="px-2 py-2.5 cursor-pointer"
                        onClick={(e) => { e.stopPropagation(); setActiveIndex(idx); startEdit(idx, 'date'); }}
                      >
                        {editingCell?.row === idx && editingCell?.field === 'date' ? (
                          <CalendarPicker
                            value={row.date}
                            onChange={(val) => {
                              updateField(idx, 'date', val);
                              setEditingCell(null);
                            }}
                            onClose={() => setEditingCell(null)}
                          />
                        ) : null}
                        <span className={`inline-flex items-center gap-1.5 ${isActive ? 'text-slate-900 font-medium' : 'text-slate-700'}`}>
                          {row.date}
                          <svg className="w-3.5 h-3.5 opacity-40" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                          </svg>
                        </span>
                      </td>

                      {/* Category — searchable dropdown */}
                      <td
                        className="px-2 py-2.5 cursor-pointer"
                        onClick={(e) => { e.stopPropagation(); setActiveIndex(idx); startEdit(idx, 'category'); }}
                      >
                        {editingCell?.row === idx && editingCell?.field === 'category' ? (
                          <SearchableSelect
                            value={row.category}
                            options={EXPENSE_CATEGORIES}
                            groups={EXPENSE_CATEGORY_GROUPS}
                            onChange={(val) => {
                              updateField(idx, 'category', val);
                              setEditingCell(null);
                            }}
                            onClose={() => setEditingCell(null)}
                            placeholder="Search category..."
                          />
                        ) : (
                          <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-medium ${
                            isActive
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-100 text-slate-700'
                          }`}>
                            {row.category}
                            <svg className="w-3 h-3 opacity-40" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                            </svg>
                          </span>
                        )}
                      </td>

                      {/* Details — text input */}
                      <td
                        className="px-2 py-2.5"
                        onDoubleClick={(e) => { e.stopPropagation(); startEdit(idx, 'details'); }}
                      >
                        {editingCell?.row === idx && editingCell?.field === 'details' ? (
                          <input
                            ref={inputRef}
                            value={editValue}
                            onChange={(e) => setEditValue(e.target.value)}
                            onBlur={commitEdit}
                            onKeyDown={handleKeyDown}
                            className="w-full px-2 py-1 border-2 border-emerald-400 rounded-md text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-emerald-300 bg-white"
                          />
                        ) : (
                          <span className={isActive ? 'text-slate-900 font-medium' : 'text-slate-700'}>
                            {row.details}
                          </span>
                        )}
                      </td>

                      {/* Currency — searchable dropdown */}
                      <td
                        className="px-2 py-2.5 cursor-pointer"
                        onClick={(e) => { e.stopPropagation(); setActiveIndex(idx); startEdit(idx, 'currency'); }}
                      >
                        {editingCell?.row === idx && editingCell?.field === 'currency' ? (
                          <SearchableSelect
                            value={row.currency}
                            options={CURRENCIES}
                            onChange={(val) => {
                              updateField(idx, 'currency', val);
                              setEditingCell(null);
                            }}
                            onClose={() => setEditingCell(null)}
                            placeholder="Search..."
                            minWidth={80}
                          />
                        ) : (
                          <span className={`inline-flex items-center gap-1 font-mono text-xs px-1.5 py-0.5 rounded ${
                            isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'
                          }`}>
                            {row.currency}
                            <svg className="w-3 h-3 opacity-40" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                            </svg>
                          </span>
                        )}
                      </td>

                      {/* Amount — number input */}
                      <td
                        className="px-2 py-2.5 text-right"
                        onDoubleClick={(e) => { e.stopPropagation(); startEdit(idx, 'amount'); }}
                      >
                        {editingCell?.row === idx && editingCell?.field === 'amount' ? (
                          <input
                            ref={inputRef}
                            type="number"
                            step="0.01"
                            value={editValue}
                            onChange={(e) => setEditValue(e.target.value)}
                            onBlur={commitEdit}
                            onKeyDown={handleKeyDown}
                            className="w-full px-2 py-1 border-2 border-emerald-400 rounded-md text-base sm:text-sm text-right focus:outline-none focus:ring-2 focus:ring-emerald-300 bg-white"
                          />
                        ) : (
                          <span className={`font-mono text-xs ${isActive ? 'text-slate-800 font-semibold' : 'text-slate-700'}`}>
                            {row.amount.toFixed(2)}
                          </span>
                        )}
                      </td>

                      {/* Exchange Rate — double-click to open live rate popup */}
                      <td
                        className="px-2 py-2.5 text-right"
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          if (row.currency !== baseCurrency && row.exchangeRate > 0) {
                            setRatePopup({ foreignCurrency: row.currency, rate: row.exchangeRate });
                          }
                        }}
                      >
                        <span
                          className={`font-mono text-xs transition-all ${
                            row.currency === baseCurrency
                              ? 'text-slate-400'
                              : 'text-slate-500 hover:text-emerald-600 hover:underline hover:decoration-dotted cursor-pointer'
                          }`}
                          title={row.currency !== baseCurrency ? 'Double-click for live rate' : ''}
                        >
                          {row.currency === baseCurrency ? '-' : row.exchangeRate > 0 ? row.exchangeRate.toFixed(4) : '?'}
                        </span>
                      </td>

                      {/* Base Amount */}
                      <td className="px-2 py-2.5 text-right">
                        <span className={`font-mono font-semibold ${isActive ? 'text-emerald-700' : 'text-slate-800'}`}>
                          {row.baseAmount.toFixed(2)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50 border-t-2 border-slate-200">
                  <td colSpan={6} className="px-2 py-3 text-right font-bold text-slate-700">Total ({baseCurrency})</td>
                  <td className="px-2 py-3"></td>
                  <td className="px-2 py-3 text-right font-mono font-bold text-lg text-emerald-700">
                    {baseTotal.toFixed(2)}
                  </td>
                </tr>
              </tfoot>
            </table>
            </div>
          </div>

          {/* Category Summary Panel */}
          {showCategorySummary && categorySummary.length > 0 && (
            <div className="flex-shrink-0 border-t border-slate-200 bg-slate-50/80 px-4 py-3 max-h-52 overflow-auto">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Category Summary ({baseCurrency})</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-1">
                {categorySummary.map(({ category, count, total }) => (
                  <div key={category} className="flex items-center justify-between px-2 py-1 rounded-md hover:bg-white/60 text-xs">
                    <span className="text-slate-700 truncate">
                      {category} <span className="text-slate-400">({count})</span>
                    </span>
                    <span className="font-mono font-semibold text-slate-800 ml-2">{total.toFixed(2)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex-shrink-0 px-4 py-2 bg-white/80 border-t border-slate-200/30 flex items-center justify-between text-xs text-slate-400">
            <span>Double-click to edit. Dropdowns for Category & Currency.</span>
            <div className="flex items-center space-x-3">
              <button
                onClick={() => setShowCategorySummary((v) => !v)}
                className={`text-xs font-medium px-2 py-1 rounded transition-colors ${showCategorySummary ? 'text-emerald-700 bg-emerald-50' : 'text-slate-500 hover:text-slate-700 hover:bg-slate-100'}`}
              >
                {showCategorySummary ? 'Hide' : 'Show'} Summary
              </button>
              <span className="text-slate-300">|</span>
              {ratesLastUpdated && (
                <span className="text-slate-400">
                  Rates: {new Date(ratesLastUpdated).toLocaleDateString()}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Live Exchange Rate Popup */}
      {ratePopup && (
        <ExchangeRatePopup
          foreignCurrency={ratePopup.foreignCurrency}
          baseCurrency={baseCurrency}
          rate={ratePopup.rate}
          allRates={exchangeRates}
          onClose={() => setRatePopup(null)}
        />
      )}

      {/* Export Expense Claim Modal */}
      {showExportModal && (
        <div className="fixed inset-0 z-[100] bg-black/40 backdrop-blur-sm flex items-center justify-center">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm sm:max-w-md mx-4 overflow-hidden">
            <div className="px-6 py-4 bg-gradient-to-r from-emerald-500 to-teal-500">
              <h2 className="text-lg font-bold text-white">Export Expense Claim</h2>
              <p className="text-emerald-100 text-sm mt-0.5">Fill in the details to generate the Thakral One template</p>
            </div>
            <div className="px-6 py-5 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Employee Name</label>
                <input
                  type="text"
                  value={employeeName}
                  onChange={(e) => setEmployeeName(e.target.value)}
                  placeholder="e.g. John Smith"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-emerald-300 focus:border-emerald-400"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Travel From</label>
                  <input
                    type="text"
                    value={travelFrom}
                    onChange={(e) => setTravelFrom(e.target.value)}
                    placeholder="e.g. Sydney"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-emerald-300 focus:border-emerald-400"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Travel To</label>
                  <input
                    type="text"
                    value={travelTo}
                    onChange={(e) => setTravelTo(e.target.value)}
                    placeholder="e.g. Manila"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-emerald-300 focus:border-emerald-400"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Project / Purpose</label>
                <input
                  type="text"
                  value={projectPurpose}
                  onChange={(e) => setProjectPurpose(e.target.value)}
                  placeholder="e.g. Client meeting, Site visit"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-emerald-300 focus:border-emerald-400"
                />
              </div>
              <div className="bg-slate-50 rounded-lg px-4 py-3 text-sm text-slate-600">
                <div className="flex justify-between"><span>Receipts:</span><span className="font-semibold">{rows.length}</span></div>
                <div className="flex justify-between"><span>Base Currency:</span><span className="font-mono font-semibold">{baseCurrency}</span></div>
                <div className="flex justify-between"><span>Total ({baseCurrency}):</span><span className="font-mono font-bold text-emerald-700">{baseTotal.toFixed(2)}</span></div>
              </div>
            </div>
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end space-x-3">
              <button
                onClick={() => setShowExportModal(false)}
                className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={exportExpenseClaim}
                disabled={exportLoading}
                className="px-5 py-2 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white rounded-lg font-medium text-sm transition-all shadow-md flex items-center space-x-2 disabled:opacity-50"
              >
                {exportLoading ? (
                  <>
                    <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    <span>Generating...</span>
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                    <span>Download Expense Claim</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
