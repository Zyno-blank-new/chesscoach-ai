<template>
  <div class="app-shell">
    <!-- Background grain texture -->
    <div class="bg-grain" />

    <!-- Floating token meter -->
    <div class="token-meter" :title="`Tokens used this match (paid-API equivalent cost)`">
      <span class="token-label">Tokens</span>
      <span class="token-value">{{ totalTokens.toLocaleString() }}</span>
      <span class="token-cost">~${{ estimatedCost.toFixed(4) }}</span>
    </div>

    <!-- Main content -->
    <main class="main-content">
      <!-- Left: Board area (70%) -->
      <section class="board-section">
        <!-- Move list -->
        <div class="move-list">
          <div class="move-list-header">Move History</div>
          <div class="move-pairs">
            <div v-for="(pair, i) in movePairs" :key="i" class="move-pair">
              <span class="move-num">{{ i + 1 }}.</span>
              <span class="move-san white-san">{{ pair.white }}</span>
              <span class="move-san black-san">{{ pair.black || '' }}</span>
            </div>
            <div v-if="!movePairs.length" class="no-moves">No moves yet</div>
          </div>
        </div>

        <div class="board-area">
          <ChessBoard :locked="aiThinking || !!gameOver?.over" @moveMade="onMoveMade" ref="boardRef" />
        </div>

        <!-- Game-over banner (replaces the overlay — board stays visible) -->
        <div v-if="gameOver?.over" class="game-over-banner" :class="'result-' + gameOver.result">
          <span class="game-over-text">
            {{ gameOver.result === 'win' ? 'Checkmate — you win!'
               : gameOver.result === 'lose' ? 'Checkmate — you lose'
               : gameOver.reason === 'stalemate' ? 'Stalemate' : 'Draw' }}
          </span>
          <button class="game-over-btn" @click="newGame">New Game</button>
        </div>
      </section>

      <!-- Right: Coach panel (25%) -->
      <aside class="coach-section">
        <CoachPanel :classifiedRound="classifiedRound" :isAnalyzing="isAnalyzing" :moveHistory="moves" />
      </aside>
    </main>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import ChessBoard from './components/ChessBoard.vue'
import CoachPanel from './components/CoachPanel.vue'
import { classifyMove, evaluate, type MoveClassification } from './utils/engine'
import { totalTokens, estimatedCost } from './utils/tokenStats'
import { playMove, playCheckmate, playWin, playLose } from './utils/sound'

interface MoveEvent {
  from: string
  to: string
  san: string
  fen: string
  fenBefore: string
  uci: string
}

export interface ClassifiedRound {
  userMove: MoveEvent
  userClassification: MoveClassification
  aiMove: MoveEvent | null
  aiClassification: MoveClassification | null
  fen: string
  seq: number
}

let moveSeq = 0
const classifiedRound = ref<ClassifiedRound | null>(null)
const isAnalyzing = ref(false)
const currentTurn = ref<'w' | 'b'>('w')
const moves = ref<string[]>([])
const boardRef = ref<any>(null)

const movePairs = computed(() => {
  const pairs = []
  for (let i = 0; i < moves.value.length; i += 2) {
    pairs.push({ white: moves.value[i], black: moves.value[i + 1] })
  }
  return pairs
})

const aiThinking = ref(false)

interface GameOver {
  over: boolean
  result: 'win' | 'lose' | 'draw'
  reason: 'checkmate' | 'stalemate' | 'draw'
}
const gameOver = ref<GameOver | null>(null)

function playMoveSound(_san: string, moverSide: 'user' | 'ai') {
  console.log('[sound] playMoveSound called for', moverSide)
  playMove()
}

function resolveGameOver(moverSide: 'user' | 'ai') {
  const status = boardRef.value?.getStatus?.()
  if (!status?.over) return
  if (status.reason === 'checkmate') {
    const result: 'win' | 'lose' = moverSide === 'user' ? 'win' : 'lose'
    gameOver.value = { over: true, result, reason: 'checkmate' }
    playCheckmate()
    setTimeout(() => (result === 'win' ? playWin() : playLose()), 700)
  } else {
    gameOver.value = { over: true, result: 'draw', reason: status.reason }
  }
}

function newGame() {
  boardRef.value?.reset?.()
  moves.value = []
  currentTurn.value = 'w'
  classifiedRound.value = null
  gameOver.value = null
  moveSeq = 0
}

async function onMoveMade(move: MoveEvent) {
  // Fire sound immediately — do NOT wait for Stockfish analysis.
  playMoveSound(move.san, 'user')

  moves.value.push(move.san)
  currentTurn.value = currentTurn.value === 'w' ? 'b' : 'w'

  // Silently classify the user's move — no coach bubble yet.
  isAnalyzing.value = true
  let userCls: MoveClassification | null = null
  try {
    userCls = await classifyMove(move.fenBefore, move.fen, move.uci, [...moves.value])
  } catch (err) {
    console.error('Engine analysis failed:', err)
  }

  if (!userCls) {
    isAnalyzing.value = false
    return
  }

  // If the user's move ended the game, emit the round with no opponent reply.
  if (userCls.flags.isCheckmate) {
    classifiedRound.value = {
      userMove: move,
      userClassification: userCls,
      aiMove: null,
      aiClassification: null,
      fen: move.fen,
      seq: ++moveSeq,
    }
    resolveGameOver('user')
    isAnalyzing.value = false
    return
  }

  // Stalemate / draw after user's move
  const statusAfterUser = boardRef.value?.getStatus?.()
  if (statusAfterUser?.over) {
    classifiedRound.value = {
      userMove: move, userClassification: userCls,
      aiMove: null, aiClassification: null,
      fen: move.fen, seq: ++moveSeq,
    }
    resolveGameOver('user')
    isAnalyzing.value = false
    return
  }

  // Otherwise let Stockfish reply, then emit a combined round.
  if (currentTurn.value === 'b') {
    aiThinking.value = true
    try {
      const result = await evaluate(move.fen)
      if (result.bestMove && boardRef.value) {
        const from = result.bestMove.substring(0, 2)
        const to = result.bestMove.substring(2, 4)
        const promotion = result.bestMove.length > 4 ? result.bestMove[4] : undefined
        const aiMove = boardRef.value.playMove(from, to, promotion)
        if (aiMove) {
          // Fire sound immediately when the AI piece lands on the board.
          playMoveSound(aiMove.san, 'ai')

          const aiMoveEvent: MoveEvent = { from, to, san: aiMove.san, fen: aiMove.fen, fenBefore: aiMove.fenBefore, uci: result.bestMove }
          moves.value.push(aiMove.san)
          currentTurn.value = 'w'
          const aiCls = await classifyMove(aiMove.fenBefore, aiMove.fen, result.bestMove, [...moves.value])
          classifiedRound.value = {
            userMove: move,
            userClassification: userCls,
            aiMove: aiMoveEvent,
            aiClassification: aiCls,
            fen: aiMove.fen,
            seq: ++moveSeq,
          }
          resolveGameOver('ai')
        }
      }
    } catch (err) {
      console.error('AI opponent failed:', err)
    } finally {
      aiThinking.value = false
    }
  }
  isAnalyzing.value = false
}

</script>

<style scoped>
.app-shell {
  width: 100vw;
  height: 100vh;
  display: flex;
  flex-direction: column;
  background: #0a0a0a;
  overflow: hidden;
  position: relative;
  font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  color: #e5e7eb;
}

.bg-grain {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 0;
  background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.03'/%3E%3C/svg%3E");
  background-size: 256px;
}

/* ── Main content ── */
.main-content {
  flex: 1;
  display: flex;
  overflow: hidden;
  z-index: 1;
  background: #0a0a0a;
}

/* ── Board section (70%) ── */
.board-section {
  flex: 0 0 70%;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 64px;
  padding: 0 32px 0 4px;
  overflow: hidden;
  position: relative;
}

.board-area {
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
  /* Board sizing: pick the smaller of available height / width. Vertical overhead ~22px (file labels + gap); horizontal overhead 142px (section pad + gap + move list + rank labels). */
  --board-size: min(calc(100vh - 60px), calc(70vw - 316px), 660px);
}

/* ── Move list ── */
.move-list {
  width: 160px;
  flex-shrink: 0;
  background: #111111;
  border: 1px solid #1f1f1f;
  border-radius: 10px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  max-height: 540px;
}

.move-list-header {
  padding: 12px 14px 10px;
  font-size: 12px;
  font-weight: 600;
  background: linear-gradient(90deg, #7aa7ff 0%, #c78cff 100%);
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
  text-transform: uppercase;
  letter-spacing: 0.8px;
  text-align: center;
  border-bottom: 1px solid #1f1f1f;
}

.move-pairs {
  flex: 1;
  overflow-y: auto;
  padding: 10px 0;
}

.move-pair {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px 12px;
  font-size: 14px;
  font-family: ui-monospace, 'SF Mono', Menlo, monospace;
}

.move-num {
  color: #0a84ff;
  opacity: 0.55;
  font-size: 13px;
  min-width: 22px;
  font-weight: 500;
}
.move-san {
  padding: 2px 6px;
  border-radius: 4px;
  cursor: pointer;
  transition: background 0.1s;
}
.white-san {
  color: #d1d5db;
}
.black-san {
  color: #9ca3af;
}
.move-san:hover {
  background: #1f1f1f;
}

.no-moves {
  padding: 14px;
  text-align: center;
  font-size: 13px;
  color: #4b5563;
  font-style: italic;
}

/* ── Coach section (30%) ── */
.coach-section {
  flex: 0 0 30%;
  overflow: hidden;
}

/* ── Game-over banner (floats at top-center, board stays visible) ── */
.game-over-banner {
  position: fixed;
  top: 14px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 30;
  display: inline-flex;
  align-items: center;
  gap: 14px;
  padding: 8px 8px 8px 18px;
  border-radius: 999px;
  background: rgba(20, 20, 24, 0.9);
  border: 1px solid rgba(255, 255, 255, 0.08);
  box-shadow: 0 8px 28px rgba(0, 0, 0, 0.45);
  backdrop-filter: blur(10px);
  animation: bannerIn 0.25s ease-out;
}
.game-over-banner.result-win  { border-color: rgba(124, 232, 201, 0.35); }
.game-over-banner.result-lose { border-color: rgba(239, 107, 107, 0.35); }
.game-over-banner.result-draw { border-color: rgba(156, 163, 175, 0.28); }
.game-over-text {
  font-size: 14px;
  font-weight: 600;
  color: #e5e7eb;
  letter-spacing: 0.2px;
}
.result-win  .game-over-text { color: #7ce8c9; }
.result-lose .game-over-text { color: #ef6b6b; }
.result-draw .game-over-text { color: #d1d5db; }
.game-over-btn {
  padding: 7px 16px;
  border-radius: 999px;
  border: none;
  font-size: 13px;
  font-weight: 600;
  font-family: inherit;
  color: #fff;
  background: linear-gradient(135deg, #0a84ff, #0071e3);
  cursor: pointer;
  transition: filter 0.15s, transform 0.1s;
  box-shadow: 0 2px 8px rgba(10, 132, 255, 0.35);
}
.game-over-btn:hover  { filter: brightness(1.1); }
.game-over-btn:active { transform: scale(0.97); }
@keyframes bannerIn {
  from { opacity: 0; transform: translate(-50%, -8px); }
  to   { opacity: 1; transform: translate(-50%, 0); }
}

/* ── Token meter (top-right floating pill) ── */
.token-meter {
  position: fixed;
  top: 14px;
  right: 18px;
  z-index: 20;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  border-radius: 999px;
  background: linear-gradient(135deg, rgba(10, 132, 255, 0.10), rgba(175, 82, 222, 0.08));
  border: 1px solid rgba(10, 132, 255, 0.18);
  font-size: 12px;
  color: #9ca3af;
  font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  backdrop-filter: blur(6px);
}
.token-label {
  text-transform: uppercase;
  letter-spacing: 0.6px;
  font-size: 10.5px;
  color: #6b7280;
}
.token-value {
  color: #7aa7ff;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.token-cost {
  color: #6b7280;
  font-variant-numeric: tabular-nums;
}
</style>
