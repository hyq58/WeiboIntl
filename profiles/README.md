# Shadowrocket 和 Stash 导入

这里仅提供分流和过滤规则。节点、证书、口令以及具体的 Wi-Fi 名称由本机管理。下列链接跟随 main 更新。

## Shadowrocket

已使用带 Wi-Fi 规则脚本的本机配置时，继续订阅[微博与通用过滤](https://raw.githubusercontent.com/hyq58/WeiboIntl/main/AdFilterCombined.sgmodule) 即可，无需更换证书或叠加下方模块。

从头配置时使用以下两个地址，在小火箭中粘贴下载链接。

1. 在「配置」添加 [Shadowrocket.conf](https://raw.githubusercontent.com/hyq58/WeiboIntl/main/profiles/Shadowrocket.conf)。主配置使用本机的 H1、H2、H3 三个节点，在 H 组内自动测速。全局路由选「配置」。
2. 在「配置 → 模块」添加 [WiFi-Filter.sgmodule](https://raw.githubusercontent.com/hyq58/WeiboIntl/main/profiles/WiFi-Filter.sgmodule)。打开「编辑参数」，在 SSID 填写直连 Wi-Fi 名，特殊字符使用 URL 编码。这个模块已经包含微博和通用过滤，请勿与 AdFilterCombined 或其他微博模块同时启用。

模块先过滤广告，再判断当前 Wi-Fi。未填写、无法读取或未命中时，按主配置处理，局域网 192.168.0.0/16 和国内流量直连，其余交给 H。HTTPS 改写需要本机可用的解密证书。详见[小火箭参数说明](https://github.com/LOWERTOP/Shadowrocket#编辑参数)。

## Stash

[安装远程覆写](https://link.stash.ws/install-override/raw.githubusercontent.com/hyq58/WeiboIntl/main/profiles/Stash.stoverride) · [复制原始地址](https://raw.githubusercontent.com/hyq58/WeiboIntl/main/profiles/Stash.stoverride)

使用已有的「场景」策略组及本机节点。在「覆写」导入并启用，不能用作独立 YAML 主配置。覆写替换完整 rules、HTTP 引擎指定列表、解密主机、网址和正文改写以及 HTTP 脚本列表，保留原配置的节点、策略组、SSID 设置和证书。其他自定义规则请先检查冲突。停用覆写即可回到原配置。参见 [Stash 覆写合并规则](https://stash.wiki/configuration/override)。

## 更新

以上入口包含微博、通用广告过滤。小火箭 [YouTube 本机模块](https://raw.githubusercontent.com/hyq58/WeiboIntl/main/YouTubeLocal.sgmodule) 独立提供。来源与许可见 [NOTICE](../NOTICE.md)。

维护时编辑公开的 Shadowrocket.conf 或广告规则源文件。仓库根目录运行 `npm run build` 和 `npm test`，需要 Node.js、Python 3.9+、PyYAML 和 jq。生成器仅使用仓库公开文件。发布后用客户端的模块或覆写更新功能刷新。导入新配置前可保留原配置，避免替换本机参数。
