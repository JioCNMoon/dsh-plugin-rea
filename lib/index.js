// REA 安卓逆向作战台 —— 把 morluto/rea 完整移植进 DSH。
// 真正的知识库是 reverse-engineer-anything 技能（SKILL.md + 8 个 references）。
// 本插件只做原生快捷入口：点击后让 DSH 加载该技能，再按技能工作流分析。
// 注意：agent 通过 MCP 调用 REA，工具名用下划线；CLI 命令才是连字符。
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
export const name = 'local-rea-android'

const DSH = process.env.DSH_HOME || join(homedir(), '.dsh')
const SKILL = join(DSH, 'skills', 'reverse-engineer-anything', 'SKILL.md')
const CONN = 'reverse-engineer-anything 技能的 references/connection-and-recovery.md'

// 每段 playbook 的兜底：MCP 没连上时先诊断或走 rea CLI 回退。
const FALLBACK = `若 REA MCP 工具不可用，先按 ${CONN} 诊断连接；本机可走 rea CLI（rea-env.sh）回退。`
const pickTarget = (scope) => (scope && (scope.draft || scope.clipboard) || '').trim()

// 面板状态按 sessionId 隔离，避免多会话串状态。
const panelStates = new Map()
const stateFor = (scope) => {
  const key = (scope && scope.sessionId) || '_'
  if (!panelStates.has(key)) panelStates.set(key, { pb: '', view: '' })
  return panelStates.get(key)
}

// 6 套安卓逆向 playbook。工具名一律用 MCP 下划线形式。
const PLAYBOOKS = {
  static: {
    label: 'APK 静态分析',
    prompt: `加载 reverse-engineer-anything 技能，按安卓静态分析流程用 rea 分析目标 APK：inspect_android_package 入口，再 search_android_classes → inspect_android_class → inspect_android_method → trace_android_references；有 JNI 走 inspect_android_jni_bindings，Flutter 走 identify_flutter_build / inspect_dart_aot。目标用用户给的 APK 绝对路径。${FALLBACK}`,
  },
  flutter: {
    label: 'Flutter 识别',
    prompt: `加载 reverse-engineer-anything 技能，按技能里 android-applications 参考用 rea 识别目标 Flutter APK：identify_flutter_build 拿快照哈希/ABI/引擎构建号，inspect_dart_aot 解析快照头与字符串池，版本哈希对照 reFlutter 定位 Dart SDK。${FALLBACK}`,
  },
  jni: {
    label: 'JNI 绑定',
    prompt: `加载 reverse-engineer-anything 技能，用 rea 的 inspect_android_jni_bindings 把 DEX native 声明与 so 里的实现配对：传类/方法身份、descriptor、ABI，优先 detail:"summary"，保留 slot/relocation 出处与覆盖度。${FALLBACK}`,
  },
  obfusc: {
    label: 'R8/ProGuard 还原',
    prompt: `加载 reverse-engineer-anything 技能，用 rea 对混淆 APK 做符号还原：inspect_android_class / inspect_android_method 传 mapping.txt 绝对路径，detail:"summary" 取归一化符号，区分 mapped/ambiguous/unmapped，并提醒 rea 不校验 mapping 归属。${FALLBACK}`,
  },
  device: {
    label: 'ADB 设备分析',
    prompt: `加载 reverse-engineer-anything 技能，按技能里 android-applications / connection-and-recovery 参考用 rea 做设备分析：设备身份 → 找并获取 App(easy-get) → 设备状态与文件 → 动态分析。apktool/adb 是 host CLI，非 REA provider；会改设备状态的操作先说明。${FALLBACK}`,
  },
  crack: {
    label: '破解/会员校验定位',
    prompt: `加载 reverse-engineer-anything 技能，用 rea 定位目标 APK 的会员/授权校验点：search_android_classes 找 isVip/isMember/Vip 等，inspect_android_method 反编译，trace_android_references 追调用，JNI 走 inspect_android_jni_bindings，Flutter 走 identify_flutter_build。先判断本地校验还是服务端判定，给出可验证结论。${FALLBACK}`,
  },
}

const DOWNLOAD_HINT = '目标 APK 在 /sdcard/Download（手机内部存储下载目录）；先列目录找 .apk 文件，再用绝对路径分析。'
const READINESS = () => {
  const skillOk = existsSync(SKILL)
  // jadx 是本插件此前 setup 落地的提供者；两处常见路径都认。
  const jadxOk = existsSync(join(DSH, 'rea-providers', 'jadx-headless-mcp-0.7.1-all.jar')) ||
                 existsSync('/root/workspace/rea-providers/jadx-headless-mcp-0.7.1-all.jar')
  // MCP 注册：profile 的 cordis.patch.yml 里出现 serverName: rea 才算连上。
  let mcpOk = false
  try {
    const patch = join(DSH, 'profiles', 'web', 'cordis.patch.yml')
    mcpOk = existsSync(patch) && /serverName:\s*rea\b/.test(readFileSync(patch, 'utf8'))
  } catch { mcpOk = false }
  return { skillOk, jadxOk, mcpOk }
}

function viewTree(state, caps) {
  const zh = !String(caps && caps.locale).startsWith('en')
  const pb = state && state.pb
  if (pb && PLAYBOOKS[pb]) {
    return {
      v: 2,
      type: 'stack',
      title: PLAYBOOKS[pb].label,
      children: [
        { type: 'text', text: PLAYBOOKS[pb].prompt, style: { size: 'caption' } },
        { type: 'actions', items: [
          { label: zh ? '注入' : 'Insert', action: 'pb-insert' },
          { label: zh ? '复制' : 'Copy', action: 'pb-copy' },
          { label: zh ? '下载目录' : 'Downloads', action: 'pb-downloads' },
          { label: zh ? '返回' : 'Back', action: 'pb-back' },
        ] },
      ],
    }
  }
  if (state && state.view === 'tools') {
    return {
      v: 2,
      type: 'stack',
      title: zh ? 'rea 安卓工具集' : 'rea Android tools',
      children: [
        { type: 'list', items: [
          { title: 'inspect_android_package', subtitle: zh ? 'APK 身份/清单/覆盖度，入口必做' : 'APK identity & manifest' },
          { title: 'search_android_classes', subtitle: zh ? '按名字找候选类' : 'Find candidate classes' },
          { title: 'inspect_android_class / inspect_android_method', subtitle: zh ? '看成员 / 反编译方法' : 'Members / decompile' },
          { title: 'trace_android_references', subtitle: zh ? '查静态引用来源' : 'Incoming references' },
          { title: 'inspect_android_jni_bindings', subtitle: zh ? 'JNI 原生绑定配对' : 'JNI bindings' },
          { title: 'identify_flutter_build / inspect_dart_aot', subtitle: zh ? 'Flutter 构建与 Dart AOT' : 'Flutter / Dart AOT' },
          { title: 'apktool 资源解码（host CLI，非 provider）', subtitle: zh ? '资源解码 / 二进制成员' : 'Resources / binaries' },
          { title: 'adb 设备分析（host CLI）', subtitle: zh ? '设备状态与动态分析' : 'Device & dynamic' },
        ] },
        { type: 'callout', text: zh ? `工具细节见 reverse-engineer-anything 技能；MCP 未连时按 ${CONN} 诊断或走 rea CLI。工具名用下划线，CLI 命令用连字符。` : `See the reverse-engineer-anything skill; MCP tools use underscores, CLI commands use hyphens.`, tone: 'info' },
        { type: 'actions', items: [{ label: zh ? '返回' : 'Back', action: 'pb-back' }] },
      ],
    }
  }
  const r = READINESS()
  const ready = r.skillOk && r.jadxOk && r.mcpOk
  const readyText = ready
    ? (zh ? '全部就绪：skill + jadx + REA MCP 已连接。' : 'All ready: skill + jadx + REA MCP connected.')
    : (zh
        ? `部分就绪：skill ${r.skillOk ? '✓' : '✗'} · jadx ${r.jadxOk ? '✓' : '✗'} · MCP ${r.mcpOk ? '✓' : '✗'}。首次使用请先跑 rea doctor、按提示注册 MCP，并重启 DSH 客户端。`
        : `Partial: skill ${r.skillOk ? '✓' : '✗'} · jadx ${r.jadxOk ? '✓' : '✗'} · MCP ${r.mcpOk ? '✓' : '✗'}. Run rea doctor, register MCP, and restart DSH first.`)
  return {
    v: 2,
    type: 'stack',
    title: zh ? 'REA 安卓逆向作战台' : 'REA Android RE Hub',
    children: [
      { type: 'callout', text: readyText, tone: ready ? 'good' : 'warn' },
      { type: 'list', items: Object.entries(PLAYBOOKS).map(([id, b]) => ({ title: b.label, action: 'open-pb', value: id, icon: 'code' })) },
      { type: 'actions', items: [
        { label: zh ? '工具清单' : 'Tool list', action: 'show-tools' },
        { label: zh ? '选下载目录 APK' : 'Pick APK', action: 'pick-apk' },
        { label: zh ? '连接检查' : 'Doctor', action: 'doctor' },
      ] },
    ],
  }
}

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    const zh = (e) => !String(e && e.locale).startsWith('en')
    const withTarget = (base, scope) => {
      const t = pickTarget(scope)
      return t ? `${base}\n目标：${t}` : base
    }

    // 胶囊 / 加号工具：注入简短指令，细节交给技能；统一 draft||clipboard。
    ctx.dshGo.on('rea-analyze', (scope, event) => ({
      insert: withTarget(`加载 reverse-engineer-anything 技能，按安卓工作流用 rea 完整逆向这个 APK：入口 inspect_android_package，识别 DEX/Flutter/JNI 类型后走对应工具链，可疑点先判本地还是服务端，静态观察不等于运行事实。${FALLBACK}`, scope),
      toast: zh(event) ? '已加载 rea 完整工作流' : 'REA workflow inserted',
    }))
    ctx.dshGo.on('rea-triage', (scope, event) => ({
      insert: withTarget(`加载 reverse-engineer-anything 技能，用 rea 快速判断这个 APK 的类型与壳/引擎：inspect_android_package 看清单与 lib/ 下的 libflutter.so/libapp.so/Dart magic，给出识别结论和证据，不执行 APK。${FALLBACK}`, scope),
      toast: zh(event) ? '已加载类型识别流程' : 'Triage inserted',
    }))
    ctx.dshGo.on('apk-static', (scope, event) => ({
      insert: withTarget(PLAYBOOKS.static.prompt, scope),
      toast: zh(event) ? '已加载静态分析流程' : 'Static inserted',
    }))
    ctx.dshGo.on('flutter-id', (scope, event) => ({
      insert: withTarget(PLAYBOOKS.flutter.prompt, scope),
      toast: zh(event) ? '已加载 Flutter 识别流程' : 'Flutter inserted',
    }))

    // 状态条：真实探测 skill / jadx / MCP 注册，按结果给 tone。
    ctx.dshGo.strip('rea-status', (scope, emit, caps) => {
      const tick = () => {
        const r = READINESS()
        const ready = r.skillOk && r.jadxOk && r.mcpOk
        const text = ready
          ? (caps.locale.startsWith('en') ? 'REA ready' : 'REA逆向就绪')
          : (caps.locale.startsWith('en') ? 'REA partial' : 'REA逆向待配置')
        emit({ text, icon: 'bug', tone: ready ? 'good' : 'warn' })
      }
      tick()
      const timer = setInterval(tick, 30_000)
      return () => clearInterval(timer)
    })

    ctx.dshGo.panel('rea-hub', {
      view: (scope, caps) => viewTree(stateFor(scope), caps),
      data: (scope, emit) => {
        const s = stateFor(scope)
        emit({ pb: s.pb, view: s.view })
        return () => {}
      },
      actions: {
        'show-tools': (scope) => { const s = stateFor(scope); s.view = 'tools'; s.pb = ''; return { refresh: true } },
        'open-pb': (scope, event) => { const s = stateFor(scope); s.pb = (event && event.value) || ''; s.view = ''; return { refresh: true } },
        'pb-back': (scope) => { const s = stateFor(scope); s.pb = ''; s.view = ''; return { refresh: true } },
        // 修复：与其余入口一致，用 draft||clipboard。
        'pb-insert': (scope) => ({ insert: withTarget(PLAYBOOKS[stateFor(scope).pb] ? PLAYBOOKS[stateFor(scope).pb].prompt : '', scope), toast: '已注入流程' }),
        'pb-copy': (scope) => ({ copy: PLAYBOOKS[stateFor(scope).pb] ? PLAYBOOKS[stateFor(scope).pb].prompt : '', toast: '已复制' }),
        // 新增：手机下载目录里挑 APK。
        'pick-apk': (scope, event) => ({
          insert: withTarget(DOWNLOAD_HINT, scope),
          toast: zh(event) ? '已注入下载目录提示' : 'Downloads hint inserted',
        }),
        // 修复：jadx 是 provider；apktool/adb 是 host CLI，分开说。
        doctor: (scope, event) => ({
          insert: `加载 reverse-engineer-anything 技能，按 ${CONN} 做连接自检：① 用 rea doctor（可加 --provider jadx）检查 jadx provider 配置；② apktool / adb 是 host CLI，不在 rea provider 列表里，单独用 rea inspect-apktool-client / inspect-adb-client 检查；③ 若 MCP 未注册，按技能说明注册 mcp__rea__* 并在注册后重启 DSH 客户端；④ 列出缺失项与补法，不要自动安装无关软件。`,
          toast: zh(event) ? '已加载连接检查' : 'Doctor inserted',
        }),
      },
    })
  })
}
