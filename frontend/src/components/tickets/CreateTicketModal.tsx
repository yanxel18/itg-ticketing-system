import { useState } from 'react';
import { X } from 'lucide-react';
import { useTicketStore } from '../../store/useTicketStore';
import {
  CATEGORIES,
  ENVIRONMENTS,
  PRIORITIES,
  PRIORITY_LABELS,
  type Environment,
  type TicketCategory,
  type TicketPriority,
} from '../../types/ticketing';

export default function CreateTicketModal() {
  const open = useTicketStore((s) => s.createModalOpen);
  const setOpen = useTicketStore((s) => s.setCreateModalOpen);
  const currentUser = useTicketStore((s) => s.currentUser);
  const createTicket = useTicketStore((s) => s.createTicket);

  const [subject, setSubject] = useState('');
  const [requesterName, setRequesterName] = useState(currentUser.name);
  const [requesterEmail, setRequesterEmail] = useState(currentUser.email);
  const [category, setCategory] = useState<TicketCategory>('Infrastructure & Cloud');
  const [priority, setPriority] = useState<TicketPriority>('medium');
  const [environment, setEnvironment] = useState<Environment>('Production');
  const [assetId, setAssetId] = useState('');
  const [description, setDescription] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});

  if (!open) return null;

  const reset = () => {
    setSubject('');
    setRequesterName(currentUser.name);
    setRequesterEmail(currentUser.email);
    setCategory('Infrastructure & Cloud');
    setPriority('medium');
    setEnvironment('Production');
    setAssetId('');
    setDescription('');
    setTagsInput('');
    setTags([]);
    setErrors({});
  };

  const commitTags = () => {
    const parts = tagsInput
      .split(/[,\n]/)
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
    if (parts.length > 0) {
      setTags((prev) => Array.from(new Set([...prev, ...parts])));
      setTagsInput('');
    }
  };

  const validate = () => {
    const next: Record<string, string> = {};
    if (subject.trim().length < 5) next.subject = 'Subject must be at least 5 characters.';
    if (!requesterName.trim()) next.requesterName = 'Requester name is required.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(requesterEmail)) next.requesterEmail = 'Enter a valid email address.';
    if (!description.trim()) next.description = 'Description is required.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const submit = () => {
    commitTags();
    if (!validate()) return;
    createTicket({
      subject: subject.trim(),
      description: description.trim(),
      requesterName: requesterName.trim(),
      requesterEmail: requesterEmail.trim(),
      category,
      priority,
      environment,
      affectedAssetId: assetId.trim().toUpperCase() || 'UNASSIGNED',
      tags,
    });
    reset();
    setOpen(false);
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/40" onClick={() => setOpen(false)} />
      <div className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">Create New Ticket</h2>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Subject <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Brief summary of the incident (min 5 characters)"
              className="input-base"
            />
            {errors.subject && <p className="mt-1 text-[11px] text-red-600">{errors.subject}</p>}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Requester Name <span className="text-red-500">*</span>
              </label>
              <input type="text" value={requesterName} onChange={(e) => setRequesterName(e.target.value)} className="input-base" />
              {errors.requesterName && <p className="mt-1 text-[11px] text-red-600">{errors.requesterName}</p>}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Requester Email <span className="text-red-500">*</span>
              </label>
              <input type="text" value={requesterEmail} onChange={(e) => setRequesterEmail(e.target.value)} className="input-base" />
              {errors.requesterEmail && <p className="mt-1 text-[11px] text-red-600">{errors.requesterEmail}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Category</label>
              <select value={category} onChange={(e) => setCategory(e.target.value as TicketCategory)} className="input-base">
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Priority</label>
              <select value={priority} onChange={(e) => setPriority(e.target.value as TicketPriority)} className="input-base">
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {PRIORITY_LABELS[p]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Environment</label>
              <select value={environment} onChange={(e) => setEnvironment(e.target.value as Environment)} className="input-base">
                {ENVIRONMENTS.map((env) => (
                  <option key={env} value={env}>
                    {env}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Affected Asset / CI ID</label>
            <input
              type="text"
              value={assetId}
              onChange={(e) => setAssetId(e.target.value.toUpperCase())}
              placeholder="e.g. VPN-GW-EU-01"
              className="input-base font-mono"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Detailed Description <span className="text-red-500">*</span>
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={5}
              placeholder="What happened? When did it start? Who is affected? (Markdown supported)"
              className="input-base resize-y"
            />
            {errors.description && <p className="mt-1 text-[11px] text-red-600">{errors.description}</p>}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Initial Tags</label>
            <div className="flex flex-wrap gap-1.5">
              {tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-mono text-[11px] text-indigo-700"
                >
                  #{tag}
                  <button type="button" onClick={() => setTags(tags.filter((t) => t !== tag))} aria-label={`Remove ${tag}`}>
                    <X size={10} />
                  </button>
                </span>
              ))}
            </div>
            <input
              type="text"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ',') {
                  e.preventDefault();
                  commitTags();
                }
              }}
              onBlur={commitTags}
              placeholder="Type a tag and press Enter or comma…"
              className="input-base mt-1.5"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>
            Cancel
          </button>
          <button type="button" className="btn-primary" onClick={submit}>
            Create Ticket
          </button>
        </div>
      </div>
    </div>
  );
}