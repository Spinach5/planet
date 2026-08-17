# AGENTS.md — Planet 项目说明书

> **给 AI 代理的快速上手指南**：5 分钟读懂项目是什么、怎么跑、代码怎么组织、有哪些约定和常见任务。

---

## ⚠️ 最重要的一条约定

**本项目使用 Expo SDK 56，API 变化频繁。写任何涉及 Expo / expo-\* / expo-router 的代码前，必须先查阅对应版本的官方文档：**

- https://docs.expo.dev/versions/v56.0.0/
- expo-router 文档：https://docs.expo.dev/router/introduction/

不要凭 Expo 旧版本经验或记忆写代码。

---

## 目录

- [项目简介](#项目简介)
- [技术栈](#技术栈)
- [快速开始](#快速开始)
- [目录结构](#目录结构)
- [架构与核心模块](#架构与核心模块)
- [关键数据流](#关键数据流)
- [环境变量](#环境变量)
- [外部服务与 API](#外部服务与-api)
- [主题系统与平台适配](#主题系统与平台适配)
- [代码规范与约定](#代码规范与约定)
- [常见任务](#常见任务)
- [注意事项与待补充](#注意事项与待补充)

---

## 项目简介

**Planet（星球校园助手）** 是一款面向 **湖北工业大学（HBUT）** 学生的跨平台校园生活 App，由早期的 Taro 小程序重写而来。核心能力：

- 对接 HBUT 教务系统（`jwxt.hbut.edu.cn`），提供课表、成绩、考试安排、空教室、培养计划、通知等查询；
- 对接自有后端（`spinach.cc.cd`），提供二手书交易、社团、聊天、教材查询等社交功能；
- 内置电子木鱼、天气、美食、Gitee 开源项目展示等趣味/资讯模块；
- 自研 **Android 应用内 OTA 更新**（基于 Gitee Releases，含下载校验、签名一致性校验）。

运行目标：**Android、iOS、Web** 三端（Web 为静态导出）。主战场是 Android。

---

## 技术栈

| 类别       | 技术                                                 | 版本               |
| ---------- | ---------------------------------------------------- | ------------------ |
| 运行时     | React Native                                         | 0.85.3             |
| UI 框架    | React                                                | 19.2.3             |
| 开发工具链 | Expo SDK                                             | ~56                |
| 路由       | expo-router（文件路由）                              | ~56.2              |
| 语言       | TypeScript（strict）                                 | ~6.0               |
| UI 组件库  | react-native-paper（MD3）                            | 5.15               |
| 图标       | @expo/vector-icons                                   | 15                 |
| 动画/手势  | react-native-reanimated / gesture-handler / worklets | 4.3.1 / 2.31 / 0.8 |
| 导航底层   | react-native-screens / safe-area-context             | 4.25 / 5.7         |
| HTTP       | axios                                                | 1.18               |
| 加密       | jsencrypt（RSA）、crypto-js                          | —                  |
| 本地存储   | @react-native-async-storage/async-storage            | 2.2                |
| Cookie     | @react-native-cookies/cookies（已 patch）            | 6.2.1              |
| 解压       | fflate                                               | 0.8                |
| JWT        | jwt-decode                                           | 4.0                |
| 原生模块   | 本地自定义模块 `expo-signature-info`                 | file:              |

**包管理器**：Yarn（仓库同时存在 `yarn.lock` 与 `package-lock.json`，但项目约定以 Yarn 为准，见 [`.yarnrc.yml`](file:///home/zqw/biancheng/Project/planet/.yarnrc.yml)）。使用 `yarn add` / `yarn remove`，不要用 npm。

---

## 快速开始

### 环境要求

- Node.js >= 18
- Yarn
- Android：Android Studio / 模拟器；iOS：Xcode（仅 macOS）；Web：浏览器

### 常用命令

```bash
yarn install        # 安装依赖（postinstall 会自动执行 patch-package）
yarn start          # 启动 Expo dev server（expo start）
yarn android        # Android 模拟器/真机（expo run:android）
yarn ios            # iOS 模拟器（expo run:ios）
yarn web            # Web（expo start --web）
yarn lint           # ESLint（expo lint）
yarn build          # 生成原生工程（npx expo prebuild --clean）
yarn reset-project  # 清空示例代码，重建 src/app
```

启动 dev server 后：扫二维码（Expo Go）、按 `a` 运行 Android、按 `i` 运行 iOS、按 `w` 运行 Web。

> 注意：`yarn android` / `yarn ios` 是 `expo run:*`，会编译原生工程，依赖已生成的 `android/` / `ios/` 目录（被 gitignore，首次需 `yarn build` 或 `prebuild`）。

### 构建 / 发布

使用 **EAS Build**（配置见 [`eas.json`](file:///home/zqw/biancheng/Project/planet/eas.json)）：

- `preview`：生成 APK（`buildType: apk`）
- `production`：生成 app-bundle（`buildType: app-bundle`）

生产包通过 **Gitee Releases** 分发，App 内自研 OTA 更新会自动检查并安装（见[关键数据流](#关键数据流)）。

---

## 目录结构

```
planet/
├── src/                        # 全部业务源码
│   ├── app/                    # 页面路由（expo-router 文件路由）
│   │   ├── _layout.tsx         #   根布局：Theme/Paper/Toast Provider + Stack
│   │   ├── (tabs)/             #   底部 Tab（index 首页 / course 课表 / user 我的）
│   │   └── *.tsx               #   其余 Stack 页面（login、exam、books、club、chat 等）
│   ├── components/             # 可复用组件（按职责分层）
│   │   ├── base/               #   基础组件 + base/ui（collapsible）
│   │   ├── business/           #   业务组件（SearchBar、FAB、PageHeader、UpdateDialog…）
│   │   ├── feature/            #   特性组件（IndexSwiper、animated-icon、external-link…）
│   │   ├── layout/             #   布局组件（GridContainer/GridItem/HeadStatus）
│   │   ├── themed/             #   ThemedText / ThemedView（主题感知基础组件）
│   │   └── index.ts            #   barrel 导出（旧代码兼容，新代码请从具体子目录导入）
│   ├── config/
│   │   └── api.ts              # 所有外部 URL/常量，统一从 EXPO_PUBLIC_* 读取
│   ├── constants/
│   │   └── theme.ts            # Colors/Fonts/Spacing/Radius/BottomTabInset
│   ├── hooks/                  # 自定义 Hooks（统一从 @/hooks 导入）
│   ├── service/                # 服务层（数据获取/业务逻辑）
│   │   ├── hubt/               #   教务系统 API（auth/login/课表/成绩/考试/空教室…）
│   │   ├── server/             #   自有后端 API（books/chat/clubs/materials）
│   │   ├── update/             #   OTA 更新（download/install + hash + signing）
│   │   ├── utils/              #   withCache（高阶缓存包装）
│   │   ├── gitee.ts            #   Gitee Open API
│   │   ├── weatherInfo.ts      #   天气（Open-Meteo + IP 定位 + 逆地理编码）
│   │   ├── userInfo.ts         #   用户信息单例（UserManager）
│   │   └── update.ts           #   更新流程编排（检查/下载/解压/安装/签名校验）
│   ├── types/                  # 补充的 .d.ts（如 crypto-js）
│   ├── utils/                  # 通用工具
│   │   ├── request.ts          #   HBUT 教务请求（axios + Cookie）
│   │   ├── serverRequest.ts    #   后端请求（axios + JWT）+ 文件上传
│   │   ├── cache.ts            #   CacheManager（带 TTL 的本地缓存）
│   │   ├── cookies.ts          #   CookiesManager（持久化 Cookie 管理）
│   │   ├── toast.tsx           #   ToastProvider / useToast
│   │   ├── runtimeLogger.ts    #   运行时日志（内存 + AsyncStorage，最多 500 条）
│   │   ├── rex.ts              #   正则/字符串工具（Cookie 解析、xhid 提取）
│   │   ├── hbut/               #   教务相关工具（loginEncrypt、courseHelper、周次/学期…）
│   │   ├── business/hbut/      #   业务工具（教学楼提取、密码存储、培养计划）
│   │   ├── common/hash.ts      #   hash 工具
│   │   └── …                   #   color/weekCalculator/useDebouncedPush 等
│   └── global.css              # Web 字体 CSS 变量（由 theme.ts 引入）
├── assets/                     # 图片 / 音频 / 应用图标（expo.icon）
├── keystores/                  # Android 签名 keystore（保留在仓库，密码走环境变量）
├── modules/expo-signature-info # 本地 Expo 原生模块（Kotlin + Swift）
├── patches/                    # patch-package 补丁（@react-native-cookies）
├── plugins/android-signing     # Expo config plugin（注入 release 签名、自动 versionCode）
├── scripts/reset-project.js    # 重置项目脚本
├── app.json                    # Expo 配置（插件、版本、权限、web 静态输出）
├── eas.json                    # EAS Build 配置
├── metro.config.js             # Metro 配置（blockList + watchFolders 优化）
├── eslint.config.js            # ESLint flat config（严格规则）
├── tsconfig.json               # TS 配置（strict + 路径别名）
├── .yarnrc.yml                 # Yarn 配置（node-modules linker、启用 scripts）
└── .husky/pre-commit           # lint-staged 提交前检查
```

---

## 架构与核心模块

### 分层

```
页面 (src/app)  →  组件 (src/components)  →  Hooks (src/hooks)
                        ↓
服务层 (src/service)  →  工具层 (src/utils)  →  配置 (src/config) + 常量 (src/constants)
```

依赖单向向下，页面不直接碰 HTTP/存储细节，统一经 service 层。

### 入口与根布局

入口为 `expo-router/entry`（见 `package.json` 的 `main`）。根布局 [`src/app/_layout.tsx`](file:///home/zqw/biancheng/Project/planet/src/app/_layout.tsx) 依次包裹：

`ThemeSettingsProvider` → `PaperProvider`（MD3 主题）→ `ToastProvider` → `Stack`

其中 `login` 以 modal 形式呈现；其余页面默认 headerShown=false，由各自页面/`PageHeader` 自绘头部。

### 服务层（`src/service`）

- **`hubt/`** — 教务系统接口，导出集中在 [`index.ts`](file:///home/zqw/biancheng/Project/planet/src/service/hubt/index.ts)。登录流程见下。
- **`server/`** — 自有后端 REST 接口（`/api/v1/*`），统一用 [`serverRequest.ts`](file:///home/zqw/biancheng/Project/planet/src/utils/serverRequest.ts) 注入 JWT。列表类接口普遍用 `withCache` 包装做 5 分钟缓存。
- **`update/` + `update.ts`** — 自研 OTA 更新（Gitee Releases 为源，含哈希/大小校验、APK 解压、签名一致性校验、系统安装器调起）。
- **`userInfo.ts`** — `UserManager` 单例，管理学号/密码（RSA 加密存储）/xhid/serverToken 等，负责 JWT 解析出 `userId`。模块加载即异步 `loadFromCache()`。

### Hooks（`src/hooks`，从 `@/hooks` 导入）

| Hook                                                                     | 用途                                                    |
| ------------------------------------------------------------------------ | ------------------------------------------------------- |
| `useTheme` / `useColorScheme` / `useThemeSettings` / `useAppColorScheme` | 主题（system/light/dark）                               |
| `useRequest`                                                             | 单次异步请求的状态管理（data/loading/error/run/mutate） |
| `useList`                                                                | 列表分页 + 下拉刷新 + 加载更多                          |
| `useRefresh`                                                             | 下拉刷新 RefreshControl 封装                            |
| `useDebounce`                                                            | 值防抖                                                  |
| `useAppState`                                                            | 前后台状态监听                                          |
| `useAuthGuard`                                                           | 页面级登录守卫（检查 userManager 登录态）               |
| `useAppUpdate`                                                           | OTA 更新流程状态机（检查/下载/安装/签名冲突）           |

### 组件（`src/components`）

`themed/ThemedText`、`themed/ThemedView` 是主题感知的基础组件，**优先使用它们而不是裸 `<Text>` / `<View>`**。`base/MaterialIcon` 统一封装图标。`business/` 下是跨页面复用的业务组件（搜索栏、FAB、骨架屏、更新弹窗、签名冲突弹窗等）。

### 路径别名

见 [`tsconfig.json`](file:///home/zqw/biancheng/Project/planet/tsconfig.json)：

- `@/*` → `./src/*`
- `@/assets/*` → `./assets/*`

---

## 关键数据流

### 1. 登录（教务系统）

```
login.tsx → service/hubt/login.ts
  → auth.ts：清 Cookie → RSA 加密密码(loginEncrypt) → 滑块验证码(captcha) → POST /admin/login
      302 重定向 = 成功，Cookie 自动保存（@react-native-cookies）
  → getXhid()（正则从 HTML 提取 encodeId）
  → getStuInfo() → 写回 userManager → AsyncStorage
```

关键点：密码用 `jsencrypt` + 预置 RSA 公钥加密（公钥在 [`loginEncrypt.ts`](file:///home/zqw/biancheng/Project/planet/src/utils/hbut/loginEncrypt.ts)）；教务请求用 [`request.ts`](file:///home/zqw/biancheng/Project/planet/src/utils/request.ts) 的 `hbutRequest`（axios `withCredentials` + 默认 Referer/Origin）。

### 2. 课表 / 成绩 / 考试 / 空教室

页面 → `service/hubt/*` → `hbutRequest`（带 Cookie）→ 教务系统 → `utils/hbut/courseHelper` 等清洗 → 渲染。

### 3. 天气

`weatherInfo.ts`（`WeatherManager` 单例）：IP 定位（ipwho.is）→ 逆地理编码（bigdatacloud）→ Open-Meteo 拉取，30 分钟本地缓存，失败回退武汉默认坐标（30.48, 114.41）。

### 4. 自有后端（书籍/社团/聊天/教材）

页面 → `service/server/*` → `serverRequest`（自动带 `Authorization: Bearer <serverToken>`）→ `spinach.cc.cd`。部分写操作成功后调用对应 `withCache` 函数的 `.invalidate()` 清缓存。

### 5. OTA 更新（Android）

```
useAppUpdate → checkUpdate()：GET Gitee Releases/latest（30 分钟缓存）
  → 版本比较（versionToCode）→ 找 .zip/.apk 资源 → 解析校验值（sidecar 或 body 的 MD5/SHA256）
  → downloadUpdate()（下载 + 大小/哈希校验，失败自动重试 1 次）
  → extractApkIfNeeded()（zip 解压 + 路径穿越防护 + EOCD 结构校验）
  → installApk()：签名一致性校验（verifySignature，原生优先/JS 降级）→ 调起系统安装器
```

签名校验是本项目特色：自定义原生模块 `expo-signature-info` 读取已安装 App 与 APK 的签名（SHA-256 指纹），纯 JS 侧做 ASN.1/DER 解析兜底，用于在覆盖安装前拦截「签名冲突」。

---

## 环境变量

所有 URL 统一从 [`src/config/api.ts`](file:///home/zqw/biancheng/Project/planet/src/config/api.ts) 读取 `process.env.EXPO_PUBLIC_*`，**不要在其它文件硬编码 URL 或单独读 `process.env`**。

| 变量                                             | 默认值                                   | 用途           |
| ------------------------------------------------ | ---------------------------------------- | -------------- |
| `EXPO_PUBLIC_SERVER_BASE`                        | `https://spinach.cc.cd`                  | 自有后端地址   |
| `EXPO_PUBLIC_HBUT_BASE`                          | `https://jwxt.hbut.edu.cn`               | 教务系统地址   |
| `EXPO_PUBLIC_HBUT_WWW_BASE`                      | `https://www.hbut.edu.cn`                | 学校官网       |
| `EXPO_PUBLIC_GITEE_BASE`                         | `https://gitee.com`                      | Gitee API      |
| `EXPO_PUBLIC_CAPTCHA_BASE`                       | `https://captcha.chaoxing.com/captcha`   | 超星滑块验证码 |
| `EXPO_PUBLIC_ISBN_BASE` / `EXPO_PUBLIC_ISBN_KEY` | `https://data.isbn.work` / 空            | ISBN 查询      |
| `EXPO_PUBLIC_WEATHER_IP_URL`                     | `https://ipwho.is/`                      | IP 定位        |
| `EXPO_PUBLIC_WEATHER_GEO_URL`                    | `https://api.bigdatacloud.net/...`       | 逆地理编码     |
| `EXPO_PUBLIC_WEATHER_API_URL`                    | `https://api.open-meteo.com/v1/forecast` | 天气预报       |

**构建期（非 `EXPO_PUBLIC_`，仅 Android 签名用）**：

| 变量                          | 用途                  |
| ----------------------------- | --------------------- |
| `MYAPP_UPLOAD_STORE_PASSWORD` | release keystore 密码 |
| `MYAPP_UPLOAD_KEY_PASSWORD`   | release key 密码      |

> 敏感信息（keystore 密码、ISBN Key 等）通过环境变量提供，勿写入代码或提交。仓库中无 `.env.example`（**待补充**），环境变量含义以此处为准。

---

## 外部服务与 API

| 服务                    | 地址                           | 认证                                | 用途                           |
| ----------------------- | ------------------------------ | ----------------------------------- | ------------------------------ |
| HBUT 教务系统           | `jwxt.hbut.edu.cn`             | Cookie 会话 + RSA 密码 + 滑块验证码 | 课表/成绩/考试/空教室/培养计划 |
| 自有后端                | `spinach.cc.cd`（`/api/v1/*`） | JWT Bearer                          | 书籍/社团/聊天/教材            |
| Open-Meteo              | `api.open-meteo.com`           | 无                                  | 天气                           |
| ipwho.is / bigdatacloud | —                              | 无                                  | IP 定位 / 逆地理编码           |
| Gitee                   | `gitee.com/api/v5`             | 无                                  | 开源项目信息 + OTA Releases    |
| 超星 captcha            | `captcha.chaoxing.com`         | 无                                  | 滑块验证码                     |
| ISBN                    | `data.isbn.work`               | API Key（可选）                     | 教材 ISBN 查询                 |

---

## 主题系统与平台适配

- **配色**：MD3 风格，`Colors.light` / `Colors.dark` 定义于 [`theme.ts`](file:///home/zqw/biancheng/Project/planet/src/constants/theme.ts)；品牌主色 `#47a5fd`。
- **主题模式**：`system` / `light` / `dark`，由 [`use-theme-settings.tsx`](file:///home/zqw/biancheng/Project/planet/src/hooks/use-theme-settings.tsx) 持久化到 AsyncStorage；`useAppColorScheme()` 综合用户选择与系统偏好。
- **平台差异**：
  1. **文件后缀**：`.web.ts` / `.web.tsx` 自动在 Web 生效（如 `use-color-scheme.web.ts`、`animated-icon.web.tsx`）。
  2. **`Platform.select()` / `Platform.OS`**：处理字体、insets、图标名等小差异。
- **Web 静态导出**：`app.json` 配置 `web.output: "static"`，SSR 期间 `use-color-scheme` 返回 `'light'`，客户端再水合。

---

## 代码规范与约定

### ESLint（`eslint.config.js`）

严格规则，`yarn lint` 检查。要点：

- `typescript-eslint` strict + stylistic type-checked；**禁止 `any`、非空断言 `!`**（但 `src/service/**` 因外部 API 动态性而放宽 `no-unsafe-*` / `no-explicit-any`）。
- 强制 `consistent-type-imports`（`import type` 分开）、`prefer-nullish-coalescing`、`prefer-optional-chain`、`switch-exhaustiveness-check` 等。
- React：命名组件用 `function` 声明，未命名组件用箭头函数；禁止 `index` 作 key；事件 handler 统一 `on` 前缀。
- `no-console` 为 warn（仅允许 `console.warn` / `console.error`），日志请用 `runtimeLogger`。

### 命名约定

- 组件：PascalCase（`GridContainer`）
- Hook：`use` 开头 camelCase（`useTheme`）
- 工具函数/变量：camelCase（`extractCourseData`）
- 常量：UPPER_SNAKE_CASE（`MAX_LOGS`）
- 类型/接口：PascalCase（`CourseRaw`）

### Git 提交前检查

`.husky/pre-commit` 执行 `npx lint-staged`，对 `*.{js,jsx,ts,tsx}` 运行 `eslint --fix`（配置见 `package.json` 的 `lint-staged`）。

### 其它约定

- 导入别名一律用 `@/`。
- 外部 URL 一律走 `src/config/api.ts`。
- 组件 `import` 建议从具体子目录（如 `@/components/business/SearchBar`），`@/components/index.ts` 仅用于兼容旧代码。

---

## 常见任务

- **新增页面**：在 `src/app/` 下新建 `xxx.tsx`（自动成为路由，`typedRoutes` 已开启会生成类型）；需作为 modal 的页面在根 `_layout.tsx` 的 `Stack.Screen` 中声明。
- **新增后端接口调用**：在 `src/service/server/` 新增函数，用 `serverGet/serverPost/...`；列表类接口用 `withCache` 包装；写操作成功后 `xxx.invalidate()` 清缓存。
- **新增教务接口**：在 `src/service/hubt/` 新增文件并在 `index.ts` 导出，用 `hbutRequest` 发请求。
- **新增/调整外部 URL**：只改 `src/config/api.ts`，通过 `EXPO_PUBLIC_*` 覆盖。
- **调整主题色**：改 `src/constants/theme.ts` 的 `Colors`。
- **调试**：用 `runtimeLogger.info/warn/error` 记录日志，页面 `runtime-log.tsx` 可查看（最多 500 条）；dev server 用 `yarn start` 配合模拟器/真机。
- **发版（Android）**：更新 `app.json` 的 `version`（`versionName`）→ EAS 构建生产包 → 上传到 Gitee Releases（可附 `.md5`/`.sha256` sidecar，或 body 中写 `MD5:`/`SHA256:`）。
- **修改原生能力**：涉及 `modules/expo-signature-info`（Kotlin/Swift）或 `plugins/` 后，需重新 `yarn build`（prebuild）以再生原生工程。

---

## 注意事项与待补充

- **版本号两处**：App 真实版本是 `app.json` 的 `expo.version`（当前 1.1.8），`package.json` 的 `version`（1.0.9）只是 npm 包版本；Android `versionCode` 由 [`plugins/android-signing`](file:///home/zqw/biancheng/Project/planet/plugins/android-signing/index.js) 依据 `versionName` 自动计算（`X*10000+Y*100+Z`）。
- **依赖 lockfile 双份**：仓库同时有 `yarn.lock` 与 `package-lock.json`，统一用 Yarn 安装，避免混用。
- **原生工程被 gitignore**：`android/`、`ios/`、`expo-env.d.ts` 均为生成物，不入库。
- **patch-package**：`@react-native-cookies/cookies` 有补丁，`yarn install` 的 `postinstall` 会自动应用；升级该依赖需重新生成补丁。
- **待补充**：
  - 无自动化测试（无 jest/vitest 配置、无 test 脚本）；
  - 无 CI 配置（无 `.github/`、Dockerfile、Makefile）；
  - 无 `.env.example`（环境变量见上文表格）。

---

**项目地址**：https://gitee.com/damn_2/planet
