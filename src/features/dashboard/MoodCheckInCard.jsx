import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import api from '../../services/api';
import MoodFaceIcon from './MoodFaceIcon';

const MOODS = [
  { score: 1, emoji: '😕', label: 'Low', anim: 'mood-wa-low', ring: 'hover:bg-rose-50 hover:border-rose-200', active: 'border-rose-400 bg-rose-50 ring-2 ring-rose-200' },
  { score: 2, emoji: '😐', label: 'Okay', anim: 'mood-wa-okay', ring: 'hover:bg-amber-50 hover:border-amber-200', active: 'border-amber-400 bg-amber-50 ring-2 ring-amber-200' },
  { score: 3, emoji: '🙂', label: 'Good', anim: 'mood-wa-good', ring: 'hover:bg-[#6854E8]/8 hover:border-[#6854E8]/30', active: 'border-[#6854E8] bg-[#6854E8]/10 ring-2 ring-[#6854E8]/25' },
  { score: 4, emoji: '😀', label: 'Great', anim: 'mood-wa-great', ring: 'hover:bg-emerald-50 hover:border-emerald-200', active: 'border-emerald-400 bg-emerald-50 ring-2 ring-emerald-200' },
];

export default function MoodCheckInCard({ open, moodStatus, onClose }) {
  const moodDue = moodStatus?.moodDue !== false;
  const enpsDue = Boolean(moodStatus?.enpsDue);
  const companyName = moodStatus?.companyName || 'this company';

  const [selectedMood, setSelectedMood] = useState(null);
  const [selectedEnps, setSelectedEnps] = useState(null);
  const [comment, setComment] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!open) {
      setSelectedMood(null);
      setSelectedEnps(null);
      setComment('');
      setDrawerOpen(false);
      setSubmitting(false);
      setDone(false);
    } else if (!moodDue && enpsDue) {
      setDrawerOpen(true);
    }
  }, [open, moodDue, enpsDue]);

  const canSubmit = (!moodDue || selectedMood != null) && (!enpsDue || selectedEnps != null);

  const handleSelectMood = (score) => {
    if (submitting) return;
    setSelectedMood(score);
    if (score === 1 || enpsDue) {
      setDrawerOpen(true);
    }
  };

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (!canSubmit || submitting) return;
    setSubmitting(true);
    try {
      await api.post('/mood/respond', {
        ...(moodDue ? { moodScore: selectedMood, comment: selectedMood === 1 && comment.trim() ? comment.trim() : null } : {}),
        ...(enpsDue ? { enpsScore: selectedEnps } : {}),
      });
      setDone(true);
      window.setTimeout(() => {
        onClose?.();
      }, 900);
    } catch {
      onClose?.();
    } finally {
      setSubmitting(false);
    }
  };

  // Skip hides it for this check-in only (reappears at next check-in until answered)
  const handleSkip = () => {
    if (submitting) return;
    onClose?.();
  };

  return (
    <>
      <style>{`
        @keyframes moodWaGreat {
          0%, 100% { transform: translateY(0) scale(1) rotate(0deg); }
          20% { transform: translateY(-4px) scale(1.14) rotate(-6deg); }
          45% { transform: translateY(0) scale(1.02) rotate(5deg); }
          70% { transform: translateY(-2px) scale(1.1) rotate(-3deg); }
        }
        @keyframes moodWaGood {
          0%, 100% { transform: translateY(0) scale(1) rotate(0deg); }
          40% { transform: translateY(-3px) scale(1.1) rotate(4deg); }
          75% { transform: translateY(0.5px) scale(1.02) rotate(-2deg); }
        }
        @keyframes moodWaOkay {
          0%, 100% { transform: translateX(0) rotate(0deg); }
          30% { transform: translateX(-2px) rotate(-5deg); }
          70% { transform: translateX(2px) rotate(5deg); }
        }
        @keyframes moodWaLow {
          0%, 100% { transform: translateY(0) rotate(0deg); }
          40% { transform: translateY(2px) rotate(-6deg); }
          75% { transform: translateY(1px) rotate(4deg); }
        }
        .mood-wa-emoji { display: inline-flex; transform-origin: center; transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1); will-change: transform; }
        .mood-btn:hover .mood-wa-emoji { transform: scale(1.25) translateY(-2px); }
        .mood-wa-great { animation: moodWaGreat 1.9s ease-in-out infinite; }
        .mood-wa-good  { animation: moodWaGood 2.2s ease-in-out 0.15s infinite; }
        .mood-wa-okay  { animation: moodWaOkay 2.4s ease-in-out 0.3s infinite; }
        .mood-wa-low   { animation: moodWaLow 2.3s ease-in-out 0.45s infinite; }
        @keyframes moodSlideInRight {
          from { opacity: 0; transform: translateX(28px); }
          to   { opacity: 1; transform: translateX(0); }
        }
        .mood-slide-right { animation: moodSlideInRight 0.28s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
      `}</style>

      {/* Slim inline bar: always slides in beside Check In / Check Out (stacks cleanly on mobile) */}
      {open && moodDue && (
        <div
          className="mood-slide-right ml-0 mt-2 w-full sm:ml-3 sm:mt-0 sm:w-auto sm:shrink-0 rounded-xl border border-[#6854E8]/25 bg-white px-3 py-2 sm:py-1.5 shadow-sm ring-1 ring-[#6854E8]/10"
          role="region"
          aria-label="Daily pulse"
        >
          {done ? (
            <div className="flex h-9 items-center gap-2 px-1 text-xs font-semibold text-[#6854E8]">
              <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#6854E8] text-[10px] text-white">✓</span>
              <span>Thanks! ✓</span>
            </div>
          ) : (
            <div className="flex flex-wrap sm:flex-nowrap items-center justify-between sm:justify-start gap-2 sm:gap-2.5">
              <div className="flex flex-col leading-tight">
                <span className="text-[9.5px] font-bold uppercase tracking-wider text-[#6854E8]">Daily Pulse</span>
                <span className="text-[11.5px] font-semibold text-slate-800 sm:whitespace-nowrap">How are you feeling today?</span>
                <span className="text-[9.5px] text-slate-400 sm:whitespace-nowrap">🔒 Your answers are anonymous</span>
              </div>
              <div className="flex items-center gap-1.5">
                {MOODS.map((m) => (
                  <button
                    key={m.score}
                    type="button"
                    disabled={submitting}
                    onClick={() => handleSelectMood(m.score)}
                    title={m.label}
                    className={`mood-btn flex h-9 w-9 items-center justify-center rounded-lg border transition-all duration-200 ${
                      selectedMood === m.score ? m.active : `border-slate-100 bg-slate-50/80 ${m.ring}`
                    }`}
                  >
                    <span className={`mood-wa-emoji ${m.anim} flex items-center justify-center`}>
                      <MoodFaceIcon score={m.score} size={26} />
                    </span>
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 pl-1">
                <button
                  type="button"
                  onClick={handleSkip}
                  disabled={submitting}
                  className="whitespace-nowrap text-[11px] font-medium text-slate-400 hover:text-[#6854E8]"
                >
                  Skip
                </button>
                {!enpsDue && selectedMood !== 1 && (
                  <button
                    type="button"
                    disabled={!canSubmit || submitting}
                    onClick={handleSubmit}
                    className="whitespace-nowrap rounded-lg bg-[#6854E8] px-3 py-1.5 text-[11px] font-semibold text-white shadow-sm transition-colors hover:bg-[#5743D6] disabled:opacity-40"
                  >
                    Submit
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Side drawer from the right when Low mood note or eNPS is needed */}
      {open && drawerOpen && (enpsDue || selectedMood === 1) && createPortal(
        <div
          className="fixed inset-0 z-[100] flex justify-end bg-slate-900/25 backdrop-blur-[1px]"
          onClick={() => setDrawerOpen(false)}
        >
          <form
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="mood-slide-right mx-3 mt-14 sm:mt-16 sm:mr-4 sm:ml-0 mb-4 h-fit w-full max-w-[calc(100vw-1.5rem)] sm:max-w-md rounded-2xl border border-[#6854E8]/25 bg-white p-4 sm:p-5 shadow-2xl"
          >
            {done ? (
              <div className="flex flex-col items-center justify-center py-8 text-[#6854E8]">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#6854E8] text-lg text-white">✓</span>
                <p className="mt-2.5 text-base font-semibold">Thanks! ✓</p>
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#6854E8]">Daily Pulse</p>
                  {moodDue && (
                    <>
                      <h3 className="mt-0.5 text-[15px] font-semibold text-slate-900">How are you feeling today?</h3>
                      <div className="mt-3 grid grid-cols-4 gap-2">
                        {MOODS.map((m) => (
                          <button
                            key={m.score}
                            type="button"
                            onClick={() => setSelectedMood(m.score)}
                            className={`mood-btn flex flex-col items-center justify-center rounded-xl border py-2.5 transition-all duration-200 ${
                              selectedMood === m.score ? m.active : `border-slate-200 bg-slate-50/70 ${m.ring}`
                            }`}
                          >
                            <span className={`mood-wa-emoji ${m.anim} flex items-center justify-center`}>
                              <MoodFaceIcon score={m.score} size={30} />
                            </span>
                            <span className="mt-1.5 text-[11px] font-semibold text-slate-700">{m.label}</span>
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>

                {moodDue && selectedMood === 1 && (
                  <div>
                    <input
                      type="text"
                      maxLength={240}
                      value={comment}
                      onChange={e => setComment(e.target.value)}
                      placeholder="Optional note: what's behind the low day? (anonymous)"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#6854E8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#6854E8]/20"
                    />
                  </div>
                )}

                {enpsDue && (
                  <div className="border-t border-slate-100 pt-3.5">
                    <p className="text-[13px] font-semibold text-slate-900">
                      How likely are you to recommend {companyName} as a place to work?
                    </p>
                    <div className="mt-2.5 grid grid-cols-6 sm:grid-cols-11 gap-1.5 sm:gap-1">
                      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((score) => (
                        <button
                          key={score}
                          type="button"
                          onClick={() => setSelectedEnps(score)}
                          className={`h-8 rounded-lg border text-xs font-semibold transition-all duration-150 ${
                            selectedEnps === score
                              ? 'border-[#6854E8] bg-[#6854E8] text-white shadow-sm'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-[#6854E8]/40 hover:bg-[#6854E8]/5'
                          }`}
                        >
                          {score}
                        </button>
                      ))}
                    </div>
                    <div className="mt-1 flex justify-between text-[10px] text-slate-400">
                      <span>Not likely</span>
                      <span>Very likely</span>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                  <span className="text-[11px] text-slate-400">🔒 Your answers are anonymous</span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={handleSkip}
                      disabled={submitting}
                      className="text-xs font-medium text-slate-400 hover:text-slate-700"
                    >
                      Skip
                    </button>
                    <button
                      type="submit"
                      disabled={!canSubmit || submitting}
                      className="rounded-xl bg-[#6854E8] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#5743D6] disabled:opacity-40"
                    >
                      {submitting ? 'Submitting…' : 'Submit'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </form>
        </div>,
        document.body
      )}
    </>
  );
}
