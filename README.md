# Texas Hold'em Multiplayer Poker

Private room Texas Hold'em — no login required.

## 单人训练桌

无限注 6 人桌：你坐一个位置，另外五个位置是风格固定的训练对手（紧凶、松凶、岩石、跟注站，以及疯子或陷阱型）。筹码只用于训练。

每个对手有一条自己的 agent 会话，运行时和模型写在 `server/training-brains.json`。印象计数（VPIP、PFR、面对持续下注的弃牌率）仍留在浏览器里，连同公开行动一起交给大脑。每手结束后，公开行动会追加到 `server/data/brains/`，下一手决策会读最近的记录。底牌只把自己的放进提示。会话开在空目录里，并尽量沿用运行时自己的权限确认，避免自动放行工具。

服务器没开、运行时没安装，或大脑没有给出合法动作时，这一席退回原来的规则。

```bash
# 终端 1
cd server && npm install && npm run dev

# 终端 2
cd client && npm install && npm run dev
```

打开 http://localhost:5173 ，在大厅点「训练桌」。环境变量 `TRAINING_RUNTIME`、`TRAINING_MODEL` 会盖过配置文件里每一个座位。`@botiverse/oar` 声明需要 Node 24；更低版本如果打不开会话，该座位会退回规则。

牌力和规则决策的测试在 server 里：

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
