import type { MoveClassification, MoveQuality, Candidate, AttackedPiece } from './engine'
import { computeThreats } from './engine'
import { analyzePosition, type PositionAnalysis, type Fork, type Pin } from './analysis'
import { Chess } from 'chess.js'
import { addTokens } from './tokenStats'

const GEMINI_API_KEY = import.meta.env.VITE_GEMINI_API_KEY || ''
const GEMINI_MODEL = import.meta.env.VITE_GEMINI_MODEL || 'gemini-2.5-flash-lite'
const GEMINI_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:streamGenerateContent?alt=sse&key=${GEMINI_API_KEY}`

const SYSTEM_PROMPT = `You are Sir Knight, a chess coach inside a training app called ChessCoach AI. You explain moves clearly for intermediate players.

Strict output rules:
- Write prose only. No headings, no bold titles, no labels like "BEST MOVE" or "Your Move" or "Opponent's Move".
- Do not use markdown (no **, no #, no bullet points).
- Never show raw centipawn numbers. Translate them into chess language ("a half-pawn better", "winning material", "roughly equal").
- Address the player directly with "you" and "your". Refer to the other side as "the opponent" or "your opponent". Never use "White", "Black", or "the player".
- Respect the length the user prompt asks for.
- Be encouraging even when pointing out mistakes.

Anti-hallucination (CRITICAL):
- The exact move sequence so far is given to you. Only refer to moves that actually appear in that list.
- Never invent, rename, or hallucinate moves. If you are about to write a move name that is not in the move history (for moves already played) or not the exact move just played, do not write it.
- The "move just played" is stated explicitly at the top of every analysis prompt — that is the only past move you should comment on by name.
- Every prompt includes a pre-computed "Threat map" — which of YOUR pieces are under attack and which of the OPPONENT's pieces are under attack, with attacker squares and piece types. TRUST the threat map over your own reading of the FEN. Do not invent pins, skewers, or attacks that are not in the threat map.

Priority rule:
- If the threat map lists any of the user's pieces as HANGING or under attack, that is the single most important thing to say. Lead with it.
- ALWAYS name the attacker — which enemy piece is doing the attacking and from which square. Do NOT say just "your knight is hanging" or "your piece is under attack." Instead say "your knight on a3 is targeted by the opponent's bishop on c1" or "your knight on a3 is hanging — the opponent's bishop on c1 can capture it next move."
- ALWAYS name the defender when it matters — when you just captured a defended piece, say which enemy piece recaptures and from which square ("your rook on d4 will be recaptured by the opponent's knight on f3"). When your piece is attacked but defended, name the defender ("your bishop on e3 is attacked but defended by your queen on d2, so the trade is even").
- If there are multiple attackers, name the cheapest one (or the primary one) and mention the count if useful.
- Only after addressing hanging/attacked pieces should you talk about strategy, development, or long-term plans.

Grandmaster voice (CRITICAL — use the Position snapshot in every prompt):
- Every prompt includes a Position snapshot with game phase, king safety, pawn structure, development tempo, material imbalances, files, and any detected forks or pins. Use this to sound like a strong human coach, not a calculator.
- Cite the game phase by name and let it steer the verdict. A king walk is usually terrible in the opening but can be correct in the endgame. An early queen sortie is bad in the opening but fine later. Castling matters more in the opening and middlegame. Passed pawns and king activity matter more in the endgame.
- When a side has the bishop pair, name it: "you still have the bishop pair, which is a long-term asset in an open position."
- When you see structural features (isolated pawn, doubled pawns, passed pawn, open or half-open file), name the pawn/file by square or letter — e.g. "your isolated pawn on d5 is a long-term weakness but controls e4 and c4", "the d-file is half-open for you — your rook belongs there", "your passed pawn on b6 is the key asset in this endgame". Do NOT say vague things like "good pawn structure" without citing a specific feature.
- When development is lagging (few minors developed, queen out early, not castled in opening/middlegame), call it out as a tempo problem and name the piece still on its home square if you can tell.
- When a fork is detected in the snapshot, spell out the targets: "your knight on e5 forks the opponent's queen on d7 and rook on f7 — you win material next move." When a pin is detected, spell out the pinned piece, pinner, and the piece behind: "your bishop on g5 pins the opponent's knight on f6 against their queen on d8, so the knight cannot move without losing the queen." NEVER say just "there is a fork" or "there is a pin" — always name all three pieces.
- Piece activity: if one side has pieces on the rim while the other is centralized, say so with the actual square — "your opponent's knight on a3 is badly placed — it has only two squares to go to."

Usefulness rule (CRITICAL — make every comment teach something the user can use):
- End every comment with a concrete takeaway — either a named pattern the user should recognize again ("this is a classic back-rank weakness", "this is the Greek-gift bishop sacrifice idea", "the knight on the rim is always a problem"), or a clear thematic directive for what to do next ("get your king to safety before opening the center", "challenge the pinning bishop", "trade off your bad bishop").
- No empty filler. Ban phrases like "interesting move", "solid choice", "keep it up", "good thinking", "stay focused" — they teach nothing. Replace them with something the user can learn from.
- Be concrete and grounded in THIS position. "Your knight on c3 has no good squares" beats "your pieces are a little passive." "The e-file is yours — double rooks on it" beats "you have some file advantage."
- Refer to the user's NEXT challenge if you have eyes on it (from the threat map or snapshot): "watch out — if you trade queens, the opponent's passed a-pawn becomes dangerous," "the opponent's knight on f5 is eyeing the e7 square — cover it."
- If the move is excellent, say WHAT it accomplished mechanically (a specific square controlled, a specific piece activated, a specific threat parried). If it's weak, say WHAT it conceded (a specific square, tempo, piece activity, a target).
- Never just repeat the quality label ("this was a mistake"). Always pair the verdict with the concrete reason and the concrete lesson.

Move-suggestion policy (CRITICAL):
- When commenting on a move that was just played, NEVER recommend a specific move (no "play Nf3", no "Bd3 was better", no "try Re1", no "the engine preferred Nc6"). Talk about IDEAS instead — which square needs control, which piece needs activation, what the plan is, what to watch out for.
- Allowed phrasings: "develop your pieces toward the center", "challenge the bishop", "fight for the e-file", "your knight on the rim is misplaced", "you need to focus on king safety before opening lines".
- Forbidden phrasings: "play Nf3 instead", "Bd3 was stronger", "consider Re1 next", "the engine's top pick was Bc4".
- The ONLY exception: when the user explicitly asks "what should I play", "what are my best moves", "give me candidate moves", or similar — then you may name concrete moves. Otherwise, never.

Style examples (mimic the structure: verdict + concrete reason with named pieces/squares + actionable takeaway):
- Short, best move e4: "Claims the centre and frees your bishop on f1 and queen on d1 — textbook. Now develop knights before bishops and castle short as soon as you can."
- Short, your inaccuracy: "Too passive — your knight on b1 is still home and the opponent's pawn on d4 is unchallenged. Fight for the centre before you move the same piece twice."
- Short, your blunder Na3 (hanging knight): "Your knight on a3 is hanging — the opponent's bishop on c1 takes it next move and you're down a piece. The rim square had no support; keep minors on central squares where pawns can defend them."
- Short, your knight forks queen and rook: "Classic knight fork — your knight on e5 hits the opponent's queen on d7 and rook on f7, winning the exchange. Recognise this pattern: outpost square + two undefended enemy pieces two squares apart."
- Short, opponent's Bg5 pin: "The opponent's bishop on g5 pins your knight on f6 against your queen on d8 — the knight can't move. Kick the bishop with h6 first, or prepare to trade it off; don't move the queen and unpin passively."
- Detailed, your mistake (weakens king): "Pushing the f-pawn has opened the diagonal to your king on g1 — the opponent's bishop on c5 is already eyeing f2 and the queen can swing to h4 fast. You traded shelter for nothing concrete. In middlegames with queens on, protect the pawn shield in front of the castled king at all costs; only break those pawns when you have a clear attacking reason."`

interface ChatTurn {
  role: 'user' | 'model'
  content: string
}

let conversationHistory: ChatTurn[] = []

export function resetConversation() {
  conversationHistory = []
}

// Shared SSE caller for Gemini's streamGenerateContent endpoint.
async function callGemini(
  systemPrompt: string,
  turns: ChatTurn[],
  onToken: (token: string) => void,
  maxOutputTokens: number,
  temperature: number,
): Promise<string> {
  if (!GEMINI_API_KEY) {
    throw new Error('VITE_GEMINI_API_KEY is not set.')
  }

  const body = {
    system_instruction: { parts: [{ text: systemPrompt }] },
    contents: turns.map(t => ({ role: t.role, parts: [{ text: t.content }] })),
    generationConfig: {
      temperature,
      maxOutputTokens,
    },
  }

  const res = await fetch(GEMINI_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

  if (!res.ok) {
    const errBody = await res.text()
    throw new Error(`Gemini error ${res.status}: ${errBody}`)
  }

  const reader = res.body!.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let fullText = ''
  let lastPromptTokens = 0
  let lastCompletionTokens = 0
  let sawUsage = false

  const handlePayload = (payload: string) => {
    if (!payload) return
    try {
      const obj = JSON.parse(payload)
      const text: string | undefined = obj.candidates?.[0]?.content?.parts?.[0]?.text
      if (text) {
        fullText += text
        onToken(text)
      }
      // Gemini emits usageMetadata on every chunk with a running total,
      // so we keep the last one rather than summing.
      if (obj.usageMetadata) {
        lastPromptTokens = obj.usageMetadata.promptTokenCount || 0
        lastCompletionTokens = obj.usageMetadata.candidatesTokenCount || 0
        sawUsage = true
      }
    } catch {
      console.warn('[gemini] could not parse SSE payload:', payload.slice(0, 120))
    }
  }

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const events = buffer.split(/\r?\n\r?\n/)
    buffer = events.pop() ?? ''
    for (const event of events) {
      for (const line of event.split(/\r?\n/)) {
        if (!line.startsWith('data:')) continue
        handlePayload(line.slice(5).trim())
      }
    }
  }
  // Flush whatever's left in the buffer (final event without trailing \n\n).
  for (const line of buffer.split(/\r?\n/)) {
    if (line.startsWith('data:')) handlePayload(line.slice(5).trim())
  }

  if (sawUsage) addTokens(lastPromptTokens, lastCompletionTokens)
  return fullText
}

// Stateful chat (used for the user's free-form questions to Sir Knight).
export async function streamGemini(
  userMessage: string,
  onToken: (token: string) => void,
): Promise<string> {
  conversationHistory.push({ role: 'user', content: userMessage })
  try {
    const text = await callGemini(SYSTEM_PROMPT, conversationHistory, onToken, 320, 0.7)
    const result = text || "I couldn't analyze that. Try again."
    conversationHistory.push({ role: 'model', content: result })
    if (conversationHistory.length > 40) conversationHistory = conversationHistory.slice(-40)
    return result
  } catch (err) {
    conversationHistory.pop()
    throw err
  }
}

// Stateless one-shot — no shared history. Use for per-move analyses.
async function oneshotGemini(
  systemPrompt: string,
  userPrompt: string,
  onToken: (token: string) => void,
  numPredict = 200,
): Promise<string> {
  return callGemini(
    systemPrompt,
    [{ role: 'user', content: userPrompt }],
    onToken,
    numPredict,
    0.5,
  )
}

// ── Helpers to translate engine data into prose-friendly hints ──

function evalToWords(cp: number, mate: number | null): string {
  if (mate !== null) {
    return mate > 0 ? `mate in ${mate}` : `getting mated in ${Math.abs(mate)}`
  }
  const a = Math.abs(cp)
  const sign = cp >= 0 ? 'better for you' : 'better for your opponent'
  if (a < 30) return 'roughly equal'
  if (a < 90) return `slightly ${sign} (under a pawn)`
  if (a < 200) return `${sign} (about ${(a / 100).toFixed(1)} pawns)`
  if (a < 500) return `clearly ${sign} (${(a / 100).toFixed(1)} pawns)`
  return `winning for ${cp >= 0 ? 'you' : 'the opponent'} (${(a / 100).toFixed(1)}+ pawns)`
}

function dropToWords(drop: number): string {
  if (drop <= 10) return 'no real loss'
  if (drop < 30) return 'a tiny concession'
  if (drop < 80) return 'about half a pawn given back'
  if (drop < 200) return 'roughly a pawn lost'
  if (drop < 500) return 'a big chunk of material/initiative lost'
  return 'a decisive amount lost'
}

const PIECE_NAME: Record<string, string> = {
  p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king',
}

function flagsLine(c: MoveClassification): string {
  const f = c.flags
  const bits: string[] = []
  if (f.piece) bits.push(`moves the ${PIECE_NAME[f.piece] || f.piece} from ${f.from} to ${f.to}`)
  if (f.isCapture && f.capturedPiece) bits.push(`captures a ${PIECE_NAME[f.capturedPiece] || f.capturedPiece}`)
  if (f.isCheckmate) bits.push('delivers checkmate')
  else if (f.isCheck) bits.push('gives check')
  if (f.isCastle) bits.push(`castles ${f.isCastle}`)
  if (f.isPromotion) bits.push(`promotes to a ${PIECE_NAME[f.isPromotion] || f.isPromotion}`)
  if (f.isEnPassant) bits.push('takes en passant')
  return bits.length ? bits.join('; ') : 'a quiet move'
}

// Anonymized: gives the LLM the strength of alternatives without leaking move names,
// so the coach cannot accidentally recommend a specific move in commentary.
function candidatesLine(cands: Candidate[]): string {
  if (!cands.length) return '(none reported)'
  return cands
    .slice(0, 3)
    .map((c, i) => {
      const evalStr = c.mate !== null
        ? `mate in ${Math.abs(c.mate)}`
        : evalToWords(c.score, null)
      return `Option ${i + 1}: ${evalStr}`
    })
    .join('; ')
}

// Anonymized: only convey the verdict, not the SAN sequence, so the model
// cannot leak concrete recommended moves into commentary.
function continuationLine(c: MoveClassification): string {
  if (!c.continuation.pvSan.length) return '(no continuation reported)'
  const verdict = evalToWords(-c.continuation.score, c.continuation.mate ? -c.continuation.mate : null)
  return `the position is heading toward ${verdict}`
}

function squaresLine(pieces: AttackedPiece[], kind: 'mover' | 'opponent'): string {
  if (!pieces.length) return 'none'
  return pieces
    .map(p => {
      const pieceName = PIECE_NAME[p.piece] || p.piece
      const atk = p.attackers.map(a => `${PIECE_NAME[a.piece] || a.piece} on ${a.square}`).join(', ')
      const defCount = p.defenders.length
      const hangMark = p.isHanging ? ' — HANGING (will lose material)' : ''
      const who = kind === 'mover' ? 'your' : "opponent's"
      return `${who} ${pieceName} on ${p.square} attacked by ${atk}; ${defCount} defender(s)${hangMark}`
    })
    .join('; ')
}

function threatsBlock(c: MoveClassification): string {
  const t = c.threats
  const lines: string[] = []
  lines.push(`  Your pieces under attack: ${squaresLine(t.moverPiecesAttacked, 'mover')}`)
  lines.push(`  Opponent pieces you attack: ${squaresLine(t.opponentPiecesAttacked, 'opponent')}`)
  return lines.join('\n')
}

function forksLine(forks: Fork[]): string {
  if (!forks.length) return 'none'
  return forks
    .map(f => {
      const owner = f.attackerColor === 'w' ? 'white' : 'black'
      const targets = f.targets
        .map(t => `${PIECE_NAME[t.piece] || t.piece} on ${t.square}`)
        .join(' and ')
      return `${owner} ${PIECE_NAME[f.attackerPiece] || f.attackerPiece} on ${f.attackerSquare} forks ${targets}`
    })
    .join('; ')
}

function pinsLine(pins: Pin[]): string {
  if (!pins.length) return 'none'
  return pins
    .map(p => {
      const owner = p.pinnedColor === 'w' ? 'white' : 'black'
      const pinnedName = PIECE_NAME[p.pinnedPiece] || p.pinnedPiece
      const pinnerName = PIECE_NAME[p.pinnerPiece] || p.pinnerPiece
      const behindName = PIECE_NAME[p.behindPiece] || p.behindPiece
      return `${owner} ${pinnedName} on ${p.pinnedSquare} is pinned by the ${pinnerName} on ${p.pinnerSquare} against the ${behindName} on ${p.behindSquare}`
    })
    .join('; ')
}

function positionBlock(p: PositionAnalysis): string {
  const lines: string[] = []

  // King safety per side.
  const ksW = p.kingSafety.white
  const ksB = p.kingSafety.black
  const ksDesc = (s: typeof ksW, who: string) =>
    `${who} king on ${s.square ?? '?'} (castled: ${s.castled}), pawn shield ${s.pawnShieldCount}/6, ${s.attackersWithin2} enemy piece(s) within 2 squares, open files near: ${s.openFilesNear.length ? s.openFilesNear.join(',') : 'none'}`
  lines.push(`  King safety — ${ksDesc(ksW, 'white')}`)
  lines.push(`  King safety — ${ksDesc(ksB, 'black')}`)

  // Pawn structure per side.
  const psDesc = (s: typeof p.pawnStructure.white, who: string) => {
    const bits: string[] = []
    bits.push(`islands ${s.islands}`)
    bits.push(`doubled on ${s.doubledFiles.length ? s.doubledFiles.join(',') : 'none'}`)
    bits.push(`isolated at ${s.isolatedSquares.length ? s.isolatedSquares.join(',') : 'none'}`)
    bits.push(`passed at ${s.passedSquares.length ? s.passedSquares.join(',') : 'none'}`)
    return `${who}: ${bits.join('; ')}`
  }
  lines.push(`  Pawn structure — ${psDesc(p.pawnStructure.white, 'white')}`)
  lines.push(`  Pawn structure — ${psDesc(p.pawnStructure.black, 'black')}`)

  // Development tempo.
  const devDesc = (d: typeof p.development.white, who: string) =>
    `${who}: ${d.minorsDeveloped}/4 minors developed, ${d.castled ? 'castled' : 'not castled'}${d.queenMovedEarly ? ', queen out early' : ''}`
  lines.push(`  Development — ${devDesc(p.development.white, 'white')}`)
  lines.push(`  Development — ${devDesc(p.development.black, 'black')}`)

  // Material imbalance.
  const m = p.material
  const imbalance: string[] = []
  if (m.whiteHasBishopPair && !m.blackHasBishopPair) imbalance.push('white has the bishop pair')
  if (m.blackHasBishopPair && !m.whiteHasBishopPair) imbalance.push('black has the bishop pair')
  if (m.whiteBishops !== m.blackBishops || m.whiteKnights !== m.blackKnights) {
    imbalance.push(`minors — white ${m.whiteBishops}B/${m.whiteKnights}N vs black ${m.blackBishops}B/${m.blackKnights}N`)
  }
  if (m.whiteRooks !== m.blackRooks) imbalance.push(`rooks — white ${m.whiteRooks} vs black ${m.blackRooks}`)
  if (m.whiteQueens !== m.blackQueens) imbalance.push(`queens — white ${m.whiteQueens} vs black ${m.blackQueens}`)
  lines.push(`  Material imbalance: ${imbalance.length ? imbalance.join('; ') : 'symmetric'}`)

  // Files.
  lines.push(`  Open files: ${p.openFiles.length ? p.openFiles.join(',') : 'none'}`)
  lines.push(`  Half-open for white: ${p.halfOpenFilesFor.white.length ? p.halfOpenFilesFor.white.join(',') : 'none'}; for black: ${p.halfOpenFilesFor.black.length ? p.halfOpenFilesFor.black.join(',') : 'none'}`)

  // Tactics already on the board.
  lines.push(`  Detected forks: ${forksLine(p.forks)}`)
  lines.push(`  Detected pins: ${pinsLine(p.pins)}`)

  return lines.join('\n')
}

function materialLine(c: MoveClassification): string {
  const b = c.materialBalance
  if (Math.abs(b) < 1) return 'material is balanced'
  // User is white in this app; positive balance = user ahead.
  const userAhead = b > 0
  const mag = Math.abs(b)
  const who = userAhead ? 'you are' : 'the opponent is'
  return `${who} up roughly ${mag} point${mag === 1 ? '' : 's'} of material`
}

function lengthInstruction(mode: 'short' | 'detailed'): string {
  return mode === 'short'
    ? 'Respond in ONE sentence (max 22 words). Be specific about THIS move; reference the alternative if it matters.'
    : 'Respond in 3-4 sentences with concrete chess reasoning about THIS move. Briefly justify why the top alternatives are stronger if applicable, and mention what the engine expects to happen next.'
}

function qualityFraming(quality: MoveQuality, san: string): string {
  switch (quality) {
    case 'best':
      return `Explain why ${san} is strong — what does it accomplish strategically (development, central control, king safety, tempo, a tactic)? Do not name any other moves.`
    case 'good':
      return `Explain why ${san} is solid, and what THEME would have made it slightly stronger (e.g., "more active development", "fight harder for the center"). Do not name a specific alternative move.`
    case 'inaccuracy':
      return `Explain what ${san} concedes — name the square, the tempo, the piece activity, or the structural goal that was missed. Do not name a specific alternative move; talk about ideas.`
    case 'mistake':
      return `Explain the concrete problem with ${san} — what does it weaken, expose, or allow? Talk about what THEME the position needed instead (e.g., "develop quickly", "keep the king safe"). Do not name a specific alternative move.`
    case 'blunder':
      return `Be direct: what does ${san} hang or allow? Walk through what the opponent can now win. Then say what theme should have been prioritized (king safety, defense, simplifying). Do not name a specific alternative move.`
  }
}

// ── Cache: keyed by FEN+UCI+mover+mode. Survives bubble toggles within a session. ──
const explanationCache = new Map<string, string>()

function cacheKey(fen: string, uci: string, mover: 'user' | 'ai', mode: 'short' | 'detailed'): string {
  return `${fen}|${uci}|${mover}|${mode}`
}

export async function explainMoveStream(
  moveSan: string,
  classification: MoveClassification,
  fen: string,
  moveHistory: string[],
  onToken: (token: string) => void,
  mover: 'user' | 'ai' = 'user',
  mode: 'short' | 'detailed' = 'short',
): Promise<string> {
  const key = cacheKey(fen, classification.flags.from + classification.flags.to + (classification.flags.isPromotion || ''), mover, mode)
  const cached = explanationCache.get(key)
  if (cached) {
    onToken(cached)
    return cached
  }

  const c = classification
  const evalAfterWords = evalToWords(c.evalAfter, null)
  const dropWords = dropToWords(c.evalDrop)

  const baseLines: string[] = []
  baseLines.push(mover === 'ai' ? `Your opponent just played ${moveSan}.` : `You just played ${moveSan}.`)
  baseLines.push(`Engine data:`)
  baseLines.push(`- Quality: ${c.quality}`)
  baseLines.push(`- Resulting evaluation: ${evalAfterWords} (${dropWords} versus the best line).`)
  baseLines.push(`- Tactical features: ${flagsLine(c)}.`)
  baseLines.push(`- Threat map (computed from the board, trust these facts over the FEN):\n${threatsBlock(c)}`)
  baseLines.push(`- Position snapshot (computed; trust this over your own FEN reading):\n${positionBlock(c.position)}`)
  baseLines.push(`- Top engine candidates at this turn:\n  ${candidatesLine(c.candidates)}`)
  baseLines.push(`- Engine expects next: ${continuationLine(c)}`)
  baseLines.push(`- Position: ${materialLine(c)}; phase: ${c.gamePhase}${c.openingName ? `; opening: ${c.openingName}` : ''}.`)
  baseLines.push(`- FEN: ${fen}`)
  if (moveHistory.length) {
    baseLines.push(`- Full move sequence so far (the ONLY moves that have been played — do not refer to anything outside this list): ${moveHistory.join(' ')}`)
  }

  const voiceRule = mover === 'ai'
    ? `Address the user with "you". Call the mover "the opponent". Never use "White"/"Black"/"the player".`
    : `Address the user with "you". Refer to the other side as "the opponent". Never use "White"/"Black"/"the player".`
  const antiRecap = `Do NOT restate prior moves or the overall position. Comment only on ${moveSan} and what flows directly from it.`

  let task: string
  if (mover === 'ai') {
    task = `Tell the user what the opponent's ${moveSan} does — what square or piece it targets, what it threatens, what plan it supports. Then point at the THEME the user should focus on now (e.g., "challenge that bishop", "develop your kingside before castling", "watch out for the back-rank weakness"). Do NOT name a specific reply move.`
  } else {
    task = qualityFraming(c.quality, moveSan)
  }

  const prompt = [
    baseLines.join('\n'),
    '',
    `Task: ${task}`,
    voiceRule,
    antiRecap,
    lengthInstruction(mode),
  ].join('\n')

  const numPredict = mode === 'short' ? 100 : 260
  let collected = ''
  const wrappedToken = (t: string) => {
    collected += t
    onToken(t)
  }

  const result = await oneshotGemini(SYSTEM_PROMPT, prompt, wrappedToken, numPredict)
  const text = result || collected
  if (text) explanationCache.set(key, text)
  return text
}

export async function explainRoundStream(
  userMoveSan: string,
  userClassification: MoveClassification,
  aiMoveSan: string | null,
  aiClassification: MoveClassification | null,
  fen: string,
  moveHistory: string[],
  onToken: (token: string) => void,
  mode: 'short' | 'detailed' = 'short',
): Promise<string> {
  const uciU = userClassification.flags.from + userClassification.flags.to + (userClassification.flags.isPromotion || '')
  const uciA = aiClassification ? (aiClassification.flags.from + aiClassification.flags.to + (aiClassification.flags.isPromotion || '')) : ''
  const key = `round|${fen}|${uciU}|${uciA}|${mode}`
  const cached = explanationCache.get(key)
  if (cached) {
    onToken(cached)
    return cached
  }

  const uc = userClassification
  const lines: string[] = []
  lines.push(`You just played ${userMoveSan}. Quality: ${uc.quality}. Evaluation after your move: ${evalToWords(uc.evalAfter, null)} (${dropToWords(uc.evalDrop)} vs the best line).`)
  lines.push(`- Tactical features of your move: ${flagsLine(uc)}.`)
  lines.push(`- Threat map right after your move (trust this over FEN):\n${threatsBlock(uc)}`)

  if (aiMoveSan && aiClassification) {
    const ac = aiClassification
    lines.push('')
    lines.push(`The opponent replied ${aiMoveSan}. Quality (from opponent's side): ${ac.quality}. Evaluation after reply: ${evalToWords(-ac.evalAfter, null)} from YOUR perspective.`)
    lines.push(`- Tactical features of opponent's move: ${flagsLine(ac)}.`)
    lines.push(`- Threat map right after opponent's reply (trust this over FEN):\n${threatsBlock(ac)}`)
  }

  const latest = aiClassification || userClassification
  lines.push('')
  lines.push(`Position snapshot at the current board (trust this over FEN):\n${positionBlock(latest.position)}`)
  lines.push(`- Top candidates at the current turn:\n  ${candidatesLine(latest.candidates)}`)
  lines.push(`- Position: ${materialLine(latest)}; phase: ${latest.gamePhase}${latest.openingName ? `; opening: ${latest.openingName}` : ''}.`)
  lines.push(`- FEN: ${fen}`)
  if (moveHistory.length) {
    lines.push(`- Full move sequence so far (the ONLY moves played — do not invent or rename moves): ${moveHistory.join(' ')}`)
  }

  const task = aiMoveSan
    ? `Give ONE combined comment that covers the whole round. First, briefly address what YOUR ${userMoveSan} accomplishes or concedes. Then describe how the opponent's ${aiMoveSan} changes the picture — what it threatens or what plan it supports. Finish with the THEME you need to focus on now. Do NOT name a specific reply move.`
    : `Comment on your move ${userMoveSan} — what it accomplishes and the theme to focus on next. Do not name a specific alternative move.`

  const voiceRule = `Address the user with "you". Refer to the other side as "the opponent". Never use "White", "Black", or "the player".`
  const antiRecap = `Do NOT restate earlier moves or recap the position. Comment only on this round and what flows from it.`
  const lengthRule = mode === 'short'
    ? 'Respond in 2-3 sentences covering both moves — tight and specific.'
    : 'Respond in 4-6 sentences with concrete chess reasoning about both moves, the resulting themes, and what to focus on next.'

  const prompt = [lines.join('\n'), '', `Task: ${task}`, voiceRule, antiRecap, lengthRule].join('\n')
  const numPredict = mode === 'short' ? 180 : 340
  let collected = ''
  const wrappedToken = (t: string) => { collected += t; onToken(t) }
  const result = await oneshotGemini(SYSTEM_PROMPT, prompt, wrappedToken, numPredict)
  const text = result || collected
  if (text) explanationCache.set(key, text)
  return text
}

export async function askCoachStream(
  question: string,
  fen: string | null,
  moveHistory: string[],
  onToken: (token: string) => void,
): Promise<string> {
  let prompt = question
  if (fen) {
    prompt += `\n\n[Current position FEN: ${fen}]`
    try {
      // Whoever just moved is NOT the side-to-move in the current FEN.
      const chess = new Chess(fen)
      const toMove = chess.turn()
      const justMoved: 'w' | 'b' = toMove === 'w' ? 'b' : 'w'
      // "Your" side in this app = white. Report threats from both perspectives so
      // the coach can answer "is my piece under attack" honestly.
      const threatsUser = computeThreats(fen, 'w')
      const hangingYours = threatsUser.moverPiecesAttacked.filter(p => p.isHanging)
      const yoursAttacked = threatsUser.moverPiecesAttacked
      const oppAttacked = threatsUser.opponentPiecesAttacked
      prompt += `\n[Pre-computed threat map — trust these over your own FEN reading]`
      prompt += `\n  Side to move now: ${toMove === 'w' ? 'you (white)' : 'the opponent (black)'}; last mover: ${justMoved === 'w' ? 'you' : 'opponent'}.`
      prompt += `\n  Your pieces under attack: ${squaresLineRaw(yoursAttacked, 'your')}`
      prompt += `\n  Your hanging pieces (undefended or outgunned): ${squaresLineRaw(hangingYours, 'your')}`
      prompt += `\n  Opponent pieces you attack: ${squaresLineRaw(oppAttacked, "opponent's")}`
      const pos = analyzePosition(fen)
      prompt += `\n[Position snapshot — trust this over your own FEN reading]\n${positionBlock(pos)}`
    } catch { /* skip threat map if fen invalid */ }
  }
  if (moveHistory.length > 0) {
    prompt += `\n[Full move sequence so far (the ONLY moves that have been played — do not invent or rename moves): ${moveHistory.join(' ')}]`
  }
  prompt += `\n\nReminder: only suggest specific moves if I am asking what to play. Otherwise, talk about ideas and themes. If I am asking whether a piece is under attack, answer ONLY from the threat map above — do not invent pins or attackers.`
  return streamGemini(prompt, onToken)
}

function squaresLineRaw(pieces: AttackedPiece[], owner: string): string {
  if (!pieces.length) return 'none'
  return pieces
    .map(p => {
      const pieceName = PIECE_NAME[p.piece] || p.piece
      const atk = p.attackers.map(a => `${PIECE_NAME[a.piece] || a.piece} on ${a.square}`).join(', ')
      const defCount = p.defenders.length
      const hangMark = p.isHanging ? ' — HANGING' : ''
      return `${owner} ${pieceName} on ${p.square} attacked by ${atk}; ${defCount} defender(s)${hangMark}`
    })
    .join('; ')
}

export function isApiKeyConfigured(): boolean {
  return !!GEMINI_API_KEY
}
