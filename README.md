# BeatCraft — 专业离线桌面端鼓谱编辑器

一款专注架子鼓五线谱（Drum Notation）的轻量级离线桌面端打谱软件，基于 **Electron + React + TypeScript + SVG + Web Audio API** 构建。操作习惯贴近 MuseScore，去除了冗余配置，开箱即可高效写谱、试听与导出 A4 打印谱。

## 核心功能

### 1. MuseScore 风格制谱体验
- **音符输入模式 (`N`) / 选择模式 (`Esc`)**：鼠标悬停五线谱实时显示落点预览与鼓件名称，点击直接落笔；支持自动补全休止符与自动连符杠。
- **完整时值与节奏支持**：1/32、1/16、1/8、1/4、1/2、全音符，支持附点音符、三连音与休止符模式。
- **底部 12 件套鼓件面板**：支持「随五线谱线/间自动识别」与「锁定单个鼓件画笔」，包含吊镲、闭镲、开镲、叮叮镲、镲帽、高/中/落地通鼓、军鼓、边击、底鼓、踩镲脚，点击即试音。
- **双声部自动分干**：默认手部符干朝上、脚部（底鼓/踩镲脚）符干朝下，支持一键切换单声部。

### 2. 完整谱头、小节管理与进阶记号
- **所见即所得谱头编辑**：直接点击白纸谱面上的标题、副标题、作者与 BPM 即可修改，支持 `4/4`、`3/4`、`2/4`、`6/8`、`12/8`、`5/4`、`7/8`、`9/8` 等拍号。
- **常用打击乐技巧**：重音 `>`、鬼音 `()`、装饰音 `Flam`、开镲 `○`、闭镲 `+`、边击与镲帽。
- **小节与结构编辑**：插入/克隆/复制/粘贴/清空/删除小节、每行小节数（1–6）调整、60 步撤销/重做（`Ctrl+Z` / `Ctrl+Y`）。
- **反复与曲中变化**：反复小节线 `||:` / `:||`、一二房子、小节重复记号 `%`、段落标签（Intro / Verse / Chorus 等）、任意小节中途变速（BPM）与变拍号。

### 3. 实时鼓组试听与离线导出
- **纯本地 Web Audio 鼓组音源**：零外部采样依赖，纯离线运行；支持实时光标跟随、节拍器、50%–150% 变速练习、选区循环播放，自动遵循反复记号与中途变速。
- **工程文件与 PDF 导出**：原生 `.bcraft` 本地工程文件保存/打开 + 自动暂存防丢失；支持干净的 A4 排版 PDF 导出与直接打印。

---

## 快速开始

### 环境要求
- Node.js 18+

### 安装依赖
```bash
npm install
```

> **国内网络加速提示**：如果安装 Electron 二进制较慢，可使用国内镜像：
> ```powershell
> $env:ELECTRON_MIRROR='https://npmmirror.com/mirrors/electron/'
> npm install --registry=https://registry.npmmirror.com
> ```

### 启动运行
```bash
# 构建并启动 Electron 桌面端
npm run electron:start

# 或仅在浏览器中开发调试
npm run dev
```

Windows 用户在完成依赖安装与构建后，也可以直接双击根目录下的 `启动BeatCraft.bat` 快速打开桌面端。

---

## 常用快捷键（MuseScore 习惯）

| 快捷键 | 功能 |
| :--- | :--- |
| `N` | 切换音符输入模式 |
| `Esc` | 切换选择编辑模式 |
| `2` – `7` | 选择时值（`2` 1/32、`3` 1/16、`4` 1/8、`5` 1/4、`6` 1/2、`7` 全音符） |
| `.` | 切换附点音符 |
| `0` | 插入休止符 / 切换休止模式 |
| `←` / `→` | 移动蓝色音符输入光标 |
| `C` `H` `O` `R` `E` `T` `Y` `S` `X` `F` `B` `P` | 在光标处直接填入对应鼓件（吊镲/闭镲/开镲/叮叮/镲帽/高通/中通/军鼓/边击/地通/底鼓/踩镲脚） |
| `Delete` / `Backspace` / 右键 | 删除选中音符或光标处音符 |
| `Space` | 播放 / 停止试听 |
| `Ctrl+Z` / `Ctrl+Y` | 撤销 / 重做 |
| `Ctrl+S` / `Ctrl+O` / `Ctrl+N` / `Ctrl+P` | 保存 / 打开 / 新建 / 打印 |

---

## 项目结构

```text
beatcraft/
├── electron/
│   ├── main.cjs              # Electron 主进程、菜单栏、本地文件与 A4 PDF 导出 IPC
│   └── preload.cjs           # 安全暴露 electronAPI 给渲染进程
├── src/
│   ├── audio/
│   │   ├── drumSynth.ts      # 纯 Web Audio API 鼓组与节拍器合成器
│   │   └── playbackEngine.ts # 精确节奏调度、反复展开、循环与变速回放引擎
│   ├── components/
│   │   ├── MeasureSvg.tsx    # 五线谱 SVG 排版引擎（符头/符干/连符杠/休止符/技巧/悬停预览）
│   │   ├── ScoreSheet.tsx    # A4 谱面与可内联编辑的谱头
│   │   ├── TopToolbar.tsx    # 顶部文件、回放与 MuseScore 风格音符输入工具栏
│   │   ├── DrumPalette.tsx   # 底部 12 件套鼓件输入面板
│   │   └── InspectorPanel.tsx# 右侧小节、反复、中途变速与排版属性面板
│   ├── constants/drumKit.ts  # PAS 标准鼓谱五线谱位与时值定义
│   ├── types/score.ts        # 鼓谱核心数据结构类型定义
│   ├── utils/
│   │   ├── rhythm.ts         # 节拍网格、自动休止符拆解、连符杠分组与反复播放顺序
│   │   └── defaultScore.ts   # 初始示例鼓谱与空白鼓谱工厂
│   ├── styles/app.css        # 界面样式与 @media print A4 打印样式
│   └── App.tsx               # 主应用状态、撤销/重做历史与全局快捷键
├── 启动BeatCraft.bat          # Windows 一键启动脚本
├── package.json
└── vite.config.ts
```
