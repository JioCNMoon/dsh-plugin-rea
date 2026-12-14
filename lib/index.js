// REA 安卓逆向作战台 —— 把 morluto/rea 完整移植进 DSH。
// 真正的知识库是 /root/.dsh/skills/reverse-engineer-anything（SKILL.md + 8 个 references）。
// 本插件只做原生快捷入口：点击后让 DSH 加载 rea skill，再按 skill 工作流分析。
export const name = 'local-rea-android'

// 面板状态（进程内，切换后 refresh 重取视图）
const uiState = { pb: '', view: '' }

// 6 套安卓逆向 playbook：标题 + 一句注入指令（细节交给 rea skill）
const PLAYBOOKS = {
  static: {
    label: 'APK 静态分析',
    prompt: '加载 reverse-engineer-anything 技能，按安卓静态分析流程用 rea 分析目标 APK：inspect_android_package 入口，再 search_android_classes → inspect_android_class/method → trace_android_references；有 JNI 走 JNI 绑定，Flutter 走 Dart AOT。目标用用户给的 APK 绝对路径。',
  },
  flutter: {
    label: 'Flutter 识别',
    prompt: '加载 reverse-engineer-anything 技能，按 docs/guides/android/flutter-analysis.md 用 rea 识别目标 Flutter APK：identify-flutter-build 拿快照哈希/ABI/引擎构建号，inspect-dart-aot 解析快照头与字符串池，版本哈希对照 reFlutter 定位 Dart SDK。',
  },
  jni: {
    label: 'JNI 绑定',
    prompt: '加载 reverse-engineer-anything 技能，用 rea 的 inspect_android_jni_bindings 把 DEX native 声明与 so 里的实现配对：传类/方法身份、descriptor、ABI，优先 detail:"summary"，保留 slot/relocation 出处与覆盖度。',
  },
  obfusc: {
    label: 'R8/ProGuard 还原',
    prompt: '加载 reverse-engineer-anything 技能，用 rea 对混淆 APK 做符号还原：inspect_android_class/method 传 mapping.txt 绝对路径，detail:"summary" 取归一化符号，区分 mapped/ambiguous/unmapped，并提醒 rea 不校验 mapping 归属。',
  },
  device: {
    label: 'ADB 设备分析',
    prompt: '加载 reverse-engineer-anything 技能，按 docs/guides/android/adb-device-analysis.md 用 rea 做设备分析：设备身份 → 找并获取 App(easy-get) → 设备状态与文件 → 动态分析。会改设备状态的操作先说明。',
  },
  crack: {
    label: '破解/会员校验定位',
    prompt: '加载 reverse-engineer-anything 技能，用 rea 定位目标 APK 的会员/授权校验点：search_android_classes 找 isVip/isMember/Vip 等，inspect_android_method 反编译，trace_android_references 追调用，JNI 走绑定工具，Flutter 走 Dart AOT。先判断本地校验还是服务端判定，给出可验证结论。',
  },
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
          { title: 'inspect_android_class / method', subtitle: zh ? '看成员 / 反编译方法' : 'Members / decompile' },
          { title: 'trace_android_references', subtitle: zh ? '查静态引用来源' : 'Incoming references' },
          { title: 'inspect_android_jni_bindings', subtitle: zh ? 'JNI 原生绑定配对' : 'JNI bindings' },
          { title: 'identify_flutter_build / inspect_dart_aot', subtitle: zh ? 'Flutter 构建与 Dart AOT' : 'Flutter / Dart AOT' },
          { title: 'apktool 资源解码 / open_binary', subtitle: zh ? '资源与二进制成员' : 'Resources & binaries' },
          { title: 'adb 设备分析', subtitle: zh ? '设备状态与动态分析' : 'Device & dynamic' },
        ] },
        { type: 'callout', text: zh ? '工具细节见已安装的 reverse-engineer-anything 技能；无 MCP 时走 rea CLI。' : 'See the installed reverse-engineer-anything skill; CLI fallback when no MCP.', tone: 'info' },
        { type: 'actions', items: [{ label: zh ? '返回' : 'Back', action: 'pb-back' }] },
      ],
    }
  }
  return {
    v: 2,
    type: 'stack',
    title: zh ? 'REA 安卓逆向作战台' : 'REA Android RE Hub',
    children: [
      { type: 'callout', text: zh ? '已完整移植 rea：知识库 skill + 原生快捷入口。给目标 APK 绝对路径即可开工。' : 'REA fully ported: skill knowledge base + native shortcuts.', tone: 'good' },
      { type: 'list', items: Object.entries(PLAYBOOKS).map(([id, b]) => ({ title: b.label, action: 'open-pb', value: id, icon: 'code' })) },
      { type: 'actions', items: [
        { label: zh ? '工具清单' : 'Tool list', action: 'show-tools' },
        { label: zh ? '连接检查' : 'Doctor', action: 'doctor' },
      ] },
    ],
  }
}

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    const zh = (e) => !String(e && e.locale).startsWith('en')
    const withTarget = (base, input) => (input || '').trim() ? `${base}\n目标：${input.trim()}` : base

    // 胶囊：加载 rea skill + 对应工作流（简短，细节交给 skill）
    ctx.dshGo.on('rea-analyze', (scope, event) => ({
      insert: withTarget('加载 reverse-engineer-anything 技能，按安卓工作流用 rea 完整逆向这个 APK：入口 inspect_android_package，识别 DEX/Flutter/JNI 类型后走对应工具链，可疑点先判本地还是服务端，静态观察不等于运行事实。', scope.draft || scope.clipboard || ''),
      toast: zh(event) ? '已加载 rea 完整工作流' : 'REA workflow inserted',
    }))
    ctx.dshGo.on('rea-triage', (scope, event) => ({
      insert: withTarget('加载 reverse-engineer-anything 技能，用 rea 快速判断这个 APK 的类型与壳/引擎：inspect_android_package 看清单与 lib/ 下的 libflutter.so/libapp.so/Dart magic，给出识别结论和证据，不执行 APK。', scope.draft || scope.clipboard || ''),
      toast: zh(event) ? '已加载类型识别流程' : 'Triage inserted',
    }))

    // 加号工具
    ctx.dshGo.on('apk-static', (scope, event) => ({
      insert: withTarget(PLAYBOOKS.static.prompt, scope.draft || scope.clipboard || ''),
      toast: zh(event) ? '已加载静态分析流程' : 'Static inserted',
    }))
    ctx.dshGo.on('flutter-id', (scope, event) => ({
      insert: withTarget(PLAYBOOKS.flutter.prompt, scope.draft || scope.clipboard || ''),
      toast: zh(event) ? '已加载 Flutter 识别流程' : 'Flutter inserted',
    }))

    // 状态条：点开面板
    ctx.dshGo.strip('rea-status', (scope, emit, caps) => {
      emit({ text: caps.locale.startsWith('en') ? 'REA RE' : 'REA逆向就绪', icon: 'bug', tone: 'info' })
      return () => {}
    })

    ctx.dshGo.panel('rea-hub', {
      view: (scope, caps) => viewTree(uiState, caps),
      data: (scope, emit) => { emit({ pb: uiState.pb, view: uiState.view }); return () => {} },
      actions: {
        'show-tools': () => { uiState.view = 'tools'; uiState.pb = ''; return { refresh: true } },
        'open-pb': (scope, event) => { uiState.pb = (event && event.value) || ''; uiState.view = ''; return { refresh: true } },
        'pb-back': () => { uiState.pb = ''; uiState.view = ''; return { refresh: true } },
        'pb-insert': (scope) => ({ insert: withTarget(PLAYBOOKS[uiState.pb] ? PLAYBOOKS[uiState.pb].prompt : '', scope.clipboard || ''), toast: '已注入流程' }),
        'pb-copy': () => ({ copy: PLAYBOOKS[uiState.pb] ? PLAYBOOKS[uiState.pb].prompt : '', toast: '已复制' }),
        doctor: (scope, event) => ({
          insert: '加载 reverse-engineer-anything 技能，先按 connection-and-recovery.md 用 rea doctor 检查安卓逆向提供者（jadx/apktool/adb）的配置状态，列出缺失项与补法；不要自动安装无关软件。',
          toast: zh(event) ? '已加载连接检查' : 'Doctor inserted',
        }),
      },
    })
  })
}
