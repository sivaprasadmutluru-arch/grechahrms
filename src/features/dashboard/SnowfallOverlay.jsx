import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'

/**
 * Pre-renders clean, subtle white snowballs with a soft sky-blue micro-halo
 * so they remain visible over light cards without cluttering the UI.
 */
function createSnowSprites() {
  const sprites = []
  const configs = [
    { size: 16, radius: 4.0, blur: 2.0 },
    { size: 20, radius: 6.0, blur: 2.5 },
    { size: 24, radius: 8.0, blur: 3.0 },
  ]

  for (const cfg of configs) {
    const c = document.createElement('canvas')
    c.width = cfg.size
    c.height = cfg.size
    const g = c.getContext('2d')
    const mid = cfg.size / 2

    g.shadowColor = 'rgba(59, 130, 246, 0.32)'
    g.shadowBlur = cfg.blur
    g.shadowOffsetX = 0
    g.shadowOffsetY = 0.6

    const grad = g.createRadialGradient(mid, mid, cfg.radius * 0.15, mid, mid, cfg.radius)
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)')
    grad.addColorStop(0.75, 'rgba(255, 255, 255, 0.96)')
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)')

    g.fillStyle = grad
    g.beginPath()
    g.arc(mid, mid, cfg.radius, 0, Math.PI * 2)
    g.fill()
    sprites.push(c)
  }

  return sprites
}

/**
 * Draws a neat, flat-vector winter sweeper character pushing a snow shovel
 * along the bottom edge, with a dynamic snow mound in front of the blade.
 */
function drawSweeper(ctx, x, groundY, dir, walkPhase, pushAmount) {
  ctx.save()
  ctx.translate(x, groundY)
  ctx.scale(dir, 1)

  const bob = Math.abs(Math.sin(walkPhase * 2)) * 1.8
  const legSwing = Math.sin(walkPhase * 2) * 4.0

  // Soft ground shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.14)'
  ctx.beginPath()
  ctx.ellipse(2, 0, 15, 3, 0, 0, Math.PI * 2)
  ctx.fill()

  ctx.translate(0, -bob)

  // Back leg
  ctx.strokeStyle = '#1E293B'
  ctx.lineWidth = 3.2
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(-2, -9)
  ctx.lineTo(-2 - legSwing, -1.5)
  ctx.stroke()

  // Front leg
  ctx.strokeStyle = '#0F172A'
  ctx.beginPath()
  ctx.moveTo(2, -9)
  ctx.lineTo(2 + legSwing, -1.5)
  ctx.stroke()

  // Winter parka (Grecha blue with subtle highlight)
  ctx.fillStyle = '#2563EB'
  ctx.beginPath()
  ctx.roundRect(-7.5, -24, 15, 16, 5)
  ctx.fill()

  // Cozy scarf
  ctx.fillStyle = '#EF4444'
  ctx.beginPath()
  ctx.roundRect(-6.5, -25, 13, 4, 2)
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(-5.5, -23)
  ctx.quadraticCurveTo(-11, -22, -13, -19 + Math.sin(walkPhase * 3) * 1.6)
  ctx.lineTo(-11, -17 + Math.sin(walkPhase * 3) * 1.6)
  ctx.quadraticCurveTo(-8, -20, -4.5, -21.5)
  ctx.fill()

  // Head
  ctx.fillStyle = '#FDE68A'
  ctx.beginPath()
  ctx.arc(0, -30.5, 6, 0, Math.PI * 2)
  ctx.fill()

  // Eye
  ctx.fillStyle = '#0F172A'
  ctx.beginPath()
  ctx.arc(2.8, -31, 1.0, 0, Math.PI * 2)
  ctx.fill()

  // Winter beanie with white trim & pom-pom
  ctx.fillStyle = '#DC2626'
  ctx.beginPath()
  ctx.arc(0, -32.2, 6.3, Math.PI, 0)
  ctx.fill()
  ctx.fillStyle = '#FFFFFF'
  ctx.beginPath()
  ctx.roundRect(-7, -33.6, 14, 2.8, 1.4)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(-4.5, -39, 2.3, 0, Math.PI * 2)
  ctx.fill()

  // Arm holding shovel
  ctx.strokeStyle = '#1D4ED8'
  ctx.lineWidth = 2.8
  ctx.beginPath()
  ctx.moveTo(2, -20)
  ctx.lineTo(12, -15)
  ctx.stroke()

  // Shovel handle
  ctx.strokeStyle = '#475569'
  ctx.lineWidth = 2.2
  ctx.beginPath()
  ctx.moveTo(8, -18)
  ctx.lineTo(20, -3.5)
  ctx.stroke()

  // Curved snow-plow blade
  ctx.fillStyle = '#38BDF8'
  ctx.strokeStyle = '#0284C7'
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.moveTo(18.5, -12.5)
  ctx.quadraticCurveTo(24, -6, 21.5, 0)
  ctx.lineTo(16.5, 0)
  ctx.quadraticCurveTo(18.5, -6, 15.5, -11.5)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()

  // Dynamic snow mound pushed in front of the blade
  if (pushAmount > 0.08) {
    const h = 4 + Math.min(10, pushAmount * 9)
    const w = 10 + Math.min(10, pushAmount * 8)
    ctx.fillStyle = '#FFFFFF'
    ctx.strokeStyle = 'rgba(96, 165, 250, 0.85)'
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.moveTo(20.5, 0)
    ctx.quadraticCurveTo(21 + w * 0.45, -h * 1.15, 21 + w, -h * 0.35)
    ctx.quadraticCurveTo(21 + w * 1.15, -1, 21 + w, 0)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
  }

  ctx.restore()
}

/**
 * Non-intrusive New Year snowfall overlay:
 * - Clean, subtle falling white snowballs (keeps the GrechaHR UI sharp & prominent)
 * - Visible snow deposit growing along the bottom edge
 * - Animated winter sweeper that enters from the side to clear the snow pile
 */
export default function SnowfallOverlay() {
  const canvasRef = useRef(null)

  useEffect(() => {
    if (typeof window === 'undefined') return
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    if (reducedMotion?.matches) return

    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const sprites = createSnowSprites()

    let width = window.innerWidth
    let height = window.innerHeight
    let dpr = Math.min(window.devicePixelRatio || 1, 2)

    const STEP = 4
    let cols = Math.ceil(width / STEP) + 1
    let snowDepth = new Float32Array(cols)

    const resetBaseDrift = (arr, numCols) => {
      for (let i = 0; i < numCols; i++) {
        arr[i] = 3 + Math.sin(i * 0.15) * 1.2
      }
    }

    const resize = () => {
      width = window.innerWidth
      height = window.innerHeight
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      cols = Math.ceil(width / STEP) + 1
      snowDepth = new Float32Array(cols)
      resetBaseDrift(snowDepth, cols)
    }

    resize()

    // Balanced snowfall so UI stays neat while bottom deposit builds in ~6-8s
    const count = Math.min(115, Math.max(70, Math.floor(width / 12)))
    const createFlake = (randomY = false) => {
      const r = Math.random()
      const layer = r < 0.5 ? 0 : r < 0.85 ? 1 : 2
      const spriteIdx = layer
      const scale =
        layer === 0
          ? 0.22 + Math.random() * 0.1
          : layer === 1
            ? 0.32 + Math.random() * 0.12
            : 0.42 + Math.random() * 0.12

      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * (height - 20) : -14 - Math.random() * 40,
        layer,
        spriteIdx,
        scale,
        speedY: (layer === 0 ? 48 : layer === 1 ? 68 : 90) + Math.random() * 20,
        swayAmp: (layer === 0 ? 8 : layer === 1 ? 14 : 20) + Math.random() * 8,
        swayFreq: 0.5 + Math.random() * 0.65,
        phase: Math.random() * Math.PI * 2,
        opacity:
          layer === 0
            ? 0.68 + Math.random() * 0.2
            : layer === 1
              ? 0.82 + Math.random() * 0.16
              : 0.92 + Math.random() * 0.08,
      }
    }

    const flakes = Array.from({ length: count }, () => createFlake(true))

    // Spray particles kicked up by the snow sweeper's blade
    const spray = []
    const spawnSpray = (sx, sy, dir) => {
      for (let k = 0; k < 2; k++) {
        spray.push({
          x: sx + dir * 24,
          y: sy - 4 - Math.random() * 6,
          vx: dir * (40 + Math.random() * 60),
          vy: -(45 + Math.random() * 55),
          life: 0.45 + Math.random() * 0.25,
          maxLife: 0.7,
          r: 1.5 + Math.random() * 2,
        })
      }
    }

    // Sweeper state: waits until snow actually accumulates at the bottom before clearing
    const sweeper = {
      active: false,
      x: -60,
      dir: 1, // 1 = left->right, -1 = right->left
      speed: 145,
      walkPhase: 0,
      minCooldown: 4,
      pushAmount: 0,
    }

    const depositAt = (x) => {
      const idx = Math.max(0, Math.min(cols - 1, Math.round(x / STEP)))
      const cap = 26
      const offsets = [
        [0, 2.4],
        [-1, 1.9],
        [1, 1.9],
        [-2, 1.2],
        [2, 1.2],
        [-3, 0.6],
        [3, 0.6],
      ]
      for (const [off, amt] of offsets) {
        const c = idx + off
        if (c >= 0 && c < cols && snowDepth[c] < cap) {
          snowDepth[c] = Math.min(cap, snowDepth[c] + amt)
        }
      }
    }

    const getAverageSnowDepth = () => {
      let sum = 0
      for (let i = 0; i < cols; i++) sum += snowDepth[i]
      return sum / Math.max(1, cols)
    }

    const smoothDeposit = () => {
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 1; i < cols - 1; i++) {
          snowDepth[i] = snowDepth[i] * 0.88 + (snowDepth[i - 1] + snowDepth[i + 1]) * 0.06
        }
      }
    }

    const drawSnowDeposit = () => {
      ctx.save()
      ctx.shadowColor = 'rgba(37, 99, 235, 0.2)'
      ctx.shadowBlur = 10
      ctx.shadowOffsetX = 0
      ctx.shadowOffsetY = -2

      const grad = ctx.createLinearGradient(0, height - 28, 0, height)
      grad.addColorStop(0, '#FFFFFF')
      grad.addColorStop(0.6, '#F1F6FF')
      grad.addColorStop(1, '#E0ECFF')

      // Smooth quadratic curve through midpoints for a silky snowbank edge
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.moveTo(0, height)
      ctx.lineTo(0, height - snowDepth[0])
      for (let i = 0; i < cols - 1; i++) {
        const x0 = i * STEP
        const y0 = height - snowDepth[i]
        const x1 = (i + 1) * STEP
        const y1 = height - snowDepth[i + 1]
        ctx.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2)
      }
      ctx.lineTo(width, height - snowDepth[cols - 1])
      ctx.lineTo(width, height)
      ctx.closePath()
      ctx.fill()

      ctx.shadowColor = 'transparent'
      ctx.strokeStyle = 'rgba(147, 197, 253, 0.85)'
      ctx.lineWidth = 1.3
      ctx.beginPath()
      ctx.moveTo(0, height - snowDepth[0])
      for (let i = 0; i < cols - 1; i++) {
        const x0 = i * STEP
        const y0 = height - snowDepth[i]
        const x1 = (i + 1) * STEP
        const y1 = height - snowDepth[i + 1]
        ctx.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2)
      }
      ctx.lineTo(width, height - snowDepth[cols - 1])
      ctx.stroke()
      ctx.restore()
    }

    let rafId = null
    let lastTime = performance.now()
    let elapsed = 0

    const tick = (now) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000))
      lastTime = now
      elapsed += dt

      ctx.clearRect(0, 0, width, height)

      const wind = Math.sin(elapsed * 0.25) * 10 + 3

      // Update & draw falling snowballs
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i]
        const layerWind = f.layer === 0 ? 0.55 : f.layer === 1 ? 0.9 : 1.15

        f.y += f.speedY * dt
        f.x += (Math.sin(elapsed * f.swayFreq + f.phase) * f.swayAmp + wind * layerWind) * dt

        if (f.x > width + 14) f.x = -12
        else if (f.x < -14) f.x = width + 12

        const colIdx = Math.max(0, Math.min(cols - 1, Math.round(f.x / STEP)))
        const surfaceY = height - snowDepth[colIdx]

        if (f.y >= surfaceY) {
          depositAt(f.x)
          flakes[i] = createFlake(false)
          continue
        }

        const sprite = sprites[f.spriteIdx]
        const drawSize = sprite.width * f.scale
        ctx.save()
        ctx.globalAlpha = f.opacity
        ctx.drawImage(sprite, f.x - drawSize / 2, f.y - drawSize / 2, drawSize, drawSize)
        ctx.restore()
      }

      smoothDeposit()

      // Update snow sweeper — only enters once snow has visibly built up (>= 14px average)
      if (!sweeper.active) {
        sweeper.minCooldown = Math.max(0, sweeper.minCooldown - dt)
        if (sweeper.minCooldown <= 0 && getAverageSnowDepth() >= 14) {
          sweeper.active = true
          sweeper.x = sweeper.dir === 1 ? -55 : width + 55
          sweeper.walkPhase = 0
          sweeper.pushAmount = 0
        }
      } else {
        sweeper.x += sweeper.dir * sweeper.speed * dt
        sweeper.walkPhase += dt * 4.2

        // Clear snow under/ahead of the shovel blade
        const bladeX = sweeper.x + sweeper.dir * 20
        const startCol = Math.max(0, Math.floor((bladeX - 16) / STEP))
        const endCol = Math.min(cols - 1, Math.ceil((bladeX + 16) / STEP))
        let clearedAny = false
        for (let c = startCol; c <= endCol; c++) {
          if (snowDepth[c] > 4) {
            clearedAny = true
            sweeper.pushAmount = Math.min(1, sweeper.pushAmount + 0.04)
          }
          snowDepth[c] = Math.min(snowDepth[c], 2.0)
        }
        if (!clearedAny) {
          sweeper.pushAmount = Math.max(0, sweeper.pushAmount - dt * 0.8)
        }
        if (clearedAny && Math.random() < 0.65) {
          spawnSpray(sweeper.x, height - 4, sweeper.dir)
        }

        if (
          (sweeper.dir === 1 && sweeper.x > width + 70) ||
          (sweeper.dir === -1 && sweeper.x < -70)
        ) {
          sweeper.active = false
          sweeper.dir = -sweeper.dir // alternate direction next time
          sweeper.minCooldown = 5
          sweeper.pushAmount = 0
        }
      }

      drawSnowDeposit()

      // Update & draw snow spray particles
      for (let i = spray.length - 1; i >= 0; i--) {
        const p = spray[i]
        p.life -= dt
        if (p.life <= 0) {
          spray.splice(i, 1)
          continue
        }
        p.vy += 190 * dt
        p.x += p.vx * dt
        p.y += p.vy * dt
        ctx.save()
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife)
        ctx.fillStyle = '#FFFFFF'
        ctx.strokeStyle = 'rgba(147, 197, 253, 0.7)'
        ctx.lineWidth = 0.8
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
        ctx.restore()
      }

      // Draw the little winter sweeper clearing the snow
      if (sweeper.active) {
        drawSweeper(ctx, sweeper.x, height - 2, sweeper.dir, sweeper.walkPhase, sweeper.pushAmount)
      }

      rafId = window.requestAnimationFrame(tick)
    }

    const handleVisibility = () => {
      if (document.hidden) {
        if (rafId) {
          window.cancelAnimationFrame(rafId)
          rafId = null
        }
      } else if (!rafId) {
        lastTime = performance.now()
        rafId = window.requestAnimationFrame(tick)
      }
    }

    window.addEventListener('resize', resize, { passive: true })
    document.addEventListener('visibilitychange', handleVisibility)
    rafId = window.requestAnimationFrame(tick)

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      window.removeEventListener('resize', resize)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [])

  if (typeof document === 'undefined') return null

  return createPortal(
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-40 overflow-hidden"
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>,
    document.body
  )
}
