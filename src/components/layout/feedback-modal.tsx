'use client';

import React, { useState } from 'react';
import { Bug, ExternalLink, MessageSquare, Sparkles, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

export function FeedbackModal({ isCollapsed = false }: { isCollapsed?: boolean }) {
  const [isOpen, setIsOpen] = useState(false);
  const [feedbackType, setFeedbackType] = useState<'bug' | 'feature' | 'general'>('bug');
  const [subject, setSubject] = useState('');
  const [details, setDetails] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim()) {
      toast.error('Please enter a short subject');
      return;
    }

    const titlePrefix =
      feedbackType === 'bug' ? '[BUG]' : feedbackType === 'feature' ? '[FEATURE]' : '[FEEDBACK]';
    const issueTitle = encodeURIComponent(`${titlePrefix} ${subject}`);
    const issueBody = encodeURIComponent(
      `### Type\n${feedbackType.toUpperCase()}\n\n### Description\n${details || 'No additional details provided.'}\n\n---\n*Submitted via Git for Prompts In-App Feedback Widget*`
    );

    const githubUrl = `https://github.com/kwakhare5/Git-for-Prompts/issues/new?title=${issueTitle}&body=${issueBody}`;

    toast.success('Opening GitHub Issues with pre-filled details...');
    window.open(githubUrl, '_blank', 'noopener,noreferrer');

    setSubject('');
    setDetails('');
    setIsOpen(false);
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          className={`w-full flex items-center gap-2.5 px-3 py-2 min-h-11 rounded-lg type-label font-medium text-zinc-400 hover:text-zinc-100 hover:bg-bg-panel border border-white/10 transition-colors group cursor-pointer ${
            isCollapsed ? 'justify-center' : ''
          }`}
          title="Share feedback or report an issue"
        >
          <MessageSquare
            className="w-4 h-4 text-zinc-400 group-hover:text-emerald-400 shrink-0"
            strokeWidth={1.5}
          />
          {!isCollapsed && <span>Feedback</span>}
        </button>
      </DialogTrigger>

      <DialogContent
        showCloseButton={false}
        className="bg-bg-card border border-white/10 ring-0 rounded-xl w-full sm:max-w-lg p-6 font-sans gap-5"
      >
        <DialogHeader className="flex flex-row items-start justify-between gap-3 border-b border-white/10 pb-4">
          <div className="space-y-1 text-left">
            <DialogTitle className="font-sans type-h3 text-zinc-100 font-semibold">
              Product Feedback &amp; Issues
            </DialogTitle>
            <DialogDescription className="type-small text-zinc-400">
              Report a bug or suggest an improvement. Opens a pre-filled GitHub issue.
            </DialogDescription>
          </div>
          <DialogClose asChild>
            <button
              type="button"
              aria-label="Close dialog"
              className="text-zinc-400 hover:text-zinc-100 min-h-11 min-w-11 flex items-center justify-center rounded-lg hover:bg-bg-panel border border-transparent hover:border-white/10 cursor-pointer transition-colors shrink-0"
            >
              <X className="w-4 h-4" strokeWidth={1.5} />
            </button>
          </DialogClose>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-3 gap-2 type-small">
            <button
              type="button"
              onClick={() => setFeedbackType('bug')}
              className={`px-2.5 py-2 min-h-11 rounded-lg border flex items-center justify-center gap-1.5 cursor-pointer font-semibold transition-colors ${
                feedbackType === 'bug'
                  ? 'bg-rose-500/15 text-rose-300 border-rose-500/40'
                  : 'bg-bg-panel text-zinc-400 border-white/10 hover:text-zinc-200 hover:border-white/20'
              }`}
            >
              <Bug className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
              <span>Bug Report</span>
            </button>

            <button
              type="button"
              onClick={() => setFeedbackType('feature')}
              className={`px-2.5 py-2 min-h-11 rounded-lg border flex items-center justify-center gap-1.5 cursor-pointer font-semibold transition-colors ${
                feedbackType === 'feature'
                  ? 'bg-blue-500/15 text-blue-300 border-blue-500/40'
                  : 'bg-bg-panel text-zinc-400 border-white/10 hover:text-zinc-200 hover:border-white/20'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
              <span>Feature</span>
            </button>

            <button
              type="button"
              onClick={() => setFeedbackType('general')}
              className={`px-2.5 py-2 min-h-11 rounded-lg border flex items-center justify-center gap-1.5 cursor-pointer font-semibold transition-colors ${
                feedbackType === 'general'
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                  : 'bg-bg-panel text-zinc-400 border-white/10 hover:text-zinc-200 hover:border-white/20'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
              <span>General</span>
            </button>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="feedback-subject" className="type-label text-zinc-300 block">
              Subject
            </label>
            <input
              id="feedback-subject"
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder={
                feedbackType === 'bug'
                  ? 'e.g. Diff view fails on large Zod schemas'
                  : 'e.g. Add Anthropic Claude 3.7 Sonnet provider'
              }
              className="w-full min-h-11 bg-bg-panel border border-white/10 rounded-lg px-3.5 py-2 type-small text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-blue-500/60 transition-colors"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="feedback-details" className="type-label text-zinc-300 block">
              Details / Reproduction Steps
            </label>
            <textarea
              id="feedback-details"
              rows={4}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Describe what happened or the use case you want solved..."
              className="w-full min-h-11 bg-bg-panel border border-white/10 rounded-lg p-3 type-small text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-blue-500/60 transition-colors"
            />
          </div>

          <DialogFooter className="mx-0 mb-0 border-t border-white/10 bg-transparent px-0 pt-4 pb-0 sm:justify-end gap-2.5">
            <DialogClose asChild>
              <button type="button" className="btn-ghost">
                Cancel
              </button>
            </DialogClose>
            <button type="submit" className="btn-primary btn-interactive">
              <span>Submit to GitHub</span>
              <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.5} />
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
