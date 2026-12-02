export const STORY_WIDTH = 1080
export const STORY_HEIGHT = 1920
export const MAX_IMAGE_BYTES = 15 * 1024 * 1024

export class StoryImageError extends Error {
  constructor(message) {
    super(message)
    this.name = 'StoryImageError'
    this.status = 400
    this.code = 'INVALID_STORY_IMAGE'
  }
}

export function validateStoryJpeg(value) {
  if (!Buffer.isBuffer(value) || value.length < 4 || value.length > MAX_IMAGE_BYTES) {
    throw new StoryImageError('The poster JPEG must be no larger than 15 MB.')
  }
  if (value[0] !== 0xff || value[1] !== 0xd8 || value[value.length - 2] !== 0xff || value[value.length - 1] !== 0xd9) {
    throw new StoryImageError('The uploaded image is not a valid JPEG.')
  }

  let offset = 2
  let dimensionsValid = false
  while (offset < value.length - 2) {
    if (value[offset] !== 0xff) throw new StoryImageError('The uploaded JPEG is malformed.')
    while (value[offset] === 0xff) offset += 1
    const marker = value[offset]
    offset += 1

    if (marker === 0xd9) break
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue
    if (offset + 2 > value.length) throw new StoryImageError('The uploaded JPEG is malformed.')

    const segmentLength = value.readUInt16BE(offset)
    if (segmentLength < 2 || offset + segmentLength > value.length) {
      throw new StoryImageError('The uploaded JPEG is malformed.')
    }

    if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
      if (segmentLength < 7) throw new StoryImageError('The uploaded JPEG is malformed.')
      const height = value.readUInt16BE(offset + 3)
      const width = value.readUInt16BE(offset + 5)
      if (width !== STORY_WIDTH || height !== STORY_HEIGHT) {
        throw new StoryImageError('The poster must be exactly 1080 × 1920 pixels.')
      }
      dimensionsValid = true
    }

    if (marker === 0xda) {
      if (!dimensionsValid || offset + segmentLength >= value.length - 2) {
        throw new StoryImageError('The uploaded JPEG is malformed.')
      }
      return value
    }

    offset += segmentLength
  }

  throw new StoryImageError('The uploaded JPEG does not contain valid image dimensions.')
}
