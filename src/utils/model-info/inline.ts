import type { ModelEnricher } from '../../core/model-enrichment'

function hasUsableNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
}

function getModalities(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined

  const supportedModalities = new Set(['text', 'audio', 'image', 'video', 'pdf'])
  const modalities = [...new Set(value
    .filter((modality): modality is string => typeof modality === 'string')
    .map(modality => modality.trim().toLowerCase())
    .map(modality => modality === 'speech' ? 'audio' : modality)
    .filter(modality => supportedModalities.has(modality)))]
  return modalities.length > 0 ? modalities : undefined
}

function getCapabilities(rawModel: Record<string, unknown>): Record<string, unknown> | undefined {
  const capabilities = rawModel.capabilities
  return capabilities && typeof capabilities === 'object' && !Array.isArray(capabilities)
    ? capabilities as Record<string, unknown>
    : undefined
}

/**
 * Effort tiers are forwarded as-is (trimmed and lowercased) because the
 * gateway that declares them is also the one that receives them back.
 * A present reasoning_efforts array is authoritative even when empty or
 * fully unrecognized: an empty variants map is returned so the discovery
 * mapper does not invent fallback low/medium/high tiers.
 */
function getReasoningVariants(rawModel: Record<string, unknown>): Record<string, { reasoningEffort: string }> | undefined {
  let efforts: unknown
  let authoritative = false
  if (Array.isArray(rawModel.reasoning_efforts)) {
    efforts = rawModel.reasoning_efforts
    authoritative = true
  } else if (typeof rawModel.reasoning_fixed_effort === 'string') {
    efforts = [rawModel.reasoning_fixed_effort]
    authoritative = true
  }

  if (!authoritative) return undefined

  const variants = Object.fromEntries(
    (efforts as unknown[])
      .filter((effort): effort is string => typeof effort === 'string')
      .map(effort => effort.trim().toLowerCase())
      .filter(effort => effort.length > 0)
      .map(effort => [effort, { reasoningEffort: effort }]),
  )
  return variants
}

export function createInlineEnricher(_data: unknown): ModelEnricher {
  return {
    enrich(model) {
      const context = model.context_length
      const inputLimit = model.max_input_tokens
      const output = hasUsableNumber(model.max_output_tokens) ? model.max_output_tokens : model.max_completion_tokens
      const result: Record<string, unknown> = {}
      if (hasUsableNumber(context)) {
        result.limit = {
          context,
          ...(hasUsableNumber(inputLimit) ? { input: inputLimit } : {}),
          ...(hasUsableNumber(output) ? { output } : {}),
        }
      }

      const capabilities = getCapabilities(model)
      const inputModalities = getModalities(model.input_modalities)
      const outputModalities = getModalities(model.output_modalities)
      const input = inputModalities ?? (capabilities?.vision === true ? ['text', 'image'] : undefined)
      if (input || outputModalities) {
        result.modalities = {
          ...(input ? { input } : {}),
          ...(outputModalities ? { output: outputModalities } : {}),
        }
      }

      const toolCall = capabilities?.tool_calls
      if (typeof toolCall === 'boolean') {
        result.toolCall = toolCall
      } else if (typeof model.supports_tool_calls === 'boolean') {
        result.toolCall = model.supports_tool_calls
      }

      const reasoning = capabilities?.reasoning
      if (typeof reasoning === 'boolean') {
        result.reasoning = reasoning
      } else if (typeof model.supports_reasoning === 'boolean') {
        result.reasoning = model.supports_reasoning
      }

      const variants = getReasoningVariants(model)
      if (variants) {
        result.variants = variants
        result.reasoning = true
      }

      return result
    },
  }
}
