let ctx: AudioContext | null = null

function getCtx(): AudioContext {
  if (!ctx) {
    const AC = (window.AudioContext || (window as any).webkitAudioContext) as typeof AudioContext
    ctx = new AC()
  }
  return ctx
}

if (typeof window !== 'undefined') {
  const unlock = () => {
    const c = getCtx()
    if (c.state === 'suspended') c.resume().catch((e) => console.warn('[sound] resume failed:', e))
  }
  window.addEventListener('pointerdown', unlock)
  window.addEventListener('keydown', unlock)
  window.addEventListener('touchstart', unlock, { passive: true })
}

function beep(freq: number, duration: number, type: OscillatorType = 'triangle', gain = 0.25, delay = 0) {
  const c = getCtx()
  const play = () => {
    try {
      const start = c.currentTime + delay
      const osc = c.createOscillator()
      const g = c.createGain()
      osc.type = type
      osc.frequency.value = freq
      g.gain.value = gain
      osc.connect(g)
      g.connect(c.destination)
      osc.start(start)
      osc.stop(start + duration)
      osc.onended = () => {
        try { osc.disconnect(); g.disconnect() } catch {}
      }
    } catch (err) {
      console.error('[sound] beep failed:', err)
    }
  }

  if (c.state === 'suspended') {
    c.resume().then(play).catch((e) => console.warn('[sound] resume-then-play failed:', e))
  } else {
    play()
  }
}

let loggedOnce = false
export function playMove() {
  if (!loggedOnce) {
    loggedOnce = true
    const c = getCtx()
    console.log('[sound] playMove — ctx state:', c.state, 'sampleRate:', c.sampleRate)
  }
  beep(520, 0.08, 'triangle', 0.25)
}

export function playCapture()   { beep(260, 0.10, 'sawtooth', 0.22); beep(160, 0.08, 'sawtooth', 0.18, 0.04) }
export function playCheck()     { beep(740, 0.12, 'square', 0.22); beep(980, 0.10, 'square', 0.20, 0.10) }
export function playCheckmate() {
  beep(523, 0.20, 'triangle', 0.24, 0.00)
  beep(392, 0.22, 'triangle', 0.24, 0.18)
  beep(261, 0.55, 'triangle', 0.26, 0.40)
}
export function playWin() {
  beep(523, 0.14, 'triangle', 0.24, 0.00)
  beep(659, 0.14, 'triangle', 0.24, 0.12)
  beep(784, 0.40, 'triangle', 0.26, 0.24)
}
export function playLose() {
  beep(392, 0.22, 'triangle', 0.22, 0.00)
  beep(329, 0.22, 'triangle', 0.22, 0.18)
  beep(196, 0.55, 'triangle', 0.24, 0.36)
}
