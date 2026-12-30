# 数字之门 Number Gates

竖屏、单指操作的网页小游戏：数字增殖 + 自动跑酷射击 + 火力成长 + 割草闯关。玩家从一名弱小士兵开始，穿过增益门、选择路线、射击升级数字门，让部队与火力不断变强。

**English summary:** A portrait one-finger Three.js runner. Drag left/right, auto-run and auto-fire, pick number gates, break crates, clear hordes, and grow from one soldier into a merged army. Includes 12 campaign levels, an endless mode, a coin shop, and localStorage progress.

## 怎么玩

1. 在主菜单选择 **关卡模式** 或 **无尽模式**。
2. 部队会自动向前推进并向前射击。
3. 用一根手指左右滑动（电脑上也可拖动鼠标，或按方向键 / A D）改变横向位置。
4. 穿过数字门获得增益或承受减益；射击可升级的门能把负值打成正值。
5. 击破数字箱、躲避障碍和远程火力、在分岔路里做风险收益选择。
6. 兵力归零即失败。关卡模式击败终点城堡即胜利。
7. 战斗中可暂停、重开。首次进入关卡会显示简短教程。设置里可开关音效、音乐、振动，并选择画质。

### 操作

| 平台 | 操作 |
| --- | --- |
| 手机 | 左右滑动 |
| 电脑 | 鼠标拖动，或 `←` `→` / `A` `D` |

不需要瞄准，也不需要额外按钮。

### 核心机制

- **数字门**：`+N` 增加兵力，`×N` 按倍数增长，`-N` / `÷N` 削弱。前期加法更赚，后期乘法更赚。例如 10 人时 `+50` 优于 `×3`，50 人后 `×3` 反超。主路单门覆盖整条道路，贴边也不会漏选。
- **可射击门**：例如 `-10 → 0 → +10 → +50 → +100`。越早集火，抵达时奖励越高。
- **火力门**：攻击、射速、武器升级（散射 / 穿透 / 爆破）。
- **数字箱**：显示生命值，必须射爆才可能掉落士兵或武器。
- **分岔路**：例如左路白给兵力、中路先打硬仗再拿高倍门、右路拆箱解锁武器。
- **合成进化**：兵力达到阈值后自动合成重装 / 机甲 / 巨型单位，屏幕上不会挤满士兵。HUD 始终显示总战斗力。受伤会按战力回退并拆解高级单位。人群按体型排开，接战时双方会向前压上。
- **金色人形**：射击解救后可解锁角色。

### 模式

- **关卡模式**：12 个手工数据关卡，胜利获得星级与金币，解锁后续关卡。
- **无尽模式**：开局 8 人，按种子程序生成路段，难度随距离上升。乘法门只出现在开局，之后靠加法门成长，敌军和迷你首领跟着期望兵力加压。分数 = 距离 + 击破数，最高分写入 localStorage。金币进入同一商店。
- **商店**：用金币提升初始兵力、基础伤害、基础射速，并购买部分角色。选用角色会改变部队外观。

后期关卡会在倍率门之后安排更重的战斗，选错路线可能失败。进度、金币、星级、无尽最高分和静音设置都保存在浏览器 `localStorage`。

## 本地运行

本仓库**不会**自动部署到 GitHub Pages。请在本地运行：

```bash
npm install
npm run dev
```

浏览器打开终端里给出的本地地址（默认 `http://localhost:5173/`）。建议用手机竖屏或把窗口收成 9:16。

生产构建与预览：

```bash
npm run build
npm run preview
```

`vite` 使用根路径 `base: '/'`，`npm run dev` 与 `npm run preview` 都可以直接打开。

## 测试与检查

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

CI（`.github/workflows/ci.yml`）会在 `main` 推送和 Pull Request 上执行上述检查。

## 如何加关 / 调参

- 关卡数据：`src/logic/levels.ts`。每个关卡是一段 `events` 列表（门、敌军、箱子、分岔、Boss）。
- 无尽生成：`src/logic/endless.ts`。同一 seed 生成同一串路段。
- 手感与数值：`docs/design.md` 与 `src/game/config.ts`。
- 纯逻辑（门运算、射击升级、合成拆解、战斗结算、关卡解析、无尽生成）位于 `src/logic/`，由 Vitest 覆盖。

## 技术栈

Vite + TypeScript + Three.js。士兵、子弹、敌人使用 InstancedMesh 与对象池思路，低多边形玩具风几何，无外部付费资源。音效与背景音乐由 WebAudio 合成，可在设置里关闭。
