import { useCallback, useEffect, useRef, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { MessageSquare, X, Send } from 'lucide-react'
import { askQuestion, addUserMessage, addBotMessage, selectChatMessages, selectChatLoading } from '../../features/chatbot/chatbotSlice'

const SUGGESTED_QUESTIONS = [
  { intent: 'LEAVE_BALANCE', label: 'How many leave days do I have left?' },
  { intent: 'LATEST_PAYSLIP', label: "What's my latest payslip status?" },
  { intent: 'ATTENDANCE_TODAY', label: 'Am I checked in today?' },
  { intent: 'PENDING_REGULARISATION', label: 'Do I have any pending regularisation requests?' },
  { intent: 'PENDING_LOAN', label: 'Do I have a pending loan request?' },
  { intent: 'PENDING_REIMBURSEMENT', label: 'Do I have a pending reimbursement request?' },
  { intent: 'NEXT_HOLIDAY', label: "What's my next holiday?" },
]

const INTENT_KEYWORDS = [
  { intent: 'LEAVE_BALANCE', keywords: ['leave balance', 'leave days', 'leaves left', 'pto', 'vacation'] },
  { intent: 'LATEST_PAYSLIP', keywords: ['payslip', 'pay slip', 'salary', 'net pay'] },
  { intent: 'ATTENDANCE_TODAY', keywords: ['checked in', 'check in', 'check-in', 'attendance'] },
  { intent: 'PENDING_REGULARISATION', keywords: ['regularisation', 'regularization'] },
  { intent: 'PENDING_LOAN', keywords: ['loan'] },
  { intent: 'PENDING_REIMBURSEMENT', keywords: ['reimbursement', 'reimburse', 'expense'] },
  { intent: 'NEXT_HOLIDAY', keywords: ['holiday'] },
]

function matchIntent(text) {
  const lower = text.toLowerCase()
  const hit = INTENT_KEYWORDS.find(({ keywords }) => keywords.some(k => lower.includes(k)))
  return hit?.intent ?? null
}

export default function ChatbotWidget() {
  const dispatch = useDispatch()
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const messages = useSelector(selectChatMessages)
  const loading = useSelector(selectChatLoading)
  const scrollRef = useRef(null)

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, loading])

  const handleAsk = useCallback((q) => {
    dispatch(addUserMessage(q.label))
    dispatch(askQuestion(q.intent))
  }, [dispatch])

  const handleSubmitDraft = useCallback((e) => {
    e.preventDefault()
    const text = draft.trim()
    if (!text || loading) return
    dispatch(addUserMessage(text))
    setDraft('')
    const intent = matchIntent(text)
    if (intent) {
      dispatch(askQuestion(intent))
    } else {
      dispatch(addBotMessage(
        "I'm not sure about that one — I can only answer questions about your leave balance, " +
        'payslip, attendance, regularisation, loan, reimbursement, and holiday requests. ' +
        'Try one of the buttons below.'
      ))
    }
  }, [dispatch, draft, loading])

  return (
    <div className="fixed bottom-20 right-4 z-40 flex flex-col items-end lg:bottom-5 lg:right-5">
      {open && (
        <div className="ui-modal-in mb-3 flex h-[28rem] w-80 flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl shadow-slate-900/15 sm:w-96">
          <div className="flex flex-shrink-0 items-center justify-between bg-[#2563EB] px-4 py-3 text-white">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-white" strokeWidth={1.9} />
              <span className="text-[13.5px] font-semibold">GrechaHR Assistant</span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close assistant"
              className="rounded-md p-1 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" strokeWidth={2} />
            </button>
          </div>

          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto bg-[#F8FAFC] p-4">
            {messages.length === 0 && (
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-3 text-[13px] leading-relaxed text-[#475569]">
                Hi! Ask me about your leave balance, latest payslip, today&apos;s attendance, or pending requests — pick a question below.
              </div>
            )}
            {messages.map((m, i) => (
              <div key={i} className={`flex ${m.from === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[85%] whitespace-pre-line rounded-2xl px-3.5 py-2 text-[13.5px] ${
                    m.from === 'user'
                      ? 'rounded-br-sm bg-[#2563EB] text-white'
                      : 'rounded-bl-sm border border-[#E2E8F0] bg-white text-[#334155]'
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex justify-start">
                <div className="rounded-2xl rounded-bl-sm border border-[#E2E8F0] bg-white px-3.5 py-2 text-[13px] text-[#94A3B8]">
                  Thinking...
                </div>
              </div>
            )}
          </div>

          <form onSubmit={handleSubmitDraft} className="flex flex-shrink-0 gap-2 border-t border-[#E2E8F0] bg-white p-3">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              disabled={loading}
              placeholder="Type your question..."
              className="flex-1 rounded-full border border-[#CBD5E1] px-3.5 py-1.5 text-[13.5px] text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15 disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={loading || !draft.trim()}
              className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-[#2563EB] text-white transition-colors hover:bg-[#1D4ED8] disabled:opacity-50"
              title="Send"
              aria-label="Send"
            >
              <Send className="h-3.5 w-3.5" strokeWidth={2} />
            </button>
          </form>

          <div className="flex flex-shrink-0 gap-1.5 overflow-x-auto border-t border-[#F1F5F9] bg-white p-2.5">
            {SUGGESTED_QUESTIONS.map(q => (
              <button
                key={q.intent}
                type="button"
                onClick={() => handleAsk(q)}
                disabled={loading}
                className="flex-shrink-0 whitespace-nowrap rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1 text-xs font-medium text-[#1D4ED8] transition-colors hover:bg-[#DBEAFE] disabled:opacity-50"
              >
                {q.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="flex h-13 w-13 items-center justify-center rounded-full bg-[#2563EB] text-white shadow-lg shadow-[#2563EB]/30 transition-all duration-150 hover:scale-105 hover:bg-[#1D4ED8] active:scale-95"
        title="Ask the assistant"
        aria-label="Ask the assistant"
      >
        {open ? <X className="h-5 w-5" strokeWidth={2} /> : <MessageSquare className="h-5 w-5" strokeWidth={1.9} />}
      </button>
    </div>
  )
}
