# 来源、许可与修改说明

## 本仓库新增实现

`source/` 下除 `source/vendor/` 外的 YouTube 本机处理代码、`tools/build-local.mjs` 与 `tests/local.test.mjs` 为 hyq58 的个人整合实现，按 Apache-2.0 提供，许可全文见 `licenses/Maasea-Apache-2.0.txt`。对应生成脚本中的第三方组件仍保留各自许可。

修改包括：保留未知字段的 protobuf 读写；独立广告 / 后台播放开关；本机配置捕获与缓存隔离；UMP 解析、认证、解密与重新加密；失配及异常回退；关闭外部网络客户端的信息流核心封装；自有 GitHub 脚本地址及模块合并。使用的协议定义原文保存在 `upstream/local-protocol/`，该目录仅供维护参考。

## Maasea 信息流核心

- 来源：[Maasea/sgmodule](https://github.com/Maasea/sgmodule/tree/65075cdb388fc5e3094afd7e7314c67b243f3525)。
- 固定提交：`65075cdb388fc5e3094afd7e7314c67b243f3525`。
- 许可：Apache-2.0，全文见 `licenses/Maasea-Apache-2.0.txt`。
- `source/vendor/maasea.response.js` 保留该版本的原始响应脚本；与既有 `scripts/youtube.response.js` 字节一致。
- 构建时外层封装修改运行环境：只用于信息流 / 搜索 / Shorts 序列 / next 的过滤，字幕翻译关闭、按钮保留、网络客户端禁用、缓存名称隔离。普通播放器及加密播放由本仓库新增源码处理。
- 旧 `scripts/youtube.request.js`、`scripts/youtube.response.js`、`upstream/YouTube.Enhance.sgmodule` 继续作为旧版回退来源保留，校验见 `sources.json`；本机模块不加载旧请求脚本。

## isinglever 协议与 UMP 参考

- 来源：[isinglever/adguard 的 source/youtube](https://github.com/isinglever/adguard/tree/62ece5097026f4552f599cac0a8b5a9f4102e90e/source/youtube)。
- 固定提交：`62ece5097026f4552f599cac0a8b5a9f4102e90e`。
- 该目录许可为 Apache-2.0，原文见 `licenses/isinglever-Apache-2.0.txt`。
- 原文协议资料和 `lib/ump.js` 保存在 `upstream/local-protocol/`。参考客户端配置字段路径、播放器 / watch / Onesie 字段结构、UMP 分段编码，以及 AES-CTR 与 HMAC-SHA256 格式；本机解析和过滤实现见 `source/`，使用 noble 库替代参考代码中的 CryptoJS。
- 未复制缺乏统一明确许可的其他仓库的新增本机处理脚本。

## 打包组件

| 组件 | 固定版本 | 来源 | 许可全文 |
| --- | --- | --- | --- |
| @noble/ciphers | 1.3.0 | [paulmillr/noble-ciphers](https://github.com/paulmillr/noble-ciphers) | `licenses/noble-ciphers-MIT.txt` |
| @noble/hashes | 1.8.0 | [paulmillr/noble-hashes](https://github.com/paulmillr/noble-hashes) | `licenses/noble-hashes-MIT.txt` |
| fflate | 0.8.2 | [101arrowz/fflate](https://github.com/101arrowz/fflate) | `licenses/fflate-MIT.txt` |

构建工具 esbuild 固定为 0.25.10，仅在维护电脑上运行。依赖完整性由 `package-lock.json` 固定，协议资料与许可哈希见 `sources-local.json`。MIT 组件的版权及许可全文随仓库提供，本文件也作为打包脚本的来源声明。

## 微博许可边界

微博继承本仓库历史模块，保留 iab0x00、kokoryh、Antigravity 的来源声明。既有微博规则未附独立开源许可证。YouTube 源码的许可不覆盖微博规则及 `source/weibo.mjs`。

2026-12-14 核对了 [Akegarasu 的轻享版过滤规则](https://github.com/Akegarasu/anzu-rewrites/blob/c41dc3901a9fdf93d9bee629ccac4db2614b6847/assets/scripts/weibo-lite/main.js)与 [Hey-sayiwanna 的 WeiboPure v26](https://github.com/Hey-sayiwanna/Surge-Modules/blob/67afb1d852fd09601cc5df570f6873dfb911288f/Weibo/WeiboPure.v26.js)。仅参考接口、响应结构和广告标记，自行编写 jq。关注流按外层作者关系加强筛选是本仓库的个人设置。未引入上述脚本，也未修改消息网关、会员权限、图标或首页分组。

## 2026-10-16 请求广告信号参考

参考 isinglever/adguard 提交 `a3ed220dada526f26cc1d69b90dc3db759c19ba7` 的 `source/youtube/src/request.ts` 和 `protobuf/request/common.proto`，该目录明确使用 Apache-2.0。原文保存在 `upstream/request-signals/`，哈希见 `sources-local.json`。本仓库按原始字段编辑方式重新实现，仅清空普通 browse / next / player / search 请求的 `context.adSignalsInfo.params`，保留其他已知及未知字段；不使用其地区、翻译或按钮设置。此逻辑减少广告信号，不保证服务端停止下发全部广告。


微博同日补充由本仓库依据接口字段自行编写 jq；参考入口为 QingRex/LoonKissSurge `913ec005f544221e6c56a7d0ecec81c4b3b914bb` 的微博轻享版模块及 zmqcherish/proxy-script `1d9f51bc9a0077d81998bb503ee6158ca83faa73`。未复制其脚本或整合模块，未将不明确许可的源码纳入 Apache YouTube 源码。

## iFansClub 通用广告规则及 YouTube 补充规则

- 来源为 akiralereal/shadowrocket-toolkit 的固定提交 [c5559d9](https://github.com/akiralereal/shadowrocket-toolkit/tree/c5559d9add4aa3e67f841e0380c10b7cd9644a64)。该部分遵循 [GNU GPL v3](licenses/iFansClub-GPL-3.0.txt)。上游提供 [模块源文件](https://github.com/akiralereal/shadowrocket-toolkit/tree/c5559d9add4aa3e67f841e0380c10b7cd9644a64/src)、[构建工具](https://github.com/akiralereal/shadowrocket-toolkit/tree/c5559d9add4aa3e67f841e0380c10b7cd9644a64/tools)及 [脚本与来源说明](https://github.com/akiralereal/shadowrocket-toolkit/tree/c5559d9add4aa3e67f841e0380c10b7cd9644a64/third_party)。
- `AdFilterCombined.sgmodule` 以 [个人本机版](https://github.com/hyq58/WeiboIntl/blob/3611376aa5bf59eb73044feff26f17361291ffc6/AdFilterLocal.sgmodule)为基础，按段落附加固定版本的 [adblock.module](https://github.com/akiralereal/shadowrocket-toolkit/blob/c5559d9add4aa3e67f841e0380c10b7cd9644a64/dist/adblock.module)及 [youtube.module](https://github.com/akiralereal/shadowrocket-toolkit/blob/c5559d9add4aa3e67f841e0380c10b7cd9644a64/dist/youtube.module)中的三条独立广告请求拦截。合并时去重 MITM 主机名，添加 `s.youtube.com` 和 `www.youtube.com`。修改日期为 2026-11-16。
- iFansClub 的脚本仅匹配其各自 App 的接口，按上游模块中的固定地址独立加载。个人 YouTube 脚本仍使用上述 Apache-2.0 等许可，既有微博部分沿用本文件的来源与许可说明。


2026-11-21 按用户要求从 `AdFilterCombined.sgmodule` 删除全部 YouTube 专用规则、播放处理脚本引用和相关 MITM 主机名，保留微博规则及 iFansClub ADBlock。
