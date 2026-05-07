import { Chess } from 'chess.js'
import { analyzePosition, type PositionAnalysis } from './analysis'

export type MoveQuality = 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder'
export type GamePhase = 'opening' | 'middlegame' | 'endgame'

export interface Candidate {
  uci: string
  san: string
  score: number        // centipawns from side-to-move's perspective
  mate: number | null
  pvSan: string[]      // first ~6 plies of PV in SAN
}

export interface EvalResult {
  score: number
  bestMove: string
  mate: number | null
  candidates: Candidate[]
}

export interface Continuation {
  pvSan: string[]      // what the engine expects to happen after the played move
  score: number        // from the side-to-move's perspective after the played move (i.e. the other side)
  mate: number | null
}

export interface MoveFlags {
  isCapture: boolean
  capturedPiece: string | null         // piece letter: p/n/b/r/q
  isCheck: boolean
  isCheckmate: boolean
  isCastle: 'kingside' | 'queenside' | null
  isPromotion: string | null           // promoted-to piece letter
  isEnPassant: boolean
  piece: string | null                 // moving piece letter
  from: string
  to: string
}

export interface AttackedPiece {
  square: string
  piece: string                        // p/n/b/r/q/k
  attackers: { square: string; piece: string }[]
  defenders: { square: string; piece: string }[]
  isHanging: boolean                   // undefended OR cheapest attacker worth less than piece
}

export interface ThreatInfo {
  moverPiecesAttacked: AttackedPiece[]   // mover just moved and left these under attack
  opponentPiecesAttacked: AttackedPiece[] // opponent pieces the mover has eyes on
}

export interface MoveClassification {
  quality: MoveQuality
  evalBefore: number
  evalAfter: number
  evalDrop: number
  bestMove: string                     // SAN of top candidate at fenBefore
  candidates: Candidate[]              // top 3 at fenBefore (mover's perspective)
  continuation: Continuation           // engine expects this sequence after the played move
  flags: MoveFlags
  materialBalance: number              // + means white ahead
  materialTotal: number                // non-king material on board
  gamePhase: GamePhase
  openingName: string | null
  threats: ThreatInfo
  position: PositionAnalysis
}

const DEPTH = 14

const THRESHOLDS = {
  good: 30,
  inaccuracy: 80,
  mistake: 200,
  // > 200 = blunder
}

let worker: Worker | null = null
let messageQueue: Array<(line: string) => void> = []

function ensureWorker(): Worker {
  if (!worker) {
    worker = new Worker('/stockfish/stockfish-18-single.js')
    worker.onmessage = (e: MessageEvent) => {
      const line = typeof e.data === 'string' ? e.data : String(e.data)
      for (const handler of messageQueue) handler(line)
    }
    sendCommand('uci')
    sendCommand('isready')
  }
  return worker
}

function sendCommand(cmd: string) {
  ensureWorker().postMessage(cmd)
}

function waitFor(predicate: (line: string) => boolean): Promise<string> {
  return new Promise((resolve) => {
    const handler = (line: string) => {
      if (predicate(line)) {
        const idx = messageQueue.indexOf(handler)
        if (idx >= 0) messageQueue.splice(idx, 1)
        resolve(line)
      }
    }
    messageQueue.push(handler)
  })
}

function collectLines(until: (line: string) => boolean): Promise<string[]> {
  return new Promise((resolve) => {
    const lines: string[] = []
    const handler = (line: string) => {
      lines.push(line)
      if (until(line)) {
        const idx = messageQueue.indexOf(handler)
        if (idx >= 0) messageQueue.splice(idx, 1)
        resolve(lines)
      }
    }
    messageQueue.push(handler)
  })
}

function parseEval(lines: string[], fen: string, numPv: number): EvalResult {
  let bestMove = ''
  // Keep only the deepest info line per multipv rank
  const byRank = new Map<number, { score: number; mate: number | null; pvUci: string[]; depth: number }>()

  for (const line of lines) {
    if (line.startsWith('bestmove')) {
      bestMove = line.split(' ')[1] || ''
      continue
    }
    if (!line.startsWith('info')) continue
    if (!line.includes(' pv ')) continue

    const rankMatch = line.match(/multipv (\d+)/)
    const rank = rankMatch ? parseInt(rankMatch[1]) : 1
    const depthMatch = line.match(/depth (\d+)/)
    const depth = depthMatch ? parseInt(depthMatch[1]) : 0

    const cpMatch = line.match(/score cp (-?\d+)/)
    const mateMatch = line.match(/score mate (-?\d+)/)
    let score = 0
    let mate: number | null = null
    if (cpMatch) score = parseInt(cpMatch[1])
    if (mateMatch) {
      mate = parseInt(mateMatch[1])
      score = mate > 0 ? 10000 - mate * 10 : -10000 - mate * 10
    }

    const pvIdx = line.indexOf(' pv ')
    const pvUci = pvIdx >= 0 ? line.slice(pvIdx + 4).trim().split(' ') : []

    const prev = byRank.get(rank)
    if (!prev || depth >= prev.depth) {
      byRank.set(rank, { score, mate, pvUci, depth })
    }
  }

  const candidates: Candidate[] = []
  const ranks = [...byRank.keys()].sort((a, b) => a - b)
  for (const rank of ranks) {
    if (rank > numPv) break
    const { score, mate, pvUci } = byRank.get(rank)!
    if (!pvUci.length) continue

    const chess = new Chess(fen)
    const pvSan: string[] = []
    for (let i = 0; i < Math.min(pvUci.length, 6); i++) {
      const uci = pvUci[i]
      try {
        const mv = chess.move({
          from: uci.substring(0, 2),
          to: uci.substring(2, 4),
          promotion: uci.length > 4 ? uci[4] : undefined,
        })
        if (!mv) break
        pvSan.push(mv.san)
      } catch {
        break
      }
    }
    if (!pvSan.length) continue

    candidates.push({
      uci: pvUci[0],
      san: pvSan[0],
      score,
      mate,
      pvSan,
    })
  }

  const top = candidates[0]
  return {
    score: top?.score ?? 0,
    bestMove: top?.uci || bestMove,
    mate: top?.mate ?? null,
    candidates,
  }
}

export async function evaluate(fen: string, numPv = 1): Promise<EvalResult> {
  ensureWorker()
  sendCommand(`setoption name MultiPV value ${numPv}`)
  sendCommand('ucinewgame')
  sendCommand('isready')
  await waitFor(l => l === 'readyok')
  sendCommand(`position fen ${fen}`)
  sendCommand(`go depth ${DEPTH}`)
  const lines = await collectLines(l => l.startsWith('bestmove'))
  return parseEval(lines, fen, numPv)
}

function computeFlags(fenBefore: string, uci: string, fenAfter: string): MoveFlags {
  const chess = new Chess(fenBefore)
  const from = uci.substring(0, 2)
  const to = uci.substring(2, 4)
  const promotion = uci.length > 4 ? uci[4] : undefined

  let mv
  try {
    mv = chess.move({ from, to, promotion })
  } catch {
    mv = null
  }

  if (!mv) {
    return {
      isCapture: false, capturedPiece: null,
      isCheck: false, isCheckmate: false,
      isCastle: null, isPromotion: null, isEnPassant: false,
      piece: null, from, to,
    }
  }

  const postChess = new Chess(fenAfter)
  const f = mv.flags

  return {
    isCapture: f.includes('c') || f.includes('e'),
    capturedPiece: mv.captured || null,
    isCheck: postChess.isCheck(),
    isCheckmate: postChess.isCheckmate(),
    isCastle: f.includes('k') ? 'kingside' : f.includes('q') ? 'queenside' : null,
    isPromotion: mv.promotion || null,
    isEnPassant: f.includes('e'),
    piece: mv.piece || null,
    from, to,
  }
}

const PIECE_VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 99 }

export function computeThreats(fenAfter: string, moverSide: 'w' | 'b'): ThreatInfo {
  const chess = new Chess(fenAfter)
  const opp: 'w' | 'b' = moverSide === 'w' ? 'b' : 'w'
  const board = chess.board()

  const scan = (
    ownerSide: 'w' | 'b',
    attackerSide: 'w' | 'b',
  ): AttackedPiece[] => {
    const out: AttackedPiece[] = []
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const cell = board[r][f]
        if (!cell || cell.color !== ownerSide) continue
        const sq = ('abcdefgh'[f] + (8 - r)) as any
        const atkSquares = chess.attackers(sq, attackerSide)
        if (!atkSquares.length) continue
        const defSquares = chess.attackers(sq, ownerSide)

        const attackers = atkSquares.map(s => {
          const p = chess.get(s as any)
          return { square: s, piece: p ? p.type : '?' }
        })
        const defenders = defSquares.map(s => {
          const p = chess.get(s as any)
          return { square: s, piece: p ? p.type : '?' }
        })

        const pieceVal = PIECE_VALUE[cell.type] ?? 0
        const cheapestAttacker = Math.min(...attackers.map(a => PIECE_VALUE[a.piece] ?? 99))
        const isHanging = defenders.length === 0 || cheapestAttacker < pieceVal

        out.push({
          square: sq,
          piece: cell.type,
          attackers,
          defenders,
          isHanging,
        })
      }
    }
    return out
  }

  return {
    moverPiecesAttacked: scan(moverSide, opp),
    opponentPiecesAttacked: scan(opp, moverSide),
  }
}

function materialFromFen(fen: string): { balance: number; total: number } {
  const board = fen.split(' ')[0]
  const values: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 }
  let white = 0, black = 0
  for (const c of board) {
    const v = values[c.toLowerCase()]
    if (v === undefined) continue
    if (c === c.toUpperCase()) white += v
    else black += v
  }
  return { balance: white - black, total: white + black }
}

function computeGamePhase(fen: string, materialTotal: number): GamePhase {
  const parts = fen.split(' ')
  const fullMove = parseInt(parts[5] || '1')
  if (fullMove <= 8 && materialTotal > 58) return 'opening'
  if (materialTotal <= 20) return 'endgame'
  return 'middlegame'
}

// Minimal opening book — matches longest prefix of SAN history.
const OPENING_TABLE: ReadonlyArray<readonly [readonly string[], string]> = [
  [['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'], 'Ruy Lopez'],
  [['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6'], 'Italian Game: Two Knights'],
  [['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'], 'Italian Game'],
  [['e4', 'e5', 'Nf3', 'Nc6', 'Nc3'], 'Four Knights Game'],
  [['e4', 'e5', 'Nf3', 'Nf6'], "Petrov's Defense"],
  [['e4', 'e5', 'Nf3', 'd6'], 'Philidor Defense'],
  [['e4', 'e5', 'Nf3'], "King's Knight Opening"],
  [['e4', 'e5', 'f4'], "King's Gambit"],
  [['e4', 'e5', 'Nc3'], 'Vienna Game'],
  [['e4', 'e5', 'Bc4'], "Bishop's Opening"],
  [['e4', 'e5'], 'Open Game'],
  [['e4', 'c5', 'Nf3', 'd6'], 'Sicilian Defense: Open'],
  [['e4', 'c5', 'Nf3', 'Nc6'], 'Sicilian Defense: Open'],
  [['e4', 'c5', 'Nf3', 'e6'], 'Sicilian Defense: Taimanov/Kan'],
  [['e4', 'c5', 'Nc3'], 'Sicilian Defense: Closed'],
  [['e4', 'c5'], 'Sicilian Defense'],
  [['e4', 'e6', 'd4', 'd5'], 'French Defense'],
  [['e4', 'e6'], 'French Defense'],
  [['e4', 'c6', 'd4', 'd5'], 'Caro-Kann Defense'],
  [['e4', 'c6'], 'Caro-Kann Defense'],
  [['e4', 'd5'], 'Scandinavian Defense'],
  [['e4', 'Nf6'], "Alekhine's Defense"],
  [['e4', 'g6'], 'Modern Defense'],
  [['e4', 'd6'], 'Pirc Defense'],
  [['e4'], "King's Pawn Opening"],
  [['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6'], "Queen's Gambit Declined"],
  [['d4', 'd5', 'c4', 'dxc4'], "Queen's Gambit Accepted"],
  [['d4', 'd5', 'c4', 'c6'], 'Slav Defense'],
  [['d4', 'd5', 'c4'], "Queen's Gambit"],
  [['d4', 'd5', 'Nf3'], "Queen's Pawn Game"],
  [['d4', 'd5'], 'Closed Game'],
  [['d4', 'Nf6', 'c4', 'g6'], "King's Indian Defense"],
  [['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4'], 'Nimzo-Indian Defense'],
  [['d4', 'Nf6', 'c4', 'e6', 'g3'], 'Catalan Opening'],
  [['d4', 'Nf6', 'c4', 'e6'], "Queen's Indian / Nimzo-Indian setup"],
  [['d4', 'Nf6', 'c4', 'c5'], 'Benoni Defense'],
  [['d4', 'Nf6', 'c4'], 'Indian Defense'],
  [['d4', 'Nf6'], 'Indian Game'],
  [['d4', 'f5'], 'Dutch Defense'],
  [['d4', 'd6'], 'Modern/Pirc (delayed)'],
  [['d4'], "Queen's Pawn Opening"],
  [['c4'], 'English Opening'],
  [['Nf3', 'd5', 'g3'], 'Réti Opening: Kingside Fianchetto'],
  [['Nf3'], 'Réti Opening'],
  [['b3'], "Larsen's Opening"],
  [['f4'], "Bird's Opening"],
  [['g3'], 'Benko Opening'],
  [['b4'], 'Polish (Sokolsky) Opening'],
]

function openingName(history: string[]): string | null {
  for (const [prefix, name] of OPENING_TABLE) {
    if (history.length < prefix.length) continue
    let ok = true
    for (let i = 0; i < prefix.length; i++) {
      if (history[i] !== prefix[i]) { ok = false; break }
    }
    if (ok) return name
  }
  return null
}

export async function classifyMove(
  fenBefore: string,
  fenAfter: string,
  userMoveUci: string,
  moveHistory: string[] = [],
): Promise<MoveClassification> {
  // Top-3 candidates at the position BEFORE the move (mover's perspective)
  const evalBefore = await evaluate(fenBefore, 3)
  // What engine expects AFTER the move — best reply and continuation (other side's perspective)
  const evalAfterRaw = await evaluate(fenAfter, 1)

  const evalForMoverAfter = -evalAfterRaw.score
  const evalDrop = evalBefore.score - evalForMoverAfter

  const topCandidate = evalBefore.candidates[0]
  const bestMoveSan = topCandidate?.san || evalBefore.bestMove
  const bestMoveUci = topCandidate?.uci || evalBefore.bestMove
  const isBestMove = userMoveUci === bestMoveUci

  let quality: MoveQuality
  if (isBestMove || evalDrop <= 10) quality = 'best'
  else if (evalDrop <= THRESHOLDS.good) quality = 'good'
  else if (evalDrop <= THRESHOLDS.inaccuracy) quality = 'inaccuracy'
  else if (evalDrop <= THRESHOLDS.mistake) quality = 'mistake'
  else quality = 'blunder'

  const cont = evalAfterRaw.candidates[0]
  const continuation: Continuation = {
    pvSan: cont?.pvSan || [],
    score: cont?.score ?? evalAfterRaw.score,
    mate: cont?.mate ?? evalAfterRaw.mate,
  }

  const flags = computeFlags(fenBefore, userMoveUci, fenAfter)
  const mat = materialFromFen(fenAfter)
  const phase = computeGamePhase(fenAfter, mat.total)
  const opening = openingName(moveHistory)
  const moverSide = (fenBefore.split(' ')[1] === 'w' ? 'w' : 'b') as 'w' | 'b'
  const threats = computeThreats(fenAfter, moverSide)
  const position = analyzePosition(fenAfter)

  return {
    quality,
    evalBefore: evalBefore.score,
    evalAfter: evalForMoverAfter,
    evalDrop,
    bestMove: bestMoveSan,
    candidates: evalBefore.candidates,
    continuation,
    flags,
    materialBalance: mat.balance,
    materialTotal: mat.total,
    gamePhase: phase,
    openingName: opening,
    threats,
    position,
  }
}

export function destroyEngine() {
  if (worker) {
    worker.terminate()
    worker = null
    messageQueue = []
  }
}
