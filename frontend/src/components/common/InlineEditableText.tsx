import { useEffect, useRef, useState } from 'react';
import { clsx } from 'clsx';
import { useTranslation } from 'react-i18next';

interface InlineEditableTextProps {
  value: string;
  onSave: (next: string) => void;
  /** Renders the value as plain text instead of a click-to-edit control
   *  (sessions without `ticket.update` — TODO_V5 #V5-15). Read-only is a
   *  value presentation, not a disabled control: no button, no hover
   *  affordance, nothing for the keyboard to stop on. */
  readOnly?: boolean;
  multiline?: boolean;
  className?: string;
  inputClassName?: string;
  placeholder?: string;
  saveLabel?: string;
  cancelLabel?: string;
}

export default function InlineEditableText({
  value,
  onSave,
  readOnly = false,
  multiline = false,
  className,
  inputClassName,
  placeholder,
  saveLabel,
  cancelLabel,
}: InlineEditableTextProps) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const ref = useRef<HTMLTextAreaElement | HTMLInputElement | null>(null);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  useEffect(() => {
    if (editing && ref.current) {
      ref.current.focus();
      if (ref.current instanceof HTMLTextAreaElement) {
        ref.current.setSelectionRange(ref.current.value.length, ref.current.value.length);
      }
    }
  }, [editing]);

  const commit = () => {
    if (draft.trim() && draft !== value) onSave(draft.trim());
    setEditing(false);
  };

  const cancel = () => {
    setDraft(value);
    setEditing(false);
  };

  if (readOnly) {
    return (
      <div className={clsx('w-full px-1.5 py-0.5 text-left', className)}>
        {value || (placeholder ? <span className="italic text-slate-400">{placeholder}</span> : null)}
      </div>
    );
  }

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        className={clsx(
          'w-full cursor-text rounded-md border border-transparent px-1.5 py-0.5 text-left transition-colors hover:border-slate-300 hover:bg-slate-50',
          className,
        )}
        title={t('inline.clickToEdit')}
      >
        {value || <span className="italic text-slate-400">{placeholder ?? t('inline.clickToEdit')}</span>}
      </button>
    );
  }

  return (
    <div className="space-y-1.5">
      {multiline ? (
        <textarea
          ref={ref as React.RefObject<HTMLTextAreaElement>}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') cancel();
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) commit();
          }}
          rows={4}
          className={clsx('input-base resize-y', inputClassName)}
        />
      ) : (
        <input
          ref={ref as React.RefObject<HTMLInputElement>}
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit();
            if (e.key === 'Escape') cancel();
          }}
          className={clsx('input-base', inputClassName)}
        />
      )}
      <div className="flex items-center gap-2">
        <button type="button" className="btn-primary !px-2.5 !py-1 text-xs" onClick={commit}>
          {saveLabel ?? t('common.save')}
        </button>
        <button type="button" className="btn-secondary !px-2.5 !py-1 text-xs" onClick={cancel}>
          {cancelLabel ?? t('common.cancel')}
        </button>
        {multiline && <span className="text-[11px] text-slate-400">{t('inline.saveCancelHint')}</span>}
      </div>
    </div>
  );
}