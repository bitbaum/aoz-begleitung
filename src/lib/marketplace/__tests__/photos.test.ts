/** Photos are judged by their bytes, never by what the browser claims. */
import { checkPhotoBatch, sniffImageType, MARKETPLACE_PHOTO_LIMITS } from '../photos'
import { placeholderPng } from '../../../../scripts/db/simulation/marketplace'

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10])
const PNG = new Uint8Array(placeholderPng(0))
const WEBP = new Uint8Array([...Buffer.from('RIFF'), 0, 0, 0, 0, ...Buffer.from('WEBPVP8 ')])
const HTML = new Uint8Array(Buffer.from('<html><script>alert(1)</script>'))
const GIF = new Uint8Array(Buffer.from('GIF89a......'))

describe('sniffing', () => {
  it('recognises jpeg, png and webp', () => {
    expect(sniffImageType(JPEG)).toBe('image/jpeg')
    expect(sniffImageType(PNG)).toBe('image/png')
    expect(sniffImageType(WEBP)).toBe('image/webp')
  })

  it('refuses anything else, however it was labelled', () => {
    expect(sniffImageType(HTML)).toBeNull()
    expect(sniffImageType(GIF)).toBeNull()
    expect(sniffImageType(new Uint8Array([0xff, 0xd8]))).toBeNull()
  })
})

describe('a batch', () => {
  it('stores the sniffed type and continues the gallery order', () => {
    const verdict = checkPhotoBatch([PNG, JPEG], [0])
    expect(verdict).toMatchObject({
      ok: true,
      photos: [
        { mimeType: 'image/png', position: 1 },
        { mimeType: 'image/jpeg', position: 2 },
      ],
    })
  })

  it('caps a post at three photos', () => {
    expect(checkPhotoBatch([JPEG, JPEG, JPEG, JPEG], [])).toEqual({ ok: false, reason: 'TOO_MANY' })
    expect(checkPhotoBatch([JPEG], [0, 1, 2])).toEqual({ ok: false, reason: 'TOO_MANY' })
  })

  it('refuses an oversized image', () => {
    const big = new Uint8Array(MARKETPLACE_PHOTO_LIMITS.maxBytes + 1)
    big.set(JPEG)
    expect(checkPhotoBatch([big], [])).toEqual({ ok: false, reason: 'TOO_LARGE' })
  })

  it('refuses a disguised file and an empty upload', () => {
    expect(checkPhotoBatch([HTML], [])).toEqual({ ok: false, reason: 'TYPE_INVALID' })
    expect(checkPhotoBatch([], [])).toEqual({ ok: false, reason: 'EMPTY' })
    expect(checkPhotoBatch([new Uint8Array(0)], [])).toEqual({ ok: false, reason: 'EMPTY' })
  })
})
