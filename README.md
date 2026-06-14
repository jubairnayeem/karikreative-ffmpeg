# KariKreative FFmpeg Bengali Overlay Service

Standalone Express service that burns Bengali text onto videos using FFmpeg + Noto Sans Bengali font.

## Deploy on Railway

1. Push this folder to a GitHub repo (e.g. `karikreative-ffmpeg`)
2. Go to railway.app → New Project → Deploy from GitHub repo
3. Select the repo → Railway auto-detects Node.js + FFmpeg via nixpacks
4. Service gets a public URL like `https://karikreative-ffmpeg.railway.app`

## API

### GET /
Health check. Returns service status and font availability.

### POST /overlay
Burns Bengali text onto a video.

**Request body:**
```json
{
  "videoUrl": "https://cdn.higgsfield.ai/your-video.mp4",
  "lines": [
    {
      "text": "পোলার আইসক্রিম",
      "position": "top",
      "colour": "#FFFFFF",
      "size": "large",
      "bold": true
    },
    {
      "text": "এখনই কিনুন",
      "position": "bottom",
      "colour": "#FFD700",
      "size": "medium",
      "bold": true
    }
  ]
}
```

**Position options:** `top` | `middle` | `bottom`
**Size options:** `small` (34px) | `medium` (44px) | `large` (56px)
**Colour:** Any hex colour e.g. `#FFFFFF`, `#FFD700`, `#FF5C1A`

**Response:** MP4 video stream with Bengali text burned in.

## Fonts included
- NotoSansBengali-Bold.ttf
- NotoSansBengali-Regular.ttf

Both fonts support full Bengali conjunct rendering via HarfBuzz shaping in FFmpeg.
