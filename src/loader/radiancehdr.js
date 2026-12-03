/** @typedef {{ width: number, height: number, pixels: Float32Array }} RadianceImage */

/**
 * Decodes a Radiance RGBE image into linear RGBA float pixels.
 * @param {ArrayBuffer} buffer
 * @returns {RadianceImage}
 */
export function decodeRadianceHdr(buffer) {
  const bytes = new Uint8Array(buffer)
  let offset = 0
  const readLine = () => {
    const start = offset
    while (offset < bytes.length && bytes[offset] !== 10) offset++
    if (offset >= bytes.length) throw new Error("Invalid Radiance HDR header")
    let end = offset++
    if (end > start && bytes[end - 1] === 13) end--
    return new TextDecoder().decode(bytes.subarray(start, end))
  }

  const signature = readLine()
  if (signature !== "#?RADIANCE" && signature !== "#?RGBE") {
    throw new Error("Unsupported HDR image: expected a Radiance RGBE file")
  }

  let format = ""
  let line = readLine()
  while (line !== "") {
    if (line.startsWith("FORMAT=")) format = line.slice(7)
    line = readLine()
  }
  if (format !== "32-bit_rle_rgbe") {
    throw new Error(`Unsupported Radiance HDR format: ${format || "missing FORMAT"}`)
  }

  const resolution = readLine().match(/^([+-])([XY])\s+(\d+)\s+([+-])([XY])\s+(\d+)$/)
  if (!resolution || resolution[2] === resolution[5]) {
    throw new Error("Unsupported Radiance HDR orientation or resolution")
  }
  const firstCount = Number(resolution[3])
  const secondCount = Number(resolution[6])
  const width = resolution[2] === "X" ? firstCount : secondCount
  const height = resolution[2] === "Y" ? firstCount : secondCount
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1) {
    throw new Error("Invalid Radiance HDR image dimensions")
  }

  const pixels = new Float32Array(width * height * 4)
  const scanlineWidth = secondCount
  const scanlineCount = firstCount
  const scanline = new Uint8Array(scanlineWidth * 4)
  const channel = new Uint8Array(scanlineWidth)
  const readByte = () => {
    if (offset >= bytes.length) throw new Error("Unexpected end of Radiance HDR pixel data")
    return bytes[offset++] ?? 0
  }

  for (let row = 0; row < scanlineCount; row++) {
    const canBeRle = scanlineWidth >= 8 && scanlineWidth <= 32767
    const rle = canBeRle && bytes[offset] === 2 && bytes[offset + 1] === 2 &&
      (bytes[offset + 2] ?? 0) < 128 && (((bytes[offset + 2] ?? 0) << 8) | (bytes[offset + 3] ?? 0)) === scanlineWidth

    if (rle) {
      offset += 4
      for (let component = 0; component < 4; component++) {
        let x = 0
        while (x < scanlineWidth) {
          const code = readByte()
          if (code === 0) throw new Error("Invalid Radiance HDR run length")
          if (code > 128) {
            const count = code - 128
            const value = readByte()
            if (x + count > scanlineWidth) throw new Error("Radiance HDR run exceeds scanline width")
            channel.fill(value, x, x + count)
            x += count
          } else {
            if (x + code > scanlineWidth) throw new Error("Radiance HDR literal exceeds scanline width")
            for (let i = 0; i < code; i++) channel[x + i] = readByte()
            x += code
          }
        }
        for (let x = 0; x < scanlineWidth; x++) scanline[x * 4 + component] = channel[x] ?? 0
      }
    } else {
      let x = 0
      let shift = 0
      let previous = [0, 0, 0, 0]
      while (x < scanlineWidth) {
        /** @type {[number, number, number, number]} */
        const rgbe = [readByte(), readByte(), readByte(), readByte()]
        if (rgbe[0] === 1 && rgbe[1] === 1 && rgbe[2] === 1) {
          const count = rgbe[3] << shift
          if (x === 0 || count < 1 || x + count > scanlineWidth) {
            throw new Error("Invalid legacy Radiance HDR run length")
          }
          for (let i = 0; i < count; i++) {
            for (let component = 0; component < 4; component++) {
              scanline[(x + i) * 4 + component] = previous[component] ?? 0
            }
          }
          x += count
          shift += 8
        } else {
          for (let component = 0; component < 4; component++) {
            scanline[x * 4 + component] = rgbe[component] ?? 0
            previous[component] = rgbe[component] ?? 0
          }
          x++
          shift = 0
        }
      }
    }

    const firstForward = resolution[2] === "X" ? resolution[1] === "+" : resolution[1] === "-"
    const firstCoordinate = firstForward ? row : firstCount - 1 - row
    for (let x = 0; x < scanlineWidth; x++) {
      const secondForward = resolution[5] === "X" ? resolution[4] === "+" : resolution[4] === "-"
      const secondCoordinate = secondForward ? x : secondCount - 1 - x
      const destX = resolution[2] === "X" ? firstCoordinate : secondCoordinate
      const destY = resolution[2] === "Y" ? firstCoordinate : secondCoordinate
      const sourceOffset = x * 4
      const destinationOffset = (destY * width + destX) * 4
      const exponent = scanline[sourceOffset + 3] ?? 0
      const scale = exponent === 0 ? 0 : 2 ** (exponent - 136)
      pixels[destinationOffset] = (scanline[sourceOffset] ?? 0) * scale
      pixels[destinationOffset + 1] = (scanline[sourceOffset + 1] ?? 0) * scale
      pixels[destinationOffset + 2] = (scanline[sourceOffset + 2] ?? 0) * scale
      pixels[destinationOffset + 3] = 1
    }
  }

  return { width, height, pixels }
}

/**
 * Converts a linear equirectangular panorama into the engine's +X, -X, +Y, -Y, +Z, -Z cubemap order.
 * @param {RadianceImage} panorama
 * @returns {{ size: number, pixels: Float32Array }}
 */
export function equirectangularToCubemap(panorama) {
  const size = Math.max(1, Math.floor(panorama.height / 2))
  const pixels = new Float32Array(size * size * 6 * 4)
  const { width, height } = panorama

  for (let face = 0; face < 6; face++) {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const cubeX = 2 * ((x + 0.5) / size) - 1
        const cubeY = 2 * ((y + 0.5) / size) - 1
        /** @type {[number, number, number]} */
        let direction
        switch (face) {
          case 0: direction = [1, -cubeY, -cubeX]; break
          case 1: direction = [-1, -cubeY, cubeX]; break
          case 2: direction = [cubeX, 1, cubeY]; break
          case 3: direction = [cubeX, -1, -cubeY]; break
          case 4: direction = [cubeX, -cubeY, 1]; break
          default: direction = [-cubeX, -cubeY, -1]
        }
        const length = Math.hypot(direction[0], direction[1], direction[2]) || 1
        const dx = direction[0] / length
        const dy = direction[1] / length
        const dz = direction[2] / length
        const u = (Math.atan2(dz, dx) / (2 * Math.PI) + 1) % 1
        const v = Math.acos(Math.max(-1, Math.min(1, dy))) / Math.PI
        const sourceX = u * width - 0.5
        const sourceY = Math.max(0, Math.min(height - 1, v * height - 0.5))
        const x0 = Math.floor(sourceX)
        const y0 = Math.floor(sourceY)
        const tx = sourceX - x0
        const ty = sourceY - y0
        const x1 = x0 + 1
        const y1 = Math.min(height - 1, y0 + 1)
        const wrappedX0 = ((x0 % width) + width) % width
        const wrappedX1 = ((x1 % width) + width) % width
        /** @type {[number, number, number, number]} */
        const sampleOffsets = [
          (y0 * width + wrappedX0) * 4,
          (y0 * width + wrappedX1) * 4,
          (y1 * width + wrappedX0) * 4,
          (y1 * width + wrappedX1) * 4
        ]
        const destinationOffset = (face * size * size + y * size + x) * 4
        for (let component = 0; component < 3; component++) {
          const top = (panorama.pixels[sampleOffsets[0] + component] ?? 0) * (1 - tx) +
            (panorama.pixels[sampleOffsets[1] + component] ?? 0) * tx
          const bottom = (panorama.pixels[sampleOffsets[2] + component] ?? 0) * (1 - tx) +
            (panorama.pixels[sampleOffsets[3] + component] ?? 0) * tx
          pixels[destinationOffset + component] = top * (1 - ty) + bottom * ty
        }
        pixels[destinationOffset + 3] = 1
      }
    }
  }

  return { size, pixels }
}
