import { reactive, computed } from 'vue'

// Pricing for Gemini 2.5 Flash Lite (the model this app uses).
const COST_PER_1K_INPUT = 0.0001    // $0.10 per 1M tokens
const COST_PER_1K_OUTPUT = 0.0004   // $0.40 per 1M tokens

export const tokenStats = reactive({
  totalIn: 0,
  totalOut: 0,
  callCount: 0,
})

export const totalTokens = computed(() => tokenStats.totalIn + tokenStats.totalOut)

export const estimatedCost = computed(() => {
  return (tokenStats.totalIn / 1000) * COST_PER_1K_INPUT
       + (tokenStats.totalOut / 1000) * COST_PER_1K_OUTPUT
})

export function addTokens(promptCount: number, completionCount: number) {
  tokenStats.totalIn += promptCount
  tokenStats.totalOut += completionCount
  tokenStats.callCount += 1
}

export function resetTokenStats() {
  tokenStats.totalIn = 0
  tokenStats.totalOut = 0
  tokenStats.callCount = 0
}
