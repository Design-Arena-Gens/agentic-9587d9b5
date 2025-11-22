'use client'

import { useEffect, useRef, useState } from 'react'

interface GameObject {
  x: number
  y: number
  width: number
  height: number
  vx?: number
  vy?: number
}

interface Player extends GameObject {
  vx: number
  vy: number
  onGround: boolean
  jumpPower: number
  speed: number
  shield: number
  shieldActive: boolean
}

interface Collectible extends GameObject {
  type: 'data'
}

interface Enemy extends GameObject {
  type: 'firewall' | 'virus'
}

interface Upgrade {
  type: 'speed' | 'jump' | 'shield'
  cost: number
}

export default function Home() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [gameState, setGameState] = useState<'menu' | 'playing' | 'paused' | 'gameover'>('menu')
  const [score, setScore] = useState(0)
  const [level, setLevel] = useState(1)
  const [leaderboard, setLeaderboard] = useState<number[]>([])
  const gameLoopRef = useRef<number>()
  const audioContextRef = useRef<AudioContext | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    canvas.width = 800
    canvas.height = 600

    // Audio setup
    if (typeof window !== 'undefined' && !audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)()
    }

    const playSound = (frequency: number, duration: number, type: OscillatorType = 'sine') => {
      if (!audioContextRef.current) return
      const oscillator = audioContextRef.current.createOscillator()
      const gainNode = audioContextRef.current.createGain()

      oscillator.connect(gainNode)
      gainNode.connect(audioContextRef.current.destination)

      oscillator.frequency.value = frequency
      oscillator.type = type

      gainNode.gain.setValueAtTime(0.3, audioContextRef.current.currentTime)
      gainNode.gain.exponentialRampToValueAtTime(0.01, audioContextRef.current.currentTime + duration)

      oscillator.start(audioContextRef.current.currentTime)
      oscillator.stop(audioContextRef.current.currentTime + duration)
    }

    const playCollectSound = () => playSound(800, 0.1, 'square')
    const playHitSound = () => playSound(200, 0.2, 'sawtooth')
    const playJumpSound = () => playSound(400, 0.15, 'sine')

    let player: Player = {
      x: 100,
      y: 400,
      width: 30,
      height: 40,
      vx: 0,
      vy: 0,
      onGround: false,
      jumpPower: 12,
      speed: 5,
      shield: 0,
      shieldActive: false
    }

    let collectibles: Collectible[] = []
    let enemies: Enemy[] = []
    let platforms: GameObject[] = []
    let keys: { [key: string]: boolean } = {}
    let localScore = 0
    let localLevel = 1
    let gameSpeed = 2
    let spawnTimer = 0
    let backgroundOffset = 0

    const upgrades: Upgrade[] = [
      { type: 'speed', cost: 50 },
      { type: 'jump', cost: 75 },
      { type: 'shield', cost: 100 }
    ]

    // Initialize platforms
    const initPlatforms = () => {
      platforms = [
        { x: 0, y: 550, width: 800, height: 50 },
        { x: 200, y: 450, width: 150, height: 20 },
        { x: 450, y: 380, width: 150, height: 20 },
        { x: 100, y: 300, width: 120, height: 20 },
        { x: 600, y: 320, width: 120, height: 20 }
      ]
    }

    const resetGame = () => {
      player = {
        x: 100,
        y: 400,
        width: 30,
        height: 40,
        vx: 0,
        vy: 0,
        onGround: false,
        jumpPower: 12,
        speed: 5,
        shield: 0,
        shieldActive: false
      }
      collectibles = []
      enemies = []
      localScore = 0
      localLevel = 1
      gameSpeed = 2
      spawnTimer = 0
      backgroundOffset = 0
      initPlatforms()
      setScore(0)
      setLevel(1)
    }

    const checkCollision = (a: GameObject, b: GameObject): boolean => {
      return a.x < b.x + b.width &&
             a.x + a.width > b.x &&
             a.y < b.y + b.height &&
             a.y + a.height > b.y
    }

    const spawnCollectible = () => {
      const x = canvas.width + Math.random() * 200
      const y = Math.random() * 400 + 50
      collectibles.push({
        x, y,
        width: 20,
        height: 20,
        type: 'data',
        vx: -gameSpeed
      })
    }

    const spawnEnemy = () => {
      const x = canvas.width + Math.random() * 300
      const type = Math.random() > 0.5 ? 'firewall' : 'virus'
      const y = type === 'virus' ? Math.random() * 400 + 50 : 510
      enemies.push({
        x, y,
        width: type === 'firewall' ? 30 : 25,
        height: type === 'firewall' ? 40 : 25,
        type,
        vx: type === 'firewall' ? -gameSpeed * 1.2 : -gameSpeed * 0.8,
        vy: type === 'virus' ? Math.sin(Date.now() / 500) * 2 : 0
      })
    }

    const updatePlayer = () => {
      // Horizontal movement
      if (keys['ArrowLeft'] || keys['a']) {
        player.vx = -player.speed
      } else if (keys['ArrowRight'] || keys['d']) {
        player.vx = player.speed
      } else {
        player.vx = 0
      }

      // Jumping
      if ((keys['ArrowUp'] || keys['w'] || keys[' ']) && player.onGround) {
        player.vy = -player.jumpPower
        player.onGround = false
        playJumpSound()
      }

      // Gravity
      player.vy += 0.5

      // Update position
      player.x += player.vx
      player.y += player.vy

      // Boundary checks
      if (player.x < 0) player.x = 0
      if (player.x + player.width > canvas.width) player.x = canvas.width - player.width

      // Platform collision
      player.onGround = false
      platforms.forEach(platform => {
        if (checkCollision(player, platform) && player.vy > 0) {
          player.y = platform.y - player.height
          player.vy = 0
          player.onGround = true
        }
      })

      // Fall off screen
      if (player.y > canvas.height) {
        endGame()
      }
    }

    const updateCollectibles = () => {
      collectibles.forEach((col, index) => {
        col.x += col.vx!

        if (checkCollision(player, col)) {
          collectibles.splice(index, 1)
          localScore += 10
          setScore(localScore)
          playCollectSound()

          // Level up
          if (localScore >= localLevel * 100) {
            localLevel++
            setLevel(localLevel)
            gameSpeed += 0.5
            if (localLevel <= 3) {
              alert(`Level ${localLevel}! Speed increased!`)
            }
          }
        }

        if (col.x + col.width < 0) {
          collectibles.splice(index, 1)
        }
      })
    }

    const updateEnemies = () => {
      enemies.forEach((enemy, index) => {
        enemy.x += enemy.vx!

        if (enemy.type === 'virus') {
          enemy.y += Math.sin(Date.now() / 300 + index) * 1.5
        }

        if (checkCollision(player, enemy)) {
          if (player.shield > 0) {
            player.shield--
            enemies.splice(index, 1)
            playCollectSound()
          } else {
            playHitSound()
            endGame()
          }
        }

        if (enemy.x + enemy.width < 0) {
          enemies.splice(index, 1)
        }
      })
    }

    const endGame = () => {
      setGameState('gameover')
      const newLeaderboard = [...leaderboard, localScore].sort((a, b) => b - a).slice(0, 10)
      setLeaderboard(newLeaderboard)
      if (typeof window !== 'undefined') {
        localStorage.setItem('cyberRunnerLeaderboard', JSON.stringify(newLeaderboard))
      }
    }

    const drawBackground = () => {
      // Animated grid background
      ctx.fillStyle = '#0a0a1a'
      ctx.fillRect(0, 0, canvas.width, canvas.height)

      ctx.strokeStyle = '#00ff4420'
      ctx.lineWidth = 1

      backgroundOffset -= gameSpeed * 0.3
      if (backgroundOffset < -50) backgroundOffset = 0

      for (let x = backgroundOffset; x < canvas.width; x += 50) {
        ctx.beginPath()
        ctx.moveTo(x, 0)
        ctx.lineTo(x, canvas.height)
        ctx.stroke()
      }

      for (let y = 0; y < canvas.height; y += 50) {
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.lineTo(canvas.width, y)
        ctx.stroke()
      }
    }

    const drawPlayer = () => {
      // Hacker character
      ctx.fillStyle = '#00ff88'
      ctx.fillRect(player.x, player.y, player.width, player.height)

      // Head
      ctx.fillStyle = '#00cc66'
      ctx.fillRect(player.x + 5, player.y, 20, 15)

      // Eyes
      ctx.fillStyle = '#00ffff'
      ctx.fillRect(player.x + 8, player.y + 5, 5, 5)
      ctx.fillRect(player.x + 17, player.y + 5, 5, 5)

      // Shield effect
      if (player.shield > 0) {
        ctx.strokeStyle = '#00ffff'
        ctx.lineWidth = 3
        ctx.beginPath()
        ctx.arc(player.x + player.width / 2, player.y + player.height / 2, player.width, 0, Math.PI * 2)
        ctx.stroke()
      }
    }

    const drawCollectibles = () => {
      collectibles.forEach(col => {
        ctx.fillStyle = '#ffff00'
        ctx.fillRect(col.x, col.y, col.width, col.height)

        // Data packet effect
        ctx.strokeStyle = '#ffff00'
        ctx.lineWidth = 2
        ctx.strokeRect(col.x - 2, col.y - 2, col.width + 4, col.height + 4)
      })
    }

    const drawEnemies = () => {
      enemies.forEach(enemy => {
        if (enemy.type === 'firewall') {
          ctx.fillStyle = '#ff0000'
          ctx.fillRect(enemy.x, enemy.y, enemy.width, enemy.height)

          // Firewall pattern
          ctx.fillStyle = '#ff6600'
          for (let i = 0; i < enemy.height; i += 8) {
            ctx.fillRect(enemy.x, enemy.y + i, enemy.width, 4)
          }
        } else {
          ctx.fillStyle = '#ff00ff'
          ctx.beginPath()
          ctx.arc(enemy.x + enemy.width / 2, enemy.y + enemy.height / 2, enemy.width / 2, 0, Math.PI * 2)
          ctx.fill()

          // Virus spikes
          ctx.strokeStyle = '#ff00ff'
          ctx.lineWidth = 2
          for (let i = 0; i < 8; i++) {
            const angle = (Math.PI * 2 / 8) * i
            const x1 = enemy.x + enemy.width / 2 + Math.cos(angle) * (enemy.width / 2)
            const y1 = enemy.y + enemy.height / 2 + Math.sin(angle) * (enemy.height / 2)
            const x2 = enemy.x + enemy.width / 2 + Math.cos(angle) * (enemy.width / 2 + 5)
            const y2 = enemy.y + enemy.height / 2 + Math.sin(angle) * (enemy.height / 2 + 5)
            ctx.beginPath()
            ctx.moveTo(x1, y1)
            ctx.lineTo(x2, y2)
            ctx.stroke()
          }
        }
      })
    }

    const drawPlatforms = () => {
      platforms.forEach(platform => {
        ctx.fillStyle = '#333366'
        ctx.fillRect(platform.x, platform.y, platform.width, platform.height)

        ctx.strokeStyle = '#6666ff'
        ctx.lineWidth = 2
        ctx.strokeRect(platform.x, platform.y, platform.width, platform.height)
      })
    }

    const drawUI = () => {
      ctx.fillStyle = '#00ff88'
      ctx.font = '20px Courier New'
      ctx.fillText(`Score: ${localScore}`, 10, 30)
      ctx.fillText(`Level: ${localLevel}`, 10, 60)
      ctx.fillText(`Shield: ${player.shield}`, 10, 90)

      // Upgrades
      ctx.font = '14px Courier New'
      ctx.fillText('Upgrades [1-3]:', canvas.width - 200, 30)
      ctx.fillText(`1: Speed (${upgrades[0].cost})`, canvas.width - 200, 50)
      ctx.fillText(`2: Jump (${upgrades[1].cost})`, canvas.width - 200, 70)
      ctx.fillText(`3: Shield (${upgrades[2].cost})`, canvas.width - 200, 90)
    }

    const gameLoop = () => {
      if (gameState !== 'playing') return

      drawBackground()
      drawPlatforms()
      updatePlayer()
      updateCollectibles()
      updateEnemies()
      drawPlayer()
      drawCollectibles()
      drawEnemies()
      drawUI()

      // Spawn logic
      spawnTimer++
      if (spawnTimer > 60 / gameSpeed) {
        if (Math.random() > 0.5) {
          spawnCollectible()
        } else {
          spawnEnemy()
        }
        spawnTimer = 0
      }

      gameLoopRef.current = requestAnimationFrame(gameLoop)
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      keys[e.key] = true

      // Upgrades
      if (e.key === '1' && localScore >= upgrades[0].cost) {
        player.speed += 1
        localScore -= upgrades[0].cost
        setScore(localScore)
        upgrades[0].cost += 25
      }
      if (e.key === '2' && localScore >= upgrades[1].cost) {
        player.jumpPower += 1
        localScore -= upgrades[1].cost
        setScore(localScore)
        upgrades[1].cost += 25
      }
      if (e.key === '3' && localScore >= upgrades[2].cost) {
        player.shield += 1
        localScore -= upgrades[2].cost
        setScore(localScore)
        upgrades[2].cost += 25
      }

      // Pause
      if (e.key === 'Escape' || e.key === 'p') {
        setGameState(gameState === 'playing' ? 'paused' : 'playing')
      }
    }

    const handleKeyUp = (e: KeyboardEvent) => {
      keys[e.key] = false
    }

    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('keyup', handleKeyUp)

    // Load leaderboard
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('cyberRunnerLeaderboard')
      if (saved) {
        setLeaderboard(JSON.parse(saved))
      }
    }

    initPlatforms()

    if (gameState === 'playing') {
      gameLoop()
    }

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('keyup', handleKeyUp)
      if (gameLoopRef.current) {
        cancelAnimationFrame(gameLoopRef.current)
      }
    }
  }, [gameState])

  const startGame = () => {
    setGameState('playing')
  }

  const pauseGame = () => {
    setGameState('paused')
  }

  const resumeGame = () => {
    setGameState('playing')
  }

  const restartGame = () => {
    setGameState('menu')
    setScore(0)
    setLevel(1)
  }

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      height: '100vh',
      background: 'linear-gradient(135deg, #0a0a1a 0%, #1a0a2a 100%)'
    }}>
      <canvas ref={canvasRef} style={{ border: '3px solid #00ff88', boxShadow: '0 0 30px #00ff8850' }} />

      {gameState === 'menu' && (
        <div style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          textAlign: 'center',
          color: '#00ff88',
          background: 'rgba(0,0,0,0.9)',
          padding: '40px',
          borderRadius: '10px',
          border: '2px solid #00ff88'
        }}>
          <h1 style={{ fontSize: '48px', marginBottom: '20px', textShadow: '0 0 10px #00ff88' }}>CYBER RUNNER</h1>
          <p style={{ marginBottom: '30px', fontSize: '18px' }}>Collect data packets, avoid firewalls and viruses!</p>
          <button onClick={startGame} style={{
            padding: '15px 40px',
            fontSize: '24px',
            background: '#00ff88',
            border: 'none',
            borderRadius: '5px',
            cursor: 'pointer',
            color: '#000',
            fontWeight: 'bold',
            fontFamily: 'Courier New'
          }}>START GAME</button>
          <div style={{ marginTop: '30px', textAlign: 'left' }}>
            <h3>Controls:</h3>
            <p>Arrow Keys / WASD - Move & Jump</p>
            <p>1, 2, 3 - Buy Upgrades</p>
            <p>ESC / P - Pause</p>
          </div>
          {leaderboard.length > 0 && (
            <div style={{ marginTop: '30px' }}>
              <h3>Leaderboard:</h3>
              {leaderboard.slice(0, 5).map((score, i) => (
                <p key={i}>{i + 1}. {score}</p>
              ))}
            </div>
          )}
        </div>
      )}

      {gameState === 'paused' && (
        <div style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          textAlign: 'center',
          color: '#00ff88',
          background: 'rgba(0,0,0,0.9)',
          padding: '40px',
          borderRadius: '10px',
          border: '2px solid #00ff88'
        }}>
          <h2 style={{ fontSize: '36px', marginBottom: '20px' }}>PAUSED</h2>
          <button onClick={resumeGame} style={{
            padding: '15px 40px',
            fontSize: '24px',
            background: '#00ff88',
            border: 'none',
            borderRadius: '5px',
            cursor: 'pointer',
            color: '#000',
            fontWeight: 'bold',
            fontFamily: 'Courier New',
            marginRight: '10px'
          }}>RESUME</button>
          <button onClick={restartGame} style={{
            padding: '15px 40px',
            fontSize: '24px',
            background: '#ff0066',
            border: 'none',
            borderRadius: '5px',
            cursor: 'pointer',
            color: '#fff',
            fontWeight: 'bold',
            fontFamily: 'Courier New'
          }}>QUIT</button>
        </div>
      )}

      {gameState === 'gameover' && (
        <div style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          textAlign: 'center',
          color: '#ff0066',
          background: 'rgba(0,0,0,0.9)',
          padding: '40px',
          borderRadius: '10px',
          border: '2px solid #ff0066'
        }}>
          <h2 style={{ fontSize: '48px', marginBottom: '20px' }}>GAME OVER</h2>
          <p style={{ fontSize: '24px', marginBottom: '20px', color: '#00ff88' }}>Score: {score}</p>
          <p style={{ fontSize: '24px', marginBottom: '30px', color: '#00ff88' }}>Level: {level}</p>
          <button onClick={restartGame} style={{
            padding: '15px 40px',
            fontSize: '24px',
            background: '#00ff88',
            border: 'none',
            borderRadius: '5px',
            cursor: 'pointer',
            color: '#000',
            fontWeight: 'bold',
            fontFamily: 'Courier New'
          }}>RESTART</button>
        </div>
      )}

      {gameState === 'playing' && (
        <div style={{ marginTop: '20px' }}>
          <button onClick={pauseGame} style={{
            padding: '10px 30px',
            fontSize: '18px',
            background: '#ffaa00',
            border: 'none',
            borderRadius: '5px',
            cursor: 'pointer',
            color: '#000',
            fontWeight: 'bold',
            fontFamily: 'Courier New',
            marginRight: '10px'
          }}>PAUSE</button>
          <button onClick={restartGame} style={{
            padding: '10px 30px',
            fontSize: '18px',
            background: '#ff0066',
            border: 'none',
            borderRadius: '5px',
            cursor: 'pointer',
            color: '#fff',
            fontWeight: 'bold',
            fontFamily: 'Courier New'
          }}>RESTART</button>
        </div>
      )}
    </div>
  )
}
