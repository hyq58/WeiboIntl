# 个人广告过滤（微博＋YouTube）

这是 hyq58 自用的 Shadowrocket 广告过滤项目。微博轻享版 / 国际版和 YouTube 分别维护，同时提供合并入口。仓库沿用 `WeiboIntl` 名称。

YouTube 的个人目标是 **后台播放，以及片头和播放过程中的广告过滤**。新增本机处理版：配置提取、播放响应解密、过滤、重新加密都在小火箭中运行，不再重定向到原作者的 Worker。脚本由本仓库提供，密码与压缩组件已经打包，不需要部署 VPS 服务。

## 选择入口

| 入口 | 内容 | 使用场景 |
| --- | --- | --- |
| [AdFilterCombined.sgmodule](https://raw.githubusercontent.com/hyq58/WeiboIntl/main/AdFilterCombined.sgmodule) | 微博及 iFansClub 通用拦截 | 使用微博和通用广告过滤 |
| [AdFilterLocal.sgmodule](https://raw.githubusercontent.com/hyq58/WeiboIntl/main/AdFilterLocal.sgmodule) | 微博＋YouTube 本机处理版 | 只需要微博与 YouTube |
| [YouTubeLocal.sgmodule](https://raw.githubusercontent.com/hyq58/WeiboIntl/main/YouTubeLocal.sgmodule) | YouTube 本机处理版 | 只需要 YouTube，或分别排查 |
| [WeiboIntl.sgmodule](https://raw.githubusercontent.com/hyq58/WeiboIntl/main/WeiboIntl.sgmodule) | 微博轻享版 / 国际版 | 单独使用微博，原地址保留 |

**合并入口与独立入口二选一。** 使用 `AdFilterLocal` 时，停用旧 `AdFilter`、旧 `YouTubeNoAd`、独立 `YouTubeLocal` 和独立微博模块，避免同一请求被重复处理。也应停用配置中其他匹配 YouTube 接口的广告重写模块。

使用 `AdFilterCombined` 时，只启用这一个广告模块。它包含微博规则及 iFansClub ADBlock。2026-11-21 已删除其中的 YouTube 专用过滤、后台播放改写、UDP 拒绝规则和 HTTPS 解密主机名。微博部分随本仓库构建更新，iFansClub 部分仍固定版本，来源见 [NOTICE.md](NOTICE.md)。

### 2026-12-14 微博关注流加强过滤

在小火箭中更新原模块，确认日期为 `2026-12-14`，重新连接后彻底退出并重开微博。四个包含微博的订阅地址均保留。

- 首页、关注和分组流会过滤明确未关注的发布者、荐读、推荐视频和推荐话题。转发按转发人判断，保留原文。标明是自己的微博及未提供关注关系的微博仍可显示，明确广告另行过滤。若客户端把正常作者的关注状态错误标为未关注，相关帖子也可能被隐藏。
- 热门、话题、搜索、评论、视频和转发列表不按关注关系筛选。新增对 `items`、`cardlist`、混合卡片组、详情横幅和根评论广告的处理。保留原有入口、分组、私信和会员状态，未增加解密域名。
- 若关注流出现异常，可停用当前模块，或先停用再使用[更新前的微博＋通用版](https://raw.githubusercontent.com/hyq58/WeiboIntl/794de943dda170c2209fbf7c73a4d177725de805/AdFilterCombined.sgmodule)。测试使用构造响应，网址匹配另用历史代理记录核对。手机实际展示仍需验收。
- 同日补充 Wi-Fi 防绕过规则：新增阻断微博 HTTPDNS 域名 `dns.weibo.cn`，在 `open_app` 响应中将已存在的 `httpdns_enable_ios` 置零/置否，并增加全局 `AND,((PROTOCOL,UDP),(DEST-PORT,443)),REJECT-NO-DROP` 拒绝裸 IP QUIC，防止 Wi-Fi 下直连裸 IP 或走 QUIC 绕过域名规则与本机 MITM。本次修改前回退提交为 `638f6aa2392028962710a9f75183e812a36ab9ba`。

在 Shadowrocket 的模块页面添加链接并启用。需要开启 HTTPS 解密（MITM），安装并信任小火箭生成的 CA 证书。模块附加所需主机名。首次启用或更新后，彻底退出并重新打开 YouTube，让它重新获取播放配置，再开始测试。

## 当前行为

- **微博**使用小火箭内置 jq 过滤正文。原有开屏和广告域名规则继续生效，其中部分域名阻断也可能作用于其他 App。
- **YouTube 普通接口**：移除播放器广告字段，启用后台播放；处理 `player`、`get_watch`、信息流、搜索及 Shorts 序列里的广告数据。
- **YouTube 加密播放接口**：从已有 Google 配置响应提取客户端播放配置，在本机处理 `initplayback` 的加密 UMP 数据，再保留视频媒体分段及未涉及的协议字段。
- **配置尚未获取或已经失配**：清理本机缓存，通过空播放初始化响应尝试让 App 回退到普通播放接口；后续由 Google 原接口补发配置，不调用第三方转换服务。
- **遇到不支持的协议、压缩格式或损坏响应**：保留原始响应。此时可能仍有广告或后台播放未生效，需要根据实际版本再微调。

不强制画质、下载、倍速或 JumpAhead，不隐藏上传、选段和 Shorts 按钮，不启用字幕翻译。网页及桌面客户端不属于当前验证范围；YouTube Music 仅做配置缓存隔离，未做真机验收。

本机播放配置只写入小火箭自己的持久化存储，不上传 GitHub、不打印密钥或播放地址。模块和脚本更新仍需要访问本仓库的 GitHub Raw；正常视频播放仍访问 Google / YouTube。

## 个人微调

本机版使用 `local-settings.json`，旧版继续使用 `settings.json`，两者相互独立。

| 本机版参数 | 默认值 | 含义 |
| --- | --- | --- |
| `backgroundPlayback` | `true` | 启用后台播放字段改写 |
| `blockAds` | `true` | 启用 YouTube 广告过滤及广告接口拦截 |
| `debug` | `false` | 关闭调试；打开时仅记录通用失败提示 |
| `captionLang` | `"off"` | 本机版固定关闭字幕翻译 |
| `blockUpload` / `blockImmersive` / `blockShorts` | `false` | 本机版固定保留原生按钮 |

`blockAds` 只控制 YouTube。微博开关通过选择模块实现。修改后需要构建、提交发布，并在手机上刷新模块。视频协议字段在 `source/policy.js`、`source/ump.js` 编辑，微博规则在 `source/weibo.mjs` 编辑。

## 自行维护

```text
source/weibo.mjs                    微博规则与可复用的 jq 条件
WeiboIntl.sgmodule                  自动生成的独立微博入口
AdFilterCombined.sgmodule           微博区块自动更新，通用区块独立固定
local-settings.json                本机 YouTube 个人参数
source/request.js                  请求处理与本机配置回退
source/response.js                 响应入口与异常回退
source/policy.js                    播放器广告 / 后台播放字段处理
source/ump.js                      本机 UMP 解密、过滤、重新加密
source/wire.js                     保留未知字段的 protobuf 读写
source/state.js                    本机配置缓存
source/vendor/maasea.response.js    固定的 Apache 信息流过滤核心
scripts/youtube.local.*.js         自动打包的本机运行脚本
YouTubeLocal.sgmodule              自动生成的本机独立入口
AdFilterLocal.sgmodule             自动生成的本机合并入口
upstream/local-protocol/           固定的协议参考原文，不在手机加载
sources-local.json                 固定来源、依赖版本与哈希
NOTICE.md / licenses/              来源、改动说明与许可证
```

维护电脑需要 Node.js 和 jq；jq 用于验证微博表达式，手机无需安装。首次准备构建环境，在仓库目录运行：

```sh
npm ci
npm run build
npm test
```

后续修改后运行 `npm run build` 与 `npm test`。将源码、参数、生成脚本及模块一起提交到 GitHub；不提交 `node_modules`。不要直接修改生成文件。运行脚本已包含密码与压缩组件，手机不需要 npm 或额外依赖下载。

来源与依赖版本固定，上游更新由自己审查和选择；没有自动追随作者偏好的功能更新。本机版复用许可明确的 Apache-2.0 协议资料和信息流核心，以及 MIT 密码 / 压缩库。完整来源见 [NOTICE.md](NOTICE.md)。

## 验证与回退

自动验证覆盖四个入口的全部微博 jq 表达式编译、关注流与主动浏览场景的不同筛选条件、广告过滤及普通内容保留，以及普通播放器和 `get_watch`、未压缩 / gzip 加密 UMP、独立密码实现的认证与解密核对、视频媒体分段及未知字段保留、配置捕获、请求回退、异常保留、无额外网络调用、模块地址与固定来源哈希。本机脚本中没有原作者 Worker 地址。

**这些是构造样本和模拟运行环境的验证，手机上的锁屏播放、真实片头 / 中插广告和当前 App 版本兼容性仍需实际验收。** 建议依次检查：

1. 打开视频后锁屏、切到其他 App，确认声音连续。
2. 观看几段较长视频，检查片头及中途广告，测试拖动进度、切换视频和恢复播放。
3. 确认搜索、Shorts、评论、登录正常，微博检查开屏及关注 / 热门流。

发生异常时先停用本机模块。旧 [AdFilter.sgmodule](https://raw.githubusercontent.com/hyq58/WeiboIntl/main/AdFilter.sgmodule) 和 [YouTubeNoAd.sgmodule](https://raw.githubusercontent.com/hyq58/WeiboIntl/main/YouTubeNoAd.sgmodule) 地址与内容继续保留，可单独启用回退；旧 YouTube 版仍依赖 `init-stream.maasea.workers.dev`，并带有原作者的部分额外增强功能。

本机版发布前的仓库提交为 `b75db547051c9b0e22f01ca0f67cf8cf468e03e6`；整合前的微博版本为 `71675093db11c961ef75acfcf5817ab4053d0feb`。可通过 Git 历史恢复。

## 2026-10-03 关注流漏拦排查

用户反馈：合并本机版 YouTube 有实际效果，微博轻享版 / 国际版关注流仍有广告。检查发现已发布的微博时间线 jq 表达式缺失两个右括号，无法编译；其余五条正文表达式可以编译。本次只补齐括号，同步到独立微博及两个合并入口，未更改 YouTube 模块或脚本。新增验证覆盖全部表达式编译与广告 / 普通内容样本；修复后的手机关注流效果仍待用户刷新模块后确认。若仍漏拦，需要根据真实关注流响应检查广告字段和接口。

## 2026-10-16 DNS 广告候选补充

依据 DNS 日志中的时间关联，补充 `df.tanx.com`、`ef-dongfeng.tanx.com`、`rdstat.tanx.com`、`sdk.e.qq.com`、`sdkquic.e.qq.com`、`p66-ad.adkwai.com` 六个精确域名拒绝规则，并同步到两个合并入口。这些域名与微博请求相邻，但 DNS 日志没有 App 归属、HTTP 内容或规则命中信息，不能据此确认广告曾展示；手机过滤效果仍待验收。域名规则也可能影响其他 App 使用同一广告服务。

未纳入用途待确认的 `nb-ssp`，以及无法归属微博的 Google / Smadex 广告域名；保留微博主 API、图片和视频域名。原始 DNS 日志不上传公开仓库。更新手机模块后，彻底退出并重开微博，检查开屏、关注流和图片视频；如有异常可停用模块，或回退至提交 `db82773`。

## 2026-10-16 上游参考与请求信号合并

核对 Maasea/sgmodule（当前仍为已固定的 `65075cd`）、isinglever/adguard（`a3ed220`）、isinglever/sgmodule 实验分支（`4a7a785`）、DualSubs/YouTube（`037dce0`）及 akiralereal/shadowrocket-toolkit（`c497137`）。本次只参考许可明确的 isinglever 请求协议及广告参数清理逻辑，清空普通 browse / next / player / search 请求中的 `context.adSignalsInfo.params`，并同步到本机独立模块与本机合并模块。未知字段、广告开关关闭时的请求和损坏请求保持原样；旧 Worker 入口保留。

未照搬按 `oad` 参数拒绝 initplayback 的规则：本次真实播放样本也携带该参数，不能单凭它区分广告。isinglever/adguard 最新说明仍将 UMP 视为实验功能，其发布模块不启用；本仓库没有将其视为成熟的播放修复。DualSubs 侧重字幕；此次不合入字幕功能。GPL 工具集没有直接复制进 Apache 本机源码。

真实 HAR 仅在本机用于验证，不随公开仓库发布。此前 7 份 browse 响应中有 6 份含广告上报地址，解压后由现有响应脚本处理，相关标记均被移除；加密播放样本缺少客户端配置，不能据此宣称片头或中插广告已解决。新增请求清理是补充措施，不保证服务端停止下发广告。更新后仍需在 Shadowrocket 单独运行时检查播放、后台声音和广告。回退版本为 `7e2d677`。

### 同日微博推广补充

核对 QingRex/LoonKissSurge（`913ec00`）及 zmqcherish/proxy-script（`1d9f51b`）中的微博处理入口，仅参考字段和接口信息，没有复制缺少明确许可证的脚本。自行扩展现有 jq：时间线及卡片补充 `ad_marked=true` 判断，清理 `ad_version_2_weibo` 配置；发现页删除 `data.banner`；评论区仅移除 `ad_marked=true`、`is_ad=true/1`、`promotion.type=ad` 或明确“广告”标签的条目。`ad_from_comment=true` 和普通推荐本身不作为广告依据；用户正常讨论双十一、商品或购物不按关键词删除。

本次 HAR 的四份评论响应没有这些显式广告标记，应完整保留；开屏和独立 `/2/ad/` 广告源已有规则覆盖。发现页横幅及新增广告标记通过构造样本验证，仍需手机实际验收。


本次验证：20 项测试通过；真实 YouTube 的 7 个 gzip browse 请求均移除广告信号参数，其余顶层字段完整保留；真实微博的 3 份关注流和 4 份评论响应正常内容完整保留。请求处理兼容 gzip 原始字节和运行时已解压的字节；仅在确实修改正文时更新相关头部。上述验证不替代手机验收。

## 2026-10-21 抓包补充穿山甲 SDK 阻断与更新注释

依据用户提供的 ProxyPin 真实抓包，核对微博轻享版开屏广告与时间线广告：
- 开屏广告（`weibointl.api.weibo.cn/portal.php?a=get_coopen_ads`）与开屏预加载（`bootpreload.uve.weibo.com`）、商业策略（`biz.weibo.com`）已有模块规则全面覆盖；
- 时间线关注流（`statuses/friends/timeline`）本身不含内置广告，全部信息流广告均由独立接口 `api.weibo.cn/2/ad/weibointl` 注入，已被现有 `^https?:\/\/api\.weibo\.cn\/2\/ad\/ - reject-dict` 规则覆盖；
- 依据抓包中捕获的第三方广告打点，在 `[Rule]` 中补充字节跳动穿山甲 / 火山引擎 SDK 域名精确阻断：`is.snssdk.com`、`log.zijieapi.com`、`mon.zijieapi.com`；
- 构建脚本同步将 `#!update = 2026-10-21` 与更新日期注释注入到合并模块 `AdFilterLocal.sgmodule` 及 `AdFilter.sgmodule` 头部，便于小火箭展示更新状态；
- 依据真机 Shadowrocket 代理日志（18:55 导出），补充友盟统计新后缀阻断：`DOMAIN-SUFFIX,umengcloud.com,REJECT`；实测日志确认时间线广告接口拦截率 100%（8/8 次全部命中 REJECT-DICT）。


## 2026-10-22 关注流“荐读”过滤

用户截图显示关注流插入“荐读”内容。本次在标签字段中补充“荐读／薦讀”，增加 `adType` 标签和 `page_info.actionlog.source == "ad"` 的明确推广判断，并让顶层时间线、卡片内微博及嵌套卡片组采用同一条件。沿用现有接口匹配和其他过滤行为，不依据正文中的购物、皮肤或疾病词汇删帖。

参考 ddgksf2013/Scripts 的 `weibo_json.js` 中字段与结构，自行编写 jq，未整段复制外部脚本；不引入其菜单和个人页调整。截图尚未对应到真实接口响应，标签的实际字段及手机执行效果仍需用户刷新模块后验收。通过样本覆盖荐读、明确广告、普通内容和卡片结构，不能将本地测试视为真机已消除广告。

修改前回退提交：`95be08b`。独立微博和两个合并入口同步更新；YouTube 功能保持原样。
