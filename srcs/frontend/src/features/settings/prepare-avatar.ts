const AVATAR_SIZE = 384
export const MAX_AVATAR_BYTES = 5 * 1024 * 1024
export const ALLOWED_AVATAR_TYPES = ['image/png', 'image/jpeg'] as const

export interface PreparedAvatar {
  file: File
  previewUrl: string
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Image could not be encoded.'))
          return
        }
        resolve(blob)
      },
      mimeType,
      quality,
    )
  })
}

export async function prepareAvatar(file: File): Promise<PreparedAvatar> {
  if (!ALLOWED_AVATAR_TYPES.includes(file.type as (typeof ALLOWED_AVATAR_TYPES)[number])) {
    throw new Error('Only PNG and JPEG images are allowed.')
  }

  const source = URL.createObjectURL(file)

  try {
    const image = new Image()
    image.src = source
    await image.decode()

    const cropSize = Math.min(image.naturalWidth, image.naturalHeight)
    const outputSize = Math.min(cropSize, AVATAR_SIZE)
    const canvas = document.createElement('canvas')
    canvas.width = outputSize
    canvas.height = outputSize

    const context = canvas.getContext('2d')
    if (!context || cropSize === 0) throw new Error('Image could not be resized.')

    const left = (image.naturalWidth - cropSize) / 2
    const top = (image.naturalHeight - cropSize) / 2
    context.drawImage(image, left, top, cropSize, cropSize, 0, 0, outputSize, outputSize)

    const isPng = file.type === 'image/png'
    const mimeType = isPng ? 'image/png' : 'image/jpeg'
    const extension = isPng ? 'png' : 'jpg'
    const blob = await canvasToBlob(canvas, mimeType, isPng ? undefined : 0.9)

    if (blob.size > MAX_AVATAR_BYTES) {
      throw new Error('Avatar image must be 5 MB or smaller.')
    }

    const preparedFile = new File([blob], `avatar.${extension}`, { type: mimeType })
    const previewUrl = canvas.toDataURL(mimeType, isPng ? undefined : 0.9)

    return { file: preparedFile, previewUrl }
  } finally {
    URL.revokeObjectURL(source)
  }
}
