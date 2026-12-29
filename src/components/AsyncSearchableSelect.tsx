'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface AsyncSelectOption {
  value: string;
  label: string;
}

interface AsyncSearchableSelectProps {
  /** Nilai yang sedang terpilih (value-nya, bukan label) */
  value: string;
  /** Fungsi untuk fetch opsi berdasarkan teks pencarian. Harus return array AsyncSelectOption. */
  fetchOptions: (search: string) => Promise<AsyncSelectOption[]>;
  /** Fungsi untuk resolve label dari sebuah value yang sudah dipilih sebelumnya. */
  resolveSelected?: (value: string) => Promise<AsyncSelectOption | null>;
  onChange: (value: string) => void;
  /** Opsional: callback yang juga menerima label dari opsi terpilih */
  onChangeWithLabel?: (value: string, label: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  optionsMaxHeight?: number;
  optionsBackground?: string;
  optionColor?: string;
  selectedOptionBackground?: string;
  zIndex?: number;
  /** Jumlah ms delay sebelum fetch dipanggil setelah user berhenti mengetik */
  debounceMs?: number;
}

export default function AsyncSearchableSelect({
  value,
  fetchOptions,
  resolveSelected,
  onChange,
  onChangeWithLabel,
  placeholder = 'Ketik untuk mencari...',
  disabled = false,
  className = '',
  optionsMaxHeight = 360,
  optionsBackground = 'var(--bg-primary)',
  optionColor = '#000',
  selectedOptionBackground = 'var(--bg-secondary)',
  zIndex = 9999,
  debounceMs = 300,
}: AsyncSearchableSelectProps) {
  const [open, setOpen] = useState(false);
  const [inputValue, setInputValue] = useState('');
  const [options, setOptions] = useState<AsyncSelectOption[]>([]);
  const [selectedLabel, setSelectedLabel] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0, width: 0 });

  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const updateMenuPosition = useCallback(() => {
    const rect = wrapperRef.current?.getBoundingClientRect();
    if (!rect) return;
    const menuWidth = Math.max(rect.width, 320);
    setMenuPosition({
      top: rect.bottom + 4,
      left: Math.max(8, Math.min(rect.left, window.innerWidth - menuWidth - 8)),
      width: menuWidth,
    });
  }, []);

  // Resolve label dari value yang sudah terpilih
  useEffect(() => {
    if (!value) {
      setSelectedLabel('');
      return;
    }

    // Cek apakah sudah ada di options saat ini
    const found = options.find(o => o.value === value);
    if (found) {
      setSelectedLabel(found.label);
      return;
    }

    // Jika ada fungsi resolveSelected, gunakan itu
    if (resolveSelected) {
      resolveSelected(value).then(opt => {
        if (opt) setSelectedLabel(opt.label);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  // Fetch berdasarkan query
  const doFetch = useCallback(
    async (search: string) => {
      setIsLoading(true);
      try {
        const results = await fetchOptions(search);
        setOptions(results);
      } catch (e) {
        console.error('AsyncSearchableSelect fetch error:', e);
        setOptions([]);
      } finally {
        setIsLoading(false);
      }
    },
    [fetchOptions],
  );

  const handleFocus = () => {
    setInputValue('');
    updateMenuPosition();
    setOpen(true);
    doFetch('');
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setInputValue(val);
    if (!open) setOpen(true);

    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      doFetch(val);
    }, debounceMs);
  };

  const handleSelect = (option: AsyncSelectOption) => {
    setSelectedLabel(option.label);
    onChange(option.value);
    onChangeWithLabel?.(option.value, option.label);
    setOpen(false);
  };

  // Click outside
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(target) &&
        !menuRef.current?.contains(target)
      ) {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', handler);
    return () => window.removeEventListener('mousedown', handler);
  }, []);

  useEffect(() => {
    if (!open) return;
    updateMenuPosition();
    window.addEventListener('resize', updateMenuPosition);
    window.addEventListener('scroll', updateMenuPosition, true);
    return () => {
      window.removeEventListener('resize', updateMenuPosition);
      window.removeEventListener('scroll', updateMenuPosition, true);
    };
  }, [open, updateMenuPosition]);

  return (
    <div ref={wrapperRef} style={{ position: 'relative', width: '100%', zIndex: open ? zIndex : 'auto' }}>
      <input
        type="text"
        className={className}
        value={open ? inputValue : selectedLabel}
        placeholder={open ? (selectedLabel || placeholder) : placeholder}
        onFocus={handleFocus}
        onChange={handleChange}
        readOnly={disabled}
        disabled={disabled}
        style={{ width: '100%' }}
      />

      {open && !disabled && typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: 'fixed',
              zIndex,
              top: menuPosition.top,
              left: menuPosition.left,
              width: menuPosition.width,
              background: optionsBackground,
              border: '1px solid var(--border-color)',
              borderRadius: 'var(--radius-md)',
              maxHeight: `${optionsMaxHeight}px`,
              overflowY: 'auto',
              boxShadow: '0 10px 24px rgba(0,0,0,0.3)',
            }}
          >
            {isLoading ? (
              <div style={{ padding: '0.75rem 1rem', color: 'var(--text-muted)' }}>
                Memuat...
              </div>
            ) : options.length === 0 ? (
              <div style={{ padding: '0.75rem 1rem', color: 'var(--text-muted)' }}>
                Tidak ada hasil
              </div>
            ) : (
              options.map(option => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => handleSelect(option)}
                  style={{
                    width: '100%',
                    display: 'block',
                    textAlign: 'left',
                    padding: '0.75rem 1rem',
                    border: 'none',
                    background: option.value === value ? selectedOptionBackground : 'transparent',
                    cursor: 'pointer',
                    color: optionColor,
                    fontWeight: option.value === value ? 600 : 400,
                
                  }}
                >
                  {option.label}
                </button>
              ))
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}
