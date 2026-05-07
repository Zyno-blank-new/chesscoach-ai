<template>
  <div class="coach-panel">

    <!-- Message feed -->
    <div ref="feedEl" class="message-feed">
      <div v-for="(msg, i) in messages" :key="i"
        class="message-row" :class="msg.role">

        <!-- Round bubble: your move + opponent's reply + combined comment -->
        <div
          v-if="msg.role === 'coach' && msg.round"
          class="bubble move-bubble round-bubble"
        >
          <div class="move-header move-you-row">
            <span class="move-label">You</span>
            <span class="quality-badge" :class="'quality-' + msg.round.userQuality">
              {{ qualityLabels[msg.round.userQuality] }}
            </span>
            <span class="move-san">{{ msg.round.userSan }}</span>
            <span class="piece-square piece-square-white">
              <span class="piece-icon piece-white">{{ msg.round.userIcon }}</span>
            </span>
          </div>

          <div v-if="msg.round.aiSan" class="move-header move-ai-row">
            <span class="move-label">Opponent</span>
            <span class="quality-badge" :class="'quality-' + msg.round.aiQuality!">
              {{ qualityLabels[msg.round.aiQuality!] }}
            </span>
            <span class="move-san">{{ msg.round.aiSan }}</span>
            <span class="piece-square piece-square-black">
              <span class="piece-icon piece-black">{{ msg.round.aiIcon }}</span>
            </span>
          </div>

          <p class="short-text">
            <span v-if="msg.round.shortText">{{ msg.round.shortText }}</span>
            <span v-else-if="msg.round.isLoadingShort" class="inline-dots">
              <span class="dot" /><span class="dot" /><span class="dot" />
            </span>
          </p>

          <div v-if="msg.round.showDetails" class="details-block">
            <p v-if="msg.round.detailedText">{{ msg.round.detailedText }}</p>
            <span v-else-if="msg.round.isLoadingDetails" class="inline-dots">
              <span class="dot" /><span class="dot" /><span class="dot" />
            </span>
          </div>

          <button class="details-btn" @click="toggleDetails(i)">
            {{ msg.round.showDetails ? 'Hide details' : 'Show details' }}
          </button>
        </div>

        <div v-else-if="msg.role === 'coach'" class="bubble coach-bubble">
          <p>{{ msg.text }}</p>
        </div>

        <div v-else class="bubble user-bubble">
          <p>{{ msg.text }}</p>
        </div>
      </div>

      <!-- Typing indicator -->
      <div v-if="isTyping" class="message-row coach">
        <div class="bubble coach-bubble typing-bubble">
          <span class="dot" /><span class="dot" /><span class="dot" />
        </div>
      </div>

    </div>

    <!-- Quick prompts -->
    <div class="quick-prompts">
      <button
        v-for="prompt in quickPrompts"
        :key="prompt"
        class="quick-btn"
        @click="sendMessage(prompt)"
      >{{ prompt }}</button>
    </div>

    <!-- Input pill -->
    <div class="input-area">
      <input
        v-model="userInput"
        class="chat-input"
        placeholder="Ask Sir Knight..."
        @keydown.enter="sendMessage()"
      />
      <button class="send-btn" @click="sendMessage()" :disabled="!userInput.trim()">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
          <path d="M2 21l21-9L2 3v7l15 2-15 2v7z"/>
        </svg>
      </button>
    </div>

  </div>
</template>

<script setup lang="ts">
import { ref, nextTick, watch, onMounted } from 'vue'
import type { MoveClassification, MoveQuality } from '../utils/engine'
import { explainRoundStream, askCoachStream, isApiKeyConfigured } from '../utils/gemini'

interface MoveEvent { from: string; to: string; san: string; fen: string; fenBefore: string; uci: string }
interface ClassifiedRound {
  userMove: MoveEvent
  userClassification: MoveClassification
  aiMove: MoveEvent | null
  aiClassification: MoveClassification | null
  fen: string
  seq: number
}

interface RoundBubble {
  userSan: string
  userQuality: MoveQuality
  userIcon: string
  aiSan: string | null
  aiQuality: MoveQuality | null
  aiIcon: string | null
  fen: string
  userClassification: MoveClassification
  aiClassification: MoveClassification | null
  shortText: string
  detailedText: string
  isLoadingShort: boolean
  isLoadingDetails: boolean
  showDetails: boolean
}

interface Message {
  role: 'coach' | 'user'
  text: string
  time: string
  round?: RoundBubble
}

const props = defineProps<{
  classifiedRound: ClassifiedRound | null
  isAnalyzing: boolean
  moveHistory: string[]
}>()

const messages = ref<Message[]>([])

onMounted(() => {
  setTimeout(() => {
    messages.value.push({
      role: 'coach',
      text: "I'm Sir Knight — your personal chess coach powered by Stockfish and Gemini. Make a move and I'll analyze it and explain the reasoning.",
      time: now(),
    })
    scrollToBottom()
  }, 400)
})
const userInput = ref('')
const isTyping  = ref(false)
const feedEl    = ref<HTMLElement | null>(null)
let lastSeq = -1

const quickPrompts = [
  'Why was that a mistake?',
  'What should I play next?',
  'What pattern is this?',
  'Explain the plan',
]

const qualityLabels: Record<MoveQuality, string> = {
  best: 'Best move',
  good: 'Good move',
  inaccuracy: 'Inaccuracy',
  mistake: 'Mistake',
  blunder: 'Blunder',
}

const PIECE_UNICODE: Record<'w' | 'b', Record<'K' | 'Q' | 'R' | 'B' | 'N' | 'P', string>> = {
  w: { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙' },
  b: { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟' },
}

function pieceLetterFromSan(san: string): 'K' | 'Q' | 'R' | 'B' | 'N' | 'P' {
  if (san.startsWith('O-O')) return 'K'
  const first = san[0]
  if (first === 'K' || first === 'Q' || first === 'R' || first === 'B' || first === 'N') return first
  return 'P'
}

function now() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

async function sendMessage(text?: string) {
  const content = text || userInput.value.trim()
  if (!content) return
  messages.value.push({ role: 'user', text: content, time: now() })
  userInput.value = ''
  await scrollToBottom()

  // Before any move is played, move-specific questions have nothing to answer.
  // Short-circuit with a friendly nudge instead of letting the model hallucinate.
  if (props.moveHistory.length === 0) {
    messages.value.push({
      role: 'coach',
      text: "No moves yet — make your first move on the board and I'll analyze it. If you'd like general opening advice, try taking a central pawn (e4 or d4) and developing knights before bishops.",
      time: now(),
    })
    await scrollToBottom()
    return
  }

  if (isApiKeyConfigured()) {
    const msgIndex = messages.value.length
    messages.value.push({ role: 'coach', text: '', time: now() })
    isTyping.value = false
    await scrollToBottom()

    try {
      const fen = props.classifiedRound?.fen || null
      await askCoachStream(content, fen, props.moveHistory, (token) => {
        messages.value[msgIndex].text += token
        scrollToBottom()
      })
    } catch (err: any) {
      console.error('Gemini error:', err)
      messages.value[msgIndex].text = 'I had trouble reaching Gemini. Check that your VITE_GEMINI_API_KEY is set and your network is up.'
    }
  } else {
    messages.value.push({ role: 'coach', text: 'Gemini is not configured. Add VITE_GEMINI_API_KEY to your .env to enable the coach.', time: now() })
  }
  await scrollToBottom()
}

async function scrollToBottom() {
  await nextTick()
  if (feedEl.value) feedEl.value.scrollTop = feedEl.value.scrollHeight
}

watch(() => props.isAnalyzing, async (analyzing) => {
  if (analyzing) {
    isTyping.value = true
    await scrollToBottom()
  } else {
    isTyping.value = false
  }
})

watch(() => props.classifiedRound, async (cr) => {
  if (!cr || cr.seq === lastSeq) return
  lastSeq = cr.seq

  const userIcon = PIECE_UNICODE.w[pieceLetterFromSan(cr.userMove.san)]
  const aiIcon = cr.aiMove ? PIECE_UNICODE.b[pieceLetterFromSan(cr.aiMove.san)] : null

  const bubble: RoundBubble = {
    userSan: cr.userMove.san,
    userQuality: cr.userClassification.quality,
    userIcon,
    aiSan: cr.aiMove?.san || null,
    aiQuality: cr.aiClassification?.quality || null,
    aiIcon,
    fen: cr.fen,
    userClassification: cr.userClassification,
    aiClassification: cr.aiClassification,
    shortText: '',
    detailedText: '',
    isLoadingShort: true,
    isLoadingDetails: false,
    showDetails: false,
  }

  const msgIndex = messages.value.length
  messages.value.push({ role: 'coach', text: '', time: now(), round: bubble })
  isTyping.value = false
  await scrollToBottom()

  if (!isApiKeyConfigured()) {
    bubble.shortText = fallbackShort(cr)
    bubble.isLoadingShort = false
    return
  }

  try {
    await explainRoundStream(
      cr.userMove.san,
      cr.userClassification,
      cr.aiMove?.san || null,
      cr.aiClassification,
      cr.fen,
      props.moveHistory,
      (token) => {
        const m = messages.value[msgIndex].round
        if (!m) return
        m.shortText += token
        scrollToBottom()
      },
      'short',
    )
  } catch (err) {
    console.error('Round explanation failed:', err)
    if (!bubble.shortText) bubble.shortText = fallbackShort(cr)
  } finally {
    bubble.isLoadingShort = false
  }
})

function fallbackShort(cr: ClassifiedRound): string {
  const u = cr.userMove.san
  const a = cr.aiMove?.san
  return a ? `You played ${u}, opponent replied ${a}.` : `You played ${u}.`
}

async function toggleDetails(i: number) {
  const m = messages.value[i].round
  if (!m) return

  if (m.showDetails) {
    m.showDetails = false
    return
  }

  m.showDetails = true
  await scrollToBottom()
  if (m.detailedText || m.isLoadingDetails) return

  if (!isApiKeyConfigured()) {
    m.detailedText = 'Detailed explanation requires the Gemini API key.'
    return
  }

  m.isLoadingDetails = true
  try {
    await explainRoundStream(
      m.userSan,
      m.userClassification,
      m.aiSan,
      m.aiClassification,
      m.fen,
      props.moveHistory,
      (token) => {
        const cur = messages.value[i].round
        if (!cur) return
        cur.detailedText += token
        scrollToBottom()
      },
      'detailed',
    )
  } catch (err) {
    console.error('Detailed explanation failed:', err)
    if (!m.detailedText) m.detailedText = 'Could not fetch detailed analysis.'
  } finally {
    m.isLoadingDetails = false
  }
}
</script>

<style scoped>
/* Minimal, ChatGPT/Gemini-inspired palette — flat surfaces, muted color */
.coach-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: transparent;
  padding: 10vh 28px 10vh 4px;
  font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  --text: #e5e7eb;
  --text-muted: #9ca3af;
  --text-dim: #6b7280;
  --divider: rgba(255, 255, 255, 0.06);
  --surface-1: rgba(255, 255, 255, 0.03);
  --surface-2: rgba(255, 255, 255, 0.06);
}

.message-feed {
  flex: 1;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 8px 4px 8px;
  scrollbar-width: none;
  -ms-overflow-style: none;
}
.message-feed::-webkit-scrollbar {
  width: 0;
  height: 0;
  display: none;
}

.message-row {
  display: flex;
}
.message-row.user {
  justify-content: flex-end;
}

.bubble {
  max-width: 96%;
  padding: 12px 15px;
  border-radius: 12px;
}
.bubble p {
  margin: 0;
  font-size: 15px;
  line-height: 1.6;
  color: var(--text);
}

/* Assistant reply — no bubble, like ChatGPT/Gemini */
.coach-bubble {
  background: transparent;
  padding: 2px 2px;
  color: var(--text);
  max-width: 100%;
}
.coach-bubble p {
  color: var(--text);
}

/* User chat bubble — subtle gray pill */
.user-bubble {
  background: var(--surface-2);
  color: var(--text);
  border-radius: 14px;
}

/* ── Move cards ───────────────────────────────────────── */
.move-bubble {
  border: 1px solid var(--divider);
  border-radius: 10px;
  padding: 12px 14px;
  max-width: 100%;
  width: 100%;
}
.round-bubble {
  background: var(--surface-1);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.move-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}
.move-ai-row {
  padding-top: 8px;
  border-top: 1px dashed var(--divider);
}
.move-label {
  font-size: 10.5px;
  text-transform: uppercase;
  letter-spacing: 0.6px;
  color: var(--text-dim);
  min-width: 54px;
}
.piece-square {
  margin-left: auto;
  width: 32px;
  height: 32px;
  border-radius: 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  border: 1px solid var(--divider);
}
.piece-square-white {
  background: rgba(255, 255, 255, 0.08);
}
.piece-square-black {
  background: rgba(0, 0, 0, 0.45);
}
.piece-icon {
  font-size: 20px;
  line-height: 1;
}
.piece-white { color: #f3f4f6; }
.piece-black { color: #cbd5e1; }

.move-san {
  font-family: ui-monospace, 'SF Mono', Menlo, monospace;
  font-size: 14.5px;
  font-weight: 500;
  color: var(--text);
  letter-spacing: 0.2px;
}

.short-text {
  margin: 0 0 10px !important;
  color: var(--text);
  font-size: 15px;
  line-height: 1.6;
}
.details-block {
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--divider);
}
.details-block p {
  color: var(--text);
  font-size: 15px;
  line-height: 1.6;
}

.details-btn {
  margin-top: 2px;
  font-size: 13px;
  font-weight: 500;
  padding: 4px 0;
  border: none;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  font-family: inherit;
  transition: color 0.15s;
}
.details-btn:hover:not(:disabled) {
  color: #0a84ff;
}
.details-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

/* ── Quality badge — filled rectangle, color tied to quality ── */
.quality-badge {
  display: inline-flex;
  align-items: center;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.3px;
  text-transform: uppercase;
  padding: 4px 10px;
  border-radius: 4px;
  line-height: 1;
}
.quality-best {
  background: rgba(34, 197, 94, 0.16);
  color: #4ade80;
}
.quality-good {
  background: rgba(96, 165, 250, 0.16);
  color: #60a5fa;
}
.quality-inaccuracy {
  background: rgba(234, 179, 8, 0.16);
  color: #eab308;
}
.quality-mistake {
  background: rgba(249, 115, 22, 0.16);
  color: #f97316;
}
.quality-blunder {
  background: rgba(239, 68, 68, 0.16);
  color: #ef4444;
}

/* ── Typing / inline dots ─────────────────────────────── */
.typing-bubble {
  display: flex;
  gap: 4px;
  align-items: center;
  padding: 6px 2px;
  background: transparent !important;
}
.inline-dots {
  display: inline-flex;
  gap: 4px;
  align-items: center;
  vertical-align: middle;
}
.dot {
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--text-dim);
  animation: bounce 1.2s infinite;
}
.dot:nth-child(2) { animation-delay: 0.2s; }
.dot:nth-child(3) { animation-delay: 0.4s; }
@keyframes bounce {
  0%, 60%, 100% { transform: translateY(0); opacity: 0.35; }
  30%            { transform: translateY(-4px); opacity: 1; }
}

/* ── Quick prompts ─────────────────────────────────────── */
.quick-prompts {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 10px 4px 14px;
}
.quick-btn {
  font-size: 13.5px;
  padding: 8px 14px;
  border-radius: 999px;
  border: 1px solid transparent;
  background:
    linear-gradient(#0a0a0a, #0a0a0a) padding-box,
    linear-gradient(135deg, rgba(74, 144, 255, 0.35) 0%, rgba(175, 82, 222, 0.3) 50%, rgba(255, 107, 158, 0.3) 100%) border-box;
  color: var(--text-muted);
  cursor: pointer;
  transition: color 0.2s, transform 0.15s, filter 0.2s;
  font-family: inherit;
  white-space: nowrap;
}
.quick-btn:hover {
  color: var(--text);
  filter: brightness(1.15) saturate(1.2);
  transform: translateY(-1px);
}

/* ── Input row ─────────────────────────────────────────── */
.input-area {
  display: flex;
  align-items: center;
  margin: 0 4px 4px;
  background: var(--surface-2);
  border: 1.5px solid rgba(120, 90, 220, 0.45);
  border-radius: 14px;
  padding: 4px 6px 4px 16px;
  transition: border-color 0.15s, box-shadow 0.15s;
}
.input-area:focus-within {
  border-color: rgba(140, 110, 240, 0.75);
  box-shadow: 0 0 0 3px rgba(120, 90, 220, 0.14);
}
.chat-input {
  flex: 1;
  background: transparent;
  border: none;
  outline: none;
  font-size: 14px;
  color: var(--text);
  font-family: inherit;
  padding: 6px 0;
}
.chat-input::placeholder { color: var(--text-dim); }

.send-btn {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: linear-gradient(135deg, #0a84ff, #0071e3);
  border: none;
  color: #fff;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: filter 0.15s, transform 0.1s, background 0.15s;
  box-shadow: 0 1px 3px rgba(10, 132, 255, 0.35);
}
.send-btn:hover:not(:disabled) {
  filter: brightness(1.1);
}
.send-btn:active:not(:disabled) {
  transform: scale(0.96);
}
.send-btn:disabled {
  background: var(--surface-2);
  color: var(--text-dim);
  cursor: not-allowed;
  box-shadow: none;
}
</style>
