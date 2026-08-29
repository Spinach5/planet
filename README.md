# Planet 校园助手

一款基于 **React Native + Expo** 构建的校园生活助手应用，专为湖北工业大学（HBUT）学生打造，提供课表查询、成绩管理、考试安排、空教室查询、二手书交易、社团、聊天等校园服务，并内置应用内 OTA 更新。

支持 **Android、iOS、Web** 三端（Web 为静态导出），主战场是 Android。

## 目录

- [功能特性](#功能特性)
- [技术栈](#技术栈)
- [项目架构](#项目架构)
- [目录结构](#目录结构)
- [核心模块说明](#核心模块说明)
- [配置驱动的登录与验证码插件](#配置驱动的登录与验证码插件)
- [外部服务与 API](#外部服务与-api)
- [运行方式](#运行方式)
- [构建发布](#构建发布)
- [开发规范](#开发规范)

## 功能特性

- **课表查询**：自动同步教务系统课程表，支持周视图与周次切换
- **成绩查询**：查看各学期考试成绩、课程成绩详情
- **考试安排**：查询期末考试时间与地点
- **空教室查询**：按教学楼/教室类型实时查询空闲教室
- **培养计划 / 通知**：培养计划查询、教务通知中心
- **二手书交易**：发布、查询、收藏校园二手书
- **社团活动**：社团信息展示与管理
- **聊天功能**：用户间消息通信
- **教材查询**：ISBN 教材信息查询
- **电子木鱼 / 天气 / 美食 / Gitee 开源项目**：趣味与资讯模块
- **应用内 OTA 更新**：基于 Gitee Releases，含下载校验与签名一致性校验
- **配置驱动的多学校支持**：导入学校配置 JSON 即可接入不同教务系统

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

**包管理器**：Yarn（仓库同时存在 `yarn.lock` 与 `package-lock.json`，约定以 Yarn 为准，见 [`.yarnrc.yml`](.yarnrc.yml)）。

## 项目架构

### 分层

```
页面 (src/app)  →  组件 (src/components)  →  Hooks (src/hooks)
                        ↓
服务门面层 (src/service/api)   ←  面向页面/组件
                        ↓
引擎层 (src/service/adapter)  ←  配置驱动请求引擎
   EndpointExecutor（接口执行）/ AuthStrategy（认证策略）
   LoginPipeline（登录步骤管线）/ captcha 插件注册表
   ConfigManager（配置管理）/ CacheDirector（缓存）/ TransformPipeline（数据变换）
                        ↓
服务层 (src/service)  →  工具层 (src/utils)  →  配置 (src/config) + 常量 (src/constants)
```

依赖单向向下：页面不直接碰 HTTP/存储细节，统一经服务门面层 → 引擎层。

### 架构特点

1. **配置驱动请求引擎**：接口地址、请求参数、响应解析、数据变换、缓存策略全部由**学校配置 JSON** 描述（`src/config/schemas`），换学校/换接口无需改代码。
2. **认证策略可插拔**：`cookie-rsa-captcha` / `jwt-bearer` / `oauth` 三种策略抽象（`AuthStrategy`），登录流程本身为**可配置步骤管线**（`LoginPipeline`）。
3. **验证码插件化**：验证码/滑块求解抽象为插件（`src/service/captcha`），内置超星滑块插件，新增平台只需新增一个插件文件。
4. **单例模式**：用户管理、天气管理、配置管理等采用单例。
5. **本地优先**：列表类接口经 `withCache` 包装做 TTL 缓存，数据优先读本地。
6. **应用内 OTA 更新**：自研更新流程（Gitee Releases 为源），含哈希/大小校验、APK 解压、签名一致性校验（自定义原生模块 `expo-signature-info`）。

## 目录结构

```
planet/
├── src/                        # 全部业务源码
│   ├── app/                    # 页面路由（expo-router 文件路由）
│   │   ├── _layout.tsx         #   根布局：Theme/Paper/Toast Provider + Stack
│   │   ├── (tabs)/             #   底部 Tab（index 首页 / course 课表 / user 我的）
│   │   ├── settings/config/    #   应用配置管理（导入/激活学校配置）
│   │   └── *.tsx               #   其余 Stack 页面（login、exam、books、club、chat 等）
│   ├── components/             # 可复用组件（base / business / feature / layout / themed）
│   ├── config/
│   │   ├── api.ts              # 所有外部 URL/常量，统一从 EXPO_PUBLIC_* 读取
│   │   └── schemas/            # 配置驱动引擎的数据模型与校验
│   │       ├── types.ts        #   SchoolConfig / EndpointConfig / AuthConfig / LoginStep 等类型
│   │       ├── validate.ts     #   配置运行时校验（validateSchoolConfig）
│   │       ├── manifest.json   #   官方配置清单
│   │       └── schools/        #   学校配置示例（whu-school.json 等）
│   ├── constants/
│   │   └── theme.ts            # Colors/Fonts/Spacing/Radius/BottomTabInset
│   ├── hooks/                  # 自定义 Hooks（useRequest / useList / useRefresh / useAuthGuard / useAppUpdate…）
│   ├── service/
│   │   ├── api/                # 服务门面层（AuthService / CourseService / ScoreService…）
│   │   ├── adapter/            # 配置驱动引擎
│   │   │   ├── executor/       #   EndpointExecutor（接口执行器 + 路径解析）
│   │   │   ├── auth/           #   AuthStrategy（CookieSessionAuth 等）+ LoginPipeline（登录步骤管线）
│   │   │   ├── config/         #   ConfigManager / ConfigSourceManager / bootstrap / registry
│   │   │   ├── cache/          #   CacheDirector
│   │   │   ├── transform/      #   TransformPipeline（数据变换）
│   │   │   ├── response/       #   响应适配器（json-ret / html-regex）
│   │   │   └── pagination/     #   分页解析器
│   │   ├── captcha/            # 验证码求解插件体系
│   │   │   ├── types.ts        #   CaptchaPlugin 契约
│   │   │   ├── registry.ts     #   插件注册表
│   │   │   └── plugins/        #   内置插件（chaoxing-slide 超星滑块）
│   │   ├── hubt/               # 教务系统 API（旧路径，登录回退仍使用）
│   │   ├── server/             # 自有后端 API（books / chat / clubs / materials）
│   │   ├── update/             # OTA 更新（hash + signing）
│   │   ├── gitee.ts            # Gitee Open API
│   │   ├── weatherInfo.ts      # 天气（Open-Meteo + IP 定位 + 逆地理编码）
│   │   ├── userInfo.ts         # 用户信息单例（UserManager）
│   │   └── update.ts           # 更新流程编排（检查/下载/解压/安装/签名校验）
│   ├── types/                  # 补充的 .d.ts
│   ├── utils/                  # 通用工具（request / serverRequest / cache / cookies / hbut/*…）
│   └── global.css              # Web 字体 CSS 变量
├── assets/                     # 图片 / 音频 / 应用图标
├── keystores/                  # Android 签名 keystore（密码走环境变量）
├── modules/expo-signature-info # 本地 Expo 原生模块（Kotlin + Swift）
├── patches/                    # patch-package 补丁（@react-native-cookies）
├── plugins/android-signing     # Expo config plugin（注入 release 签名、自动 versionCode）
├── docs/superpowers/           # 设计文档（specs / configs / plans）
├── app.json                    # Expo 配置（插件、版本、权限、web 静态输出）
├── eas.json                    # EAS Build 配置
├── metro.config.js             # Metro 配置
├── eslint.config.js            # ESLint flat config
├── tsconfig.json               # TS 配置（strict + 路径别名）
├── .yarnrc.yml                 # Yarn 配置
└── .husky/pre-commit           # lint-staged 提交前检查
```

## 核心模块说明

### 1. 配置驱动请求引擎（`src/service/adapter/`）

项目的核心基础设施，把「接口请求」抽象为配置驱动：

- **`EndpointExecutor`**：按 `SchoolConfig.endpoints` 执行接口请求——解析 `pathTemplate` 占位符、注入参数、请求、校验 `statusCheck`、套 `responseAdapter` 解析响应、过 `TransformPipeline` 变换、按 `cache` 策略缓存。
- **`AuthStrategy`**：认证策略接口，`CookieSessionAuth`（cookie-rsa-captcha，登录走 `LoginPipeline`）、`JwtBearerAuth`（jwt-bearer，预留）。
- **`ConfigManager` / `ConfigSourceManager`**：学校配置的内存态管理（激活学校）、配置源（本地导入 / URL 源）的增删改查与持久化。
- **`TransformPipeline` / `ResponseAdapters`**：数据变换（stripHtml / typeCast / regexExtract / dedupeMerge / sort…）与响应格式解析。
- **`CacheDirector`**：缓存执行器，对接 `utils/cache.ts` 的 CacheManager。

### 2. 登录流程（配置驱动 + 步骤管线）

```
login.tsx → AuthService.login（门面 + 未配置守卫）
  → CookieSessionAuth（策略）
  → LoginPipeline.runLoginSteps（步骤管线，读取 auth.steps 配置）
  → StepExecutor 原子步骤：clearCookies / encryptPassword / solveCaptcha / loginRequest
  → getXhid / getStuInfo / 写 userManager
```

- 登录流程由 `SchoolConfig.auth.steps` 描述：步骤类型、顺序、参数、步骤间数据流全部配置化。
- `auth.steps` 缺失时回退旧 `login/password/captcha` 兼容糖（`synthesizeSteps` 编译）；`auth` 整体缺失时回退旧硬编码 `hbutAuth`。
- 登录成功判定（`http-redirect` / `biz-rule`）、失败文案（`failureRule`）均配置化。

### 3. 验证码/滑块插件体系（`src/service/captcha/`）

验证码求解被抽象为**插件**：

- 公共契约只认识 `provider`（插件名）+ `options`（透传对象）+ `credential`（凭证），协议算法与参数形状全部由插件自行实现与校验。
- 内置 **`chaoxing-slide`** 插件：封装超星滑块协议（`get/conf` → 取图 → 后端 AI 识别缺口 → 校验 → 提取 `validate`）。
- **跨学校复用**：同为超星的学校只需在配置里改 `captchaId / baseUrl / aiSolveUrl / referer`。
- **新增平台**：实现一个 `CaptchaPlugin` 并在 `src/service/captcha/plugins/index.ts` 注册一行，公共类型/校验/编排零改动。

### 4. 教务系统服务（`src/service/hubt/`）

对接湖北工业大学教务系统（jwxt.hbut.edu.cn）：课表、成绩、考试、空教室、培养计划、通知等。请求基于 `utils/request.ts` 的 `hbutRequest`（axios + Cookie 会话）。登录认证（RSA 加密 + 超星滑块 + Cookie）已配置化，旧 `auth.ts` 仅作为回退路径保留。

### 5. OTA 更新（`src/service/update.ts` + `src/service/update/`）

Android 应用内自研更新：

```
useAppUpdate → checkUpdate()（Gitee Releases/latest，30 分钟缓存）
  → 版本比较 → 下载（大小/哈希校验，失败自动重试）
  → APK 解压（路径穿越防护 + EOCD 校验）
  → installApk()：签名一致性校验（原生 expo-signature-info 优先 / JS ASN.1 降级）→ 系统安装器
```

### 6. 用户 / 天气 / 后端服务

- **UserManager**（`src/service/userInfo.ts`）：单例，学号/密码（RSA 存储）/xhid/serverToken，JWT 解析出 userId。
- **天气**（`src/service/weatherInfo.ts`）：IP 定位 → 逆地理编码 → Open-Meteo，30 分钟缓存，失败回退武汉默认坐标。
- **自有后端**（`src/service/server/`）：书籍/社团/聊天/教材，统一 `serverRequest`（JWT Bearer），列表接口普遍用 `withCache` 做 5 分钟缓存。

## 配置驱动的登录与验证码插件

### 学校配置（`SchoolConfig`）

一份学校配置 JSON 即可接入一所学校。核心结构：

```jsonc
{
  "schemaVersion": "1.0.0",
  "schoolId": "hbut",
  "name": "湖北工业大学",
  "baseUrl": "https://jwxt.hbut.edu.cn",
  "authStrategy": "cookie-rsa-captcha",
  "auth": {
    "strategy": "cookie-rsa-captcha",
    "steps": [
      { "id": "clear", "op": "clearCookies" },
      { "id": "pwd", "op": "encryptPassword", "algorithm": "rsa", "publicKey": "…", "input": { "source": "args", "key": "password" }, "output": "encryptedPassword" },
      { "id": "captcha", "op": "solveCaptcha", "provider": "chaoxing-slide", "options": { "captchaId": "…", "referer": "…" }, "output": "validate", "optional": true },
      { "id": "submit", "op": "loginRequest", "method": "POST", "pathTemplate": "/admin/login", "body": [ "…" ], "success": { "type": "http-redirect", "redirectRange": [300, 400] } }
    ]
  },
  "endpoints": [ "…" ],   // 课表/成绩/考试等接口配置
  "cache": { "defaultTtl": 300000 }
}
```

配置在 App 内「应用配置」页面导入并激活（本地文件 / URL 源，HTTPS-only + JSON 校验 + 信任确认）。

### 验证码插件扩展

```typescript
// src/service/captcha/plugins/geetest.ts（示例）
export const geetestPlugin: CaptchaPlugin = {
  id: "geetest",
  name: "极验验证码",
  validateOptions: (options) => { /* 校验必填参数 */ },
  solve: async (options) => { /* 实现协议，返回 { success, credential } */ },
};
// 在 plugins/index.ts 注册一行：registerCaptchaPlugin(geetestPlugin)
```

配置中 `"provider": "geetest"` 即可启用。

## 外部服务与 API

| 服务                    | 地址                           | 认证                                | 用途                           |
| ----------------------- | ------------------------------ | ----------------------------------- | ------------------------------ |
| HBUT 教务系统           | `jwxt.hbut.edu.cn`             | Cookie 会话 + RSA 密码 + 滑块验证码 | 课表/成绩/考试/空教室/培养计划 |
| 自有后端                | `spinach.cc.cd`（`/api/v1/*`） | JWT Bearer                          | 书籍/社团/聊天/教材            |
| 超星 captcha            | `captcha.chaoxing.com`         | 无                                  | 滑块验证码（插件化）           |
| Open-Meteo              | `api.open-meteo.com`           | 无                                  | 天气                           |
| ipwho.is / bigdatacloud | —                              | 无                                  | IP 定位 / 逆地理编码           |
| Gitee                   | `gitee.com/api/v5`             | 无                                  | 开源项目信息 + OTA Releases    |
| ISBN                    | `data.isbn.work`               | API Key（可选）                     | 教材 ISBN 查询                 |

所有 URL 统一从 `src/config/api.ts` 读取 `EXPO_PUBLIC_*` 环境变量，不硬编码。

## 运行方式

### 环境要求

- Node.js >= 18
- Yarn
- Android：Android Studio / 模拟器；iOS：Xcode（仅 macOS）；Web：浏览器

### 常用命令

```bash
yarn install        # 安装依赖（postinstall 自动执行 patch-package）
yarn start          # 启动 Expo dev server（expo start）
yarn android        # Android 模拟器/真机（expo run:android）
yarn ios            # iOS 模拟器（expo run:ios）
yarn web            # Web（expo start --web）
yarn lint           # ESLint（expo lint）
```

启动 dev server 后：扫二维码（Expo Go）、按 `a` 运行 Android、按 `i` 运行 iOS、按 `w` 运行 Web。

> `yarn android` / `yarn ios` 是 `expo run:*`，会编译原生工程，依赖已生成的 `android/` / `ios/` 目录（被 gitignore，首次需 `npx expo prebuild` 生成）。

## 构建发布

使用 **EAS Build**（配置见 [eas.json](eas.json)）：

- `preview`：生成 APK（`buildType: apk`）
- `production`：生成 app-bundle（`buildType: app-bundle`）

生产包通过 **Gitee Releases** 分发，App 内自研 OTA 更新会自动检查并安装。

发版（Android）要点：更新 `app.json` 的 `version`（versionName）→ EAS 构建生产包 → 上传到 Gitee Releases（可附 `.md5`/`.sha256` sidecar，或 body 中写 `MD5:`/`SHA256:`）。

> 版本号注意：App 真实版本是 `app.json` 的 `expo.version`；`package.json` 的 `version` 只是 npm 包版本。Android `versionCode` 由 `plugins/android-signing` 依据 versionName 自动计算。

## 开发规范

### 代码规范

- TypeScript strict；ESLint 严格规则（`yarn lint`），禁止 `any`、非空断言 `!`（`src/service/**` 因外部 API 动态性放宽部分规则）。
- Husky + lint-staged 提交前检查（`eslint --fix`）。

### 命名约定

- **组件**：PascalCase（`GridContainer`）
- **Hook**：`use` 开头 camelCase（`useTheme`）
- **工具函数/变量**：camelCase
- **常量**：UPPER_SNAKE_CASE
- **类型/接口**：PascalCase

### 约定

- 导入别名一律用 `@/`（`@/*` → `./src/*`，`@/assets/*` → `./assets/*`）。
- 外部 URL 一律走 `src/config/api.ts`（`EXPO_PUBLIC_*`）。
- 新接口调用：`src/service/api/` 门面层新增，列表类接口用 `withCache` 包装，写操作成功后 `invalidate()`。
- 新验证码平台：`src/service/captcha/plugins/` 新增插件 + 注册一行。
- 涉及原生模块（`expo-signature-info`）或 `plugins/` 改动后需重新 prebuild。
- 调试日志用 `runtimeLogger`（页面 `runtime-log.tsx` 可查看，最多 500 条）。

---

**项目地址**：https://gitee.com/damn_2/planet
