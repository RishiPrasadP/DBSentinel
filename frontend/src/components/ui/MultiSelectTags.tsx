import React, { useState } from 'react';

export interface MultiSelectTagsProps {
  label: string;
  tags: string[];
  onChange: (tags: string[]) => void;
  suggestions?: string[];
  placeholder?: string;
  helperText?: string;
}

export const MultiSelectTags: React.FC<MultiSelectTagsProps> = ({
  label,
  tags,
  onChange,
  suggestions = ['production', 'tier-1', 'pci-dss', 'us-east', 'read-replica'],
  placeholder = 'Type tag and press Enter...',
  helperText,
}) => {
  const [inputValue, setInputValue] = useState('');

  const addTag = (raw: string) => {
    const clean = raw.trim().toLowerCase();
    if (!clean || tags.includes(clean)) return;
    onChange([...tags, clean]);
    setInputValue('');
  };

  const removeTag = (tag: string) => {
    onChange(tags.filter((t) => t !== tag));
  };

  const availableSuggestions = suggestions.filter((s) => !tags.includes(s));

  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-semibold text-theme-text select-none">
        {label}
      </label>

      <div className="min-h-10 px-2.5 py-1.5 rounded-xl bg-theme-input-bg border border-theme-input-border focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/20 flex flex-wrap items-center gap-1.5 transition-all">
        {tags.map((tag) => (
          <span
            key={tag}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30 text-[11px] font-semibold"
          >
            <span>{tag}</span>
            <button
              type="button"
              onClick={() => removeTag(tag)}
              aria-label={`Remove tag ${tag}`}
              className="hover:text-rose-500 flex items-center justify-center"
            >
              <span className="material-symbols-outlined text-[13px]">close</span>
            </button>
          </span>
        ))}

        <input
          type="text"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault();
              addTag(inputValue);
            } else if (e.key === 'Backspace' && !inputValue && tags.length > 0) {
              removeTag(tags[tags.length - 1]);
            }
          }}
          onBlur={() => {
            if (inputValue.trim()) addTag(inputValue);
          }}
          placeholder={tags.length === 0 ? placeholder : 'Add tag...'}
          className="flex-1 min-w-[110px] bg-transparent text-xs text-theme-text placeholder:text-theme-muted/75 focus:outline-none py-0.5"
        />
      </div>

      {availableSuggestions.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          <span className="text-[10px] text-theme-muted">Quick add:</span>
          {availableSuggestions.slice(0, 4).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => addTag(s)}
              className="px-2 py-0.5 rounded-md bg-theme-subtle hover:bg-theme-hover border border-theme-border text-[10px] text-theme-muted hover:text-theme-text transition-colors"
            >
              + {s}
            </button>
          ))}
        </div>
      )}

      {helperText && (
        <p className="text-[11px] text-theme-muted leading-snug">{helperText}</p>
      )}
    </div>
  );
};
