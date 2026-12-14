# dsh-plugin-rea

REA（Reverse Engineer Anything）逆向能力接入 dsh-go 手机 App：原生胶囊 / 状态条 / 面板快捷入口，加上完整的 `reverse-engineer-anything` 技能知识库，让 agent 按 REA 方法论分析原生二进制、APK、Flutter、JNI、固件与 JavaScript/Electron 目标。

![REA logo](assets/icon-192.png)

## 它做什么

- **原生界面**：输入框上方两枚胶囊（REA逆向APK / 识别是什么壳）、状态条、加号工具、一个「REA逆向作战台」面板，含 6 套安卓逆向 playbook。点击注入「加载技能 + 简短指令」，细节交给技能。
- **知识库**：随包携带上游 `reverse-engineer-anything` 技能（SKILL.md + 8 个 references），覆盖 Android、native artifacts、evidence workflows、JavaScript/Electron、runtime observation 等。
- **图标**：使用上游 REA 的官方 logo（`assets/icon-192.png`，MIT 授权，见署名）。

## 安装

```sh
dsh plugin --profile web add github:JioCNMoon/dsh-plugin-rea
```

安装后需在 dsh-go App 里安装随包的 `reverse-engineer-anything` 技能（见 `skills/`），胶囊即可按 REA 工作流工作。

## 关于 REA

分析能力属上游 [REA — Reverse Engineer Anything](https://github.com/morluto/rea)，本插件不携带其分析代码，只做 dsh-go 原生入口 + 技能知识库 + 图标引用。上游问题请提给上游仓库。

## 许可与署名

- 本插件代码：MIT License（见 `LICENSE`）。
- 图标与技能知识库来自上游 REA：MIT License，Copyright (c) 2026 morluto（全文见 `LICENSE-UPSTREAM-REA`）。
- 参考了第三方适配实现 czcdr/dsh-plugin-rea 的架构思路：MIT License，Copyright (c) 2026 czcdr（全文见 `LICENSE-UPSTREAM-ADAPTER`）。

---

# dsh-plugin-rea (English)

REA reverse-engineering for the dsh-go phone app: native capsules / status strip / panel shortcuts plus the full `reverse-engineer-anything` skill knowledge base, so the agent analyzes native binaries, APKs, Flutter, JNI, firmware, and JavaScript/Electron targets using REA methodology.

Install:

```sh
dsh plugin --profile web add github:JioCNMoon/dsh-plugin-rea
```

Analysis capability belongs to upstream [REA](https://github.com/morluto/rea). This plugin ships only native shortcuts, the skill knowledge base, and a reference to the upstream icon. Code is MIT; the icon and skill are MIT (c) 2026 morluto; architecture inspired by czcdr/dsh-plugin-rea (MIT (c) 2026 czcdr).
