# AutoLayout

> **Structure Meets Chance · 在结构中发现偶然**  
> 一款面向设计师与创意工作者的生成式海报与版式引擎。将瑞士网格、数学曲线、字体节奏、照片视觉避让与「基因锁抽卡」机制融合为一个本地优先的创作工作室。

---

## 核心特性

### 1. 基因锁「可控进化」（Lock & Mutate）
- 独立锁定 **5 大设计基因**：`骨架 (Structure)`、`配色 (Tone)`、`字体 (Typography)`、`图片 (Image)`、`文案 (Copy)`。
- 按 `Space` 或点击 **`AutoLAYOUT`** 按钮时，仅演化未锁定的维度，彻底告别盲抽丢失心仪配色或版式的痛点。

### 2. 多宫格联系表抽卡（`1×` / `4×` / `9×` Contact Sheet）+ 灵感收藏与杂交
- 顶栏一键切换单张精修（`1×`）、四宫格（`4×`）、九宫格（`9×`），一次抽卡同屏对比多组同基因变体。
- 底部 **Keep 灵感收藏条** 支持随手收藏满意版式、一键回溯，并支持 **「杂交 Remix」**（提取收藏卡的网格骨架，与当前配色和字体融合）。

### 3. 空间美学引擎
- **三种网格与结构模式**：`Orthogonal`（正交模数 + 递归黄金分割 BSP）、`Non-orthogonal`（非正交斜轴与磨砂内嵌画框）、`Math curve`（数学曲线、黄金圆弧、切线轨道与点阵肌理）。
- **Photo Guard 智能图片避让**：自动计算图片 6×6 视觉杂乱度与亮度热力图，优先把标题排布在画面最安静的区域，必要时自动补充极轻微的可读性护底。
- **原生中文竖排引擎（`Vertical CJK`）**：一键切换横排 / 竖排，针对中式、对联、日式书装等预设自动启用竖排右起排版与传统朱印落款。
- **Random Slice 切片 & 11 层独立图层控制**：支持将图片随机切分为错位条带，`Base / Zones / Lines / Nodes / Grid / Image / Title / Small / Graphics / Decor / Dash` 逐层开关。

### 4. 完整生产级工作流
- **72 套中英风格预设 + 自定义持久化**（40 套英文 + 32 套中文混合预设，支持 `Save as` / `Update`）。
- **本地商业字体导入**：通过浏览器 `FontFace API` 直接导入 `.ttf / .otf / .woff / .woff2` 字体用于预览与高分导出。
- **画布内直接编辑（`Unlock text`）**：8 控点蓝色虚线框支持点击改字、自由拖拽位移与左右调节换行宽度。
- **Campaign Kit 一键全尺寸延展**：保持相同 Seed、配色、字体与网格 DNA，同屏预览并批量导出 `3:4`、`9:16`、`1:1`、`16:9` 四套 2× 高清 PNG。
- **Seed 链接分享 & 矢量导出**：支持一键复制可复现当前版式的 URL Hash，支持导出 **2× PNG** 与 **SVG**。

### 5. 自定义图片池与文案
- **我的图库（My Images）**：图片面板支持一次上传多张本地图片，自动压缩、提取主色并保存在浏览器本地；抽卡时可选择「全部图库」或「仅我的图库」，让 `Space` 只从自己的素材里随机选图。
- **结构化文案面板（Copy · 文案内容）**：选择「自定义文案 Custom」后，可分别填写眉标 `Eyebrow`、主标题 `Headline`（支持多行）、副标题 `Support` 与诗意小字 `Poetry`；内容自动本地保存，刷新不丢，分享链接也会带上自定义文案。

---

## 快捷键

| 快捷键 | 功能 |
| :--- | :--- |
| `Space` | 触发 `AutoLAYOUT` 抽卡（遵循当前基因锁） |
| `S` | `Shake` 随机重组字体与节奏（保持网格结构） |
| `1` / `2` / `3` | 切换 `1×` 单画布 / `4×` 四宫格 / `9×` 九宫格 |
| `K` | `Keep` 收藏当前版式到灵感板 |
| `⌘Z` / `⇧⌘Z` | 撤销 / 重做抽卡历史 |
| `E` | 导出 2× 高清 PNG |

---

## 本地运行

```bash
npm install
npm run dev
```

生产构建：

```bash
npm run build
```

---

## 目录结构

```text
src/
├── components/
│   ├── TopToolbar.tsx        # 顶栏（1×/4×/9× 视图、画幅、解锁编辑、Share、Kit、Export）
│   ├── PosterCanvas.tsx      # 实时多层画布渲染器 + 可复用 PosterSurface + 内联编辑
│   ├── ContactSheetGrid.tsx  # 4× / 9× 联系表多抽网格
│   ├── SavedBoardTray.tsx    # 底部灵感板（Keep 收藏、回溯、基因杂交 Remix）
│   ├── SidebarInspector.tsx  # 右侧全参数面板（预设矩阵、基因锁、图层、字体、色盘）
│   ├── ImagePickerModal.tsx  # 内置艺术图库 + 本地图片上传与主色提取
│   └── CampaignKitModal.tsx  # 一键多尺寸自适应延展与批量导出
├── engine/
│   └── layoutEngine.ts       # BSP 递归网格、数学曲线、Photo Guard、竖排与防碰撞引擎
├── data/
│   └── presets.ts            # 72 套中英风格预设、字体目录与多套文案库
├── utils/
│   ├── artworks.ts           # 6 套离线程序化艺术底图生成
│   ├── color.ts              # 14 套画廊级色盘 + Canvas 主色提取算法
│   ├── saliency.ts           # 6×6 图像边缘密度与亮度显著性分析器
│   ├── fontLoader.ts         # 本地字体动态加载（FontFace API）
│   ├── shareLink.ts          # URL Hash Seed 编解码
│   ├── exporter.ts           # 2× 高清 PNG & SVG 导出器
│   └── prng.ts               # Mulberry32 确定性随机数生成器
└── types/
    └── autolayout.ts         # 完整 TypeScript 类型定义
```

---

## 灵感来源 / Credits

本项目的灵感与基础来自 [Juleeeke/autolayout](https://github.com/Juleeeke/autolayout) 的 AutoLayout 生成式版式引擎，原始概念、界面与代码版权归原作者所有。本仓库在其基础上增加了自定义图片池、结构化文案编辑等本地化改动。
