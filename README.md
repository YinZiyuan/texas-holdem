# Texas Hold'em Multiplayer Poker

Private room Texas Hold'em — no login required.

## 单人训练桌

浏览器里直接打，不用开服务器。无限注 6 人桌：你坐一个位置，另外五个位置是风格固定的训练对手（紧凶、松凶、岩石、跟注站，以及疯子或陷阱型）。筹码只用于训练。

```bash
cd client
npm install
npm run dev
```

打开 http://localhost:5173 ，在大厅点「训练桌」。

牌力、下注和对手决策都是纯函数。测试在 server 里：

```bash
cd server
npm install
npm test
```

## Quick Start

```bash
# Terminal 1 — backend
cd server && npm install && npm run dev

# Terminal 2 — frontend
cd client && npm install && npm run dev
```

Open http://localhost:5173 in two browser tabs to test multiplayer.

## Rules Supported
- No-Limit Texas Hold'em
- Custom starting chips, blinds, max players
- Automatic hand evaluation + winner detection
- Reconnection support

## Not in v1 (planned for later)
- User accounts / login
- Database persistence
- Virtual currency / leaderboards
- Observer mode
