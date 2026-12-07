# Framegen 补帧 · 中文增强版

网页视频实时补帧的浏览器扩展（Chrome / Edge，Manifest V3 + WebGPU）。

---

## ⚠️ 来源声明（重要）

本项目是**衍生修改版，不是原创**，代码来自以下开源项目：

| 组成部分 | 来源 | 许可 |
|---|---|---|
| 扩展本体 | [MONZikWasTaken/Framegen](https://github.com/MONZikWasTaken/Framegen) | MIT（见 [LICENSE](LICENSE)） |
| 补帧引擎 | [FlyHigh engine](https://github.com/getflyhigh/flyhigh-engine) | 随上游分发 |
| 神经网络权重 | 随上游引擎分发 | 非商用，见 [engine/WEIGHTS_LICENSE.md](engine/WEIGHTS_LICENSE.md) |

- 原扩展作者：**Monzik Allen**（MIT License, Copyright (c) 2026）
- 引擎作者：**getflyhigh**
- 本仓库仅在上游基础上做了中文界面与本 README 所列的改动。

**请勿将本项目当作原创作品分发**；二次分发时请同样保留上述来源与许可证。

---

## 安装

### 方式一：从 Releases 下载（推荐）

1. 打开本仓库的 **Releases** 页面
2. 下载最新版压缩包 `framegen-extension-v*.zip`
3. 解压到任意文件夹（**不要**直接在压缩包里加载）
4. 浏览器地址栏输入 `chrome://extensions`
5. 打开右上角的 **开发者模式**
6. 点 **加载已解压的扩展程序**，选中解压出来的 `framegen-extension` 文件夹
7. 打开任意视频页面，视频左侧会出现 Framegen 悬浮按钮

### 方式二：直接加载源码

与方式一相同，选择本仓库根目录即可。

---

## 使用

- 视频左侧的 **FG** 按钮：开启 / 关闭补帧
- **齿轮** 按钮：打开设置面板（画质、模型、输出帧率等）
- 悬浮按钮跟随鼠标：鼠标移到视频上才显示，可在设置中关闭
- **自动开始**：视频播放时自动开启补帧（延迟 5 秒，先探测真实帧率，避免把低帧率预告片当成正片）

---

## 界面预览

**播放器面板** —— 视频左侧的悬浮控件，鼠标移到视频上时显示

<img src="docs/panel.png" width="330" alt="播放器悬浮面板">

**高级设置页** —— 画质、模型、输出帧率与各项开关

![高级设置页](docs/settings.png)

---

## 与原版的差异

**界面**
- 完整简体中文界面
- GitHub 图标链接指向本仓库

**功能**
- 画质档位增加 **极限 · 1440p**
- **补帧分辨率不超过视频源**：1080p 的片源即使选 1440p，也按 1080p 补帧
- 模型可选：
  - **FlyHigh 0.8 · 最新**（上游 0.8.2 引擎，每帧更省 GPU）
  - **FlyHigh · 新**（0.5.1 引擎）
  - **v7 small**（轻量 WebGPU 模型）
- 移除 v6 旧模型
- 播放条（进度条）可关闭

**性能**
- 样式写入去重（读回内联值再比较，避免无谓重排）
- 状态刷新节流
- 视频样式读取缓存

---

## 目录结构

```
framegen-extension/
├── manifest.json          扩展清单（MV3）
├── content.js             内容脚本主体
├── background.js          服务工作线程
├── options.html/.js/.css  设置页
├── popup.html/.js/.css    工具栏弹窗
├── profile-store.js       配置档案存储
├── cadence.js             输出节奏控制
├── fh/                    FlyHigh 管线适配层
├── engine/                0.5.1 补帧引擎
│   └── flyhigh2/          0.8.2 补帧引擎
├── rt/                    神经网络推理运行时
├── assets/                模型权重
└── icons/                 图标
```

---

## 许可证

- 扩展代码：[MIT](LICENSE)（Copyright (c) 2026 Monzik Allen，来自上游）
- 模型权重：非商用条款，见 [engine/WEIGHTS_LICENSE.md](engine/WEIGHTS_LICENSE.md)
