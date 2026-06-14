const express = require('express')
const cors = require('cors')
const ffmpeg = require('fluent-ffmpeg')
const ffmpegInstaller = require('@ffmpeg-installer/ffmpeg')
const fetch = require('node-fetch')
const fs = require('fs')
const path = require('path')
const os = require('os')
const crypto = require('crypto')

ffmpeg.setFfmpegPath(ffmpegInstaller.path)

const app = express()
const PORT = process.env.PORT || 3001

// Font paths — bundled with the service
const FONT_BOLD = path.join(__dirname, 'fonts', 'NotoSansBengali-Bold.ttf')
const FONT_REG  = path.join(__dirname, 'fonts', 'NotoSansBengali-Regular.ttf')

app.use(cors({ origin: '*' }))
app.use(express.json({ limit: '10mb' }))

// Health check
app.get('/', (req, res) => {
  res.json({
    service: 'KariKreative FFmpeg Bengali Overlay',
    status: 'running',
    fonts: {
      bold: fs.existsSync(FONT_BOLD),
      regular: fs.existsSync(FONT_REG),
    },
    ffmpeg: ffmpegInstaller.path,
  })
})

// Download video from URL to temp file
async function downloadVideo(url, destPath) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Download failed: ${res.status} ${res.statusText}`)
  const buffer = await res.buffer()
  fs.writeFileSync(destPath, buffer)
}

// Escape text for FFmpeg drawtext filter
function escapeDrawtext(str) {
  return str
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\u2019")   // smart apostrophe avoids escaping issues
    .replace(/:/g, '\\:')
    .replace(/\[/g, '\\[')
    .replace(/\]/g, '\\]')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;')
}

// Build a single drawtext filter string
function buildDrawtext(line) {
  const sizeMap = { small: 34, medium: 44, large: 56 }
  const fontSize = sizeMap[line.size] || 44
  const fontFile = line.bold !== false ? FONT_BOLD : FONT_REG
  const escaped  = escapeDrawtext(line.text)

  // y position
  const yMap = {
    top:    '80',
    middle: '(h-text_h)/2',
    bottom: 'h-100',
  }
  const y = yMap[line.position] || 'h-100'

  // Colour: strip # and add full alpha
  const hex = (line.colour || '#FFFFFF').replace('#', '')
  const colour = `0x${hex}FF`

  return [
    `fontfile='${fontFile}'`,
    `text='${escaped}'`,
    `fontcolor=${colour}`,
    `fontsize=${fontSize}`,
    `x=(w-text_w)/2`,
    `y=${y}`,
    `shadowcolor=0x000000BB`,
    `shadowx=2`,
    `shadowy=2`,
  ].join(':')
}

// POST /overlay
// Body: { videoUrl: string, lines: [ { text, position, colour, size, bold } ] }
// Returns: MP4 video stream
app.post('/overlay', async (req, res) => {
  const { videoUrl, lines } = req.body

  if (!videoUrl) {
    return res.status(400).json({ error: 'videoUrl is required' })
  }

  const activeLines = (lines || []).filter(l => l.text && l.text.trim())

  if (activeLines.length === 0) {
    return res.status(400).json({ error: 'At least one non-empty text line required' })
  }

  const id = crypto.randomUUID()
  const tmpDir    = os.tmpdir()
  const inputPath  = path.join(tmpDir, `kk-in-${id}.mp4`)
  const outputPath = path.join(tmpDir, `kk-out-${id}.mp4`)

  try {
    console.log(`[${id}] Downloading video from: ${videoUrl}`)
    await downloadVideo(videoUrl, inputPath)
    console.log(`[${id}] Downloaded — ${fs.statSync(inputPath).size} bytes`)

    // Build filter chain
    const filters = activeLines
      .map(line => `drawtext=${buildDrawtext(line)}`)
      .join(',')

    console.log(`[${id}] Running FFmpeg with ${activeLines.length} text layer(s)`)

    await new Promise((resolve, reject) => {
      ffmpeg(inputPath)
        .videoFilter(filters)
        .outputOptions([
          '-c:v libx264',
          '-pix_fmt yuv420p',
          '-c:a copy',
          '-movflags faststart',
        ])
        .output(outputPath)
        .on('start', cmd => console.log(`[${id}] FFmpeg command:`, cmd))
        .on('progress', p => console.log(`[${id}] Progress: ${p.percent?.toFixed(1)}%`))
        .on('end', () => { console.log(`[${id}] FFmpeg done`); resolve() })
        .on('error', (err) => { console.error(`[${id}] FFmpeg error:`, err); reject(err) })
        .run()
    })

    // Stream the output video back
    const stat = fs.statSync(outputPath)
    console.log(`[${id}] Output size: ${stat.size} bytes — streaming to client`)

    res.setHeader('Content-Type', 'video/mp4')
    res.setHeader('Content-Length', stat.size)
    res.setHeader('Content-Disposition', 'attachment; filename="karikreative-bengali-final.mp4"')
    res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition')

    const readStream = fs.createReadStream(outputPath)
    readStream.pipe(res)

    readStream.on('end', () => {
      // Cleanup
      try { fs.unlinkSync(inputPath)  } catch {}
      try { fs.unlinkSync(outputPath) } catch {}
      console.log(`[${id}] Done — temp files cleaned`)
    })

  } catch (err) {
    console.error(`[${id}] Error:`, err.message)
    // Cleanup on error
    try { fs.unlinkSync(inputPath)  } catch {}
    try { fs.unlinkSync(outputPath) } catch {}

    if (!res.headersSent) {
      res.status(500).json({ error: err.message || 'Overlay failed' })
    }
  }
})

app.listen(PORT, () => {
  console.log(`KariKreative FFmpeg service running on port ${PORT}`)
  console.log(`Font Bold:    ${fs.existsSync(FONT_BOLD) ? '✓' : '✗'} ${FONT_BOLD}`)
  console.log(`Font Regular: ${fs.existsSync(FONT_REG)  ? '✓' : '✗'} ${FONT_REG}`)
})
