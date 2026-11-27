import { describe, expect, it } from 'vitest'
import { VIDEO, classifyDuration, pickRecorderMime, validateAttachment, validateVideoFile, SAMPLE_VIDEOS } from './video'

describe('video rules', () => {
  it('picks the first supported recorder format and returns undefined when none work', () => {
    expect(pickRecorderMime((t) => t === 'video/mp4')).toBe('video/mp4')
    expect(pickRecorderMime((t) => t.startsWith('video/webm'))).toBe('video/webm;codecs=vp9')
    expect(pickRecorderMime(() => false)).toBeUndefined()
  })
  it('validates file type and size', () => {
    expect(validateVideoFile({ type: 'image/png', size: 10 })).toMatchObject({ ok: false, code: 'type' })
    expect(validateVideoFile({ type: 'video/mp4', size: 999 * 1048576 })).toMatchObject({ ok: false, code: 'size' })
    expect(validateVideoFile({ type: 'video/quicktime', size: 5_000_000 })).toEqual({ ok: true })
  })
  it('classifies duration with a small timing tolerance', () => {
    expect(classifyDuration(5.0)).toBe('ok')
    expect(classifyDuration(4.6)).toBe('ok')
    expect(classifyDuration(5.4)).toBe('ok')
    expect(classifyDuration(3)).toBe('too-short')
    expect(classifyDuration(12)).toBe('needs-trim')
    expect(classifyDuration(NaN)).toBe('too-short')
  })
  it('enforces the attachment size limit and duration', () => {
    expect(validateAttachment({ sizeBytes: 600_000, durationS: 5.02 })).toEqual({ ok: true })
    expect(validateAttachment({ sizeBytes: VIDEO.maxBytes + 1, durationS: 5 })).toMatchObject({ ok: false, code: 'size' })
    expect(validateAttachment({ sizeBytes: 1000, durationS: 8 })).toMatchObject({ ok: false, code: 'duration' })
  })
  it('ships three sample clips with webm and mp4 sources and posters', () => {
    expect(SAMPLE_VIDEOS.map((s) => s.key)).toEqual(['no-water', 'low-pressure', 'leak'])
    for (const s of SAMPLE_VIDEOS) { expect(s.sources).toHaveLength(2); expect(s.poster).toMatch(/\.jpg$/) }
  })
})
