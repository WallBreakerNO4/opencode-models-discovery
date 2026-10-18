import { describe, expect, it } from 'vitest'
import { createInlineEnricher } from '../src/utils/model-info/inline'

describe('inline gateway metadata enricher', () => {
  it('maps multi-tier reasoning efforts from the gateway model list', () => {
    const result = createInlineEnricher(null).enrich({
      id: 'deepseek-v4.1-flash',
      context_length: 1000000,
      max_input_tokens: 1000000,
      max_output_tokens: 128000,
      max_completion_tokens: 128000,
      input_modalities: ['text', 'image'],
      output_modalities: ['text'],
      capabilities: { vision: true, tool_calls: true, reasoning: true },
      supports_tool_calls: true,
      supports_reasoning: true,
      reasoning_efforts: ['low', 'high', 'max'],
      reasoning_default_effort: 'high',
      always_reasoning: true,
    }, { filterNonChat: true })

    expect(result).toEqual({
      limit: { context: 1000000, input: 1000000, output: 128000 },
      modalities: { input: ['text', 'image'], output: ['text'] },
      toolCall: true,
      reasoning: true,
      variants: {
        low: { reasoningEffort: 'low' },
        high: { reasoningEffort: 'high' },
        max: { reasoningEffort: 'max' },
      },
    })
  })

  it('maps a single fixed reasoning effort to one variant', () => {
    const result = createInlineEnricher(null).enrich({
      id: 'kimi-k3',
      context_length: 1000000,
      max_output_tokens: 32000,
      input_modalities: ['text', 'image'],
      output_modalities: ['text'],
      capabilities: { reasoning: true, tool_calls: true },
      reasoning_fixed_effort: 'medium',
      always_reasoning: true,
    }, { filterNonChat: true })

    expect(result.variants).toEqual({
      medium: { reasoningEffort: 'medium' },
    })
    expect(result.reasoning).toBe(true)
  })

  it('normalizes effort casing and passes through custom tiers', () => {
    const result = createInlineEnricher(null).enrich({
      id: 'hy4-preview',
      context_length: 1000000,
      max_output_tokens: 64000,
      capabilities: { reasoning: true },
      reasoning_efforts: [' HIGH ', 'custom-tier'],
    }, { filterNonChat: true })

    expect(result.variants).toEqual({
      high: { reasoningEffort: 'high' },
      'custom-tier': { reasoningEffort: 'custom-tier' },
    })
  })

  it('keeps declared input modalities without the vision fallback', () => {
    const result = createInlineEnricher(null).enrich({
      id: 'glm-5.3',
      context_length: 1000000,
      max_output_tokens: 48000,
      input_modalities: ['text'],
      output_modalities: ['text'],
      capabilities: { vision: false, tool_calls: true, reasoning: true },
      supports_reasoning: true,
      reasoning_efforts: ['low', 'high', 'max'],
    }, { filterNonChat: true })

    expect(result.modalities).toEqual({ input: ['text'], output: ['text'] })
    expect(result.variants).toEqual({
      low: { reasoningEffort: 'low' },
      high: { reasoningEffort: 'high' },
      max: { reasoningEffort: 'max' },
    })
  })

  it('maps SPEECH input to audio and falls back to vision for image input', () => {
    const spoken = createInlineEnricher(null).enrich({
      id: 'oc/voice',
      input_modalities: ['TEXT', 'SPEECH', 'unsupported'],
    }, { filterNonChat: true })
    expect(spoken.modalities).toEqual({ input: ['text', 'audio'] })

    const visionOnly = createInlineEnricher(null).enrich({
      id: 'oc/vision-only',
      capabilities: { vision: true },
    }, { filterNonChat: true })
    expect(visionOnly.modalities).toEqual({ input: ['text', 'image'] })
  })

  it('ignores malformed metadata while retaining valid limits', () => {
    const result = createInlineEnricher(null).enrich({
      id: 'oc/partial',
      context_length: 192000,
      max_input_tokens: '192000',
      max_output_tokens: null,
      input_modalities: ['unsupported', 1],
      output_modalities: [],
      capabilities: 'invalid',
      reasoning_efforts: 'invalid',
    }, { filterNonChat: true })

    expect(result).toEqual({
      limit: { context: 192000 },
    })
  })

  it('reports reasoning without variants when only the reasoning flag is present', () => {
    const result = createInlineEnricher(null).enrich({
      id: 'plain-reasoning',
      context_length: 256000,
      max_output_tokens: 32000,
      supports_reasoning: true,
    }, { filterNonChat: true })

    expect(result.reasoning).toBe(true)
    expect(result.variants).toBeUndefined()
  })
})

describe('inline enricher empty-efforts authority', () => {
  it('treats a present but empty reasoning_efforts list as authoritative', () => {
    const result = createInlineEnricher(null).enrich({
      id: 'fixed-high-model',
      capabilities: { reasoning: true },
      reasoning_efforts: [],
    }, { filterNonChat: true })

    expect(result.variants).toEqual({})
    expect(result.reasoning).toBe(true)
  })
})
