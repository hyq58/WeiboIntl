// Shadowrocket 规则脚本。通过配置的 argument 传入经 URL 编码的 Wi-Fi 名称。
// 仅匹配当前连接。无法读取名称时继续执行后面的分流规则。
(function () {
    var matched = false;
    try {
        var wifi = $network.wifi;
        if (wifi && typeof wifi.ssid === "string" && wifi.ssid && typeof $argument === "string") {
            matched = wifi.ssid === decodeURIComponent($argument);
        }
    } catch (e) {
        matched = false;
    }
    $done({matched: matched});
})();
