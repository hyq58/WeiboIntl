// 仅在构建时拼装规则。小火箭直接执行各条独立的 jq，不加载远程微博脚本。
const api = path => String.raw`^https?:\/\/api\.weibo\.cn\/2\/(?:${path})(?:\?|$)`;
const portal = action => String.raw`^https?:\/\/weibointl\.api\.weibo\.cn\/portal\.php\?(?:[^&]*&)*a=${action}(?:&|$)`;
function response(pattern, expression) {
  const jq = expression.split('\n').map(line => line.trim()).filter(Boolean).join(' ');
  return `http-response-jq ${pattern} '${jq}'`;
}

// 不把非空的 promotion、评论来源、正文、转发原文当成广告标记。
const ad = `
  def ad:
    type == "object" and (
      .type == "ad" or .is_ads == true or
      any((.ad_marked, .is_ad, .is_ad_card, .ads_material_info.is_ads?); IN(true, 1)) or
      (.promotion.type? // "") == "ad" or (.page_info.actionlog?.source? // "") == "ad" or
      any((.mblogtypename, .adType, .content_auth_info.content_auth_title?, .title_extra_text);
        IN("广告","廣告","推广","推廣","热推","熱推"))
    );
`;

// 沿用时间线的荐读、推荐和标签判断，不把这些条件套用到搜索结果和评论。
const promo = `
  def promo:
    type == "object" and (
      .card_type == 19 or
      any((.mblogtypename, .adType, .content_auth_info.content_auth_title?);
        IN("荐读","薦讀","推荐","推薦")) or
      any(.tag_struct[]?.tag_name?; IN("广告","廣告","推广","推廣","热推","熱推","推荐","推薦","荐读","薦讀"))
    );
`;

// 关注关系只读本条发布者。自己的微博和关系未知的微博不因缺少关注标记被删。
const following = `
  def inserted:
    type == "object" and (
      ((any((.is_self, .is_me, .user.is_self?, .user.is_me?); IN(true, 1, "1")) | not) and
        (any(.user.following?; IN(false, 0, "0", "false")) or
          (.ad_state == 1 and (any(.user.following?; IN(true, 1, "1", "true")) | not) and
            (any(.mark | strings; contains("WeiboADNatural")) | not)))) or
      (.category == "group" and (
        (.trend_name | IN("super_topic_recommend_card","recommend_video_card")) or
        (.items[0]?.data?.desc? // "") == "可能感兴趣的人")) or
      any(.title.text? | strings; test("^(为你推荐|為你推薦|你可能感兴趣|你可能感興趣|热推|熱推)|的人也(关注|關注)$"))
    );
`;

// 仅沿已知卡片组和信息流分组下钻。混合组保留原顺序，过滤后才变空的组一起移除。
function feed(kind) {
  const timeline = kind !== 'other';
  const strict = kind === 'following';
  return `
    ${ad}
    ${timeline ? promo : ''}
    ${strict ? following : ''}
    def drop: ad${timeline ? ' or promo' : ''}${strict ? ' or inserted' : ''};
    def entry:
      if type != "object" then .
      elif any((., .mblog, .data, .status); drop) then empty
      else
        if (.card_group | type) == "array" and (.card_group | length) > 0
          then .card_group |= map(entry) | select((.card_group | length) > 0) end |
        if .category == "group" and (.items | type) == "array" and (.items | length) > 0
          then .items |= map(entry) | select((.items | length) > 0) end
      end;
    if type == "object" then
      ${timeline ? 'del(.ad, .advertises, .trends, .ad_version_2_weibo) |' : ''}
      reduce ("statuses", "cards", "items", "reposts", "hot_reposts") as $k
        (.; if (.[$k] | type) == "array" then .[$k] |= map(entry) end)
    end
  `;
}

const comments = `
  ${ad}
  if type == "object" then
    reduce ("datas", "root_comments", "comments") as $k
      (.; if (.[$k] | type) == "array" then .[$k] |= map(select(any((., .data?); ad) | not)) end)
  end
`;

const topics = `
  ${ad}
  def clean_topics:
    if (.[0].type? // "") == "searchtop" then del(.[0]) end |
    map(select(ad | not));
  def clean_cards:
    if (.data.search_topic | type) == "object" and (.data.search_topic.cards | type) == "array"
      then .data.search_topic.cards |= clean_topics end;
`;

const home = String.raw`statuses\/(?:unread_)?(?:friends[\/_]|container_)?timeline|statuses\/container_timeline_unread|groups\/timeline`;
const hot = String.raw`statuses\/(?:(?:unread_)?hot_timeline|unread_topic_timeline|container_timeline_(?:hot|topic|topicpage))`;
const other = String.raw`cardlist|search\/container_(?:timeline|discover)|statuses\/(?:video_mixtimeline|repost_timeline)|video\/(?:flow_video_list|flow_stream|full_screen_stream|tiny_stream_video_list)`;

export const weibo = String.raw`#!name = WeiboIntl
#!desc = 微博轻享版/国际版去广告，关注流过滤未关注作者和插入推荐，保留关注者的转发。
#!author = iab0x00, kokoryh, Antigravity, hyq58
#!url = https://raw.githubusercontent.com/hyq58/WeiboIntl/main/WeiboIntl.sgmodule
#!update = 2026-12-14

# 自动生成。请修改 source/weibo.mjs 后运行 npm run build。

[Rule]
# 0. 禁用 QUIC（含裸 IP UDP 443）并阻断微博自带 HTTPDNS，防止 Wi-Fi / 直连 IP 绕过域名规则与本机 MITM
AND,((PROTOCOL,UDP),(DEST-PORT,443)),REJECT-NO-DROP
AND,((DOMAIN,api.weibo.cn),(PROTOCOL,UDP)),REJECT
AND,((DOMAIN,weibointl.api.weibo.cn),(PROTOCOL,UDP)),REJECT
DOMAIN,dns.weibo.cn,REJECT
# 1. 微博官方第一方开屏与商业广告（实锤捕获 bootpreload, bootrealtime, adimg, adstrategy, vs.biz）
DOMAIN-SUFFIX,uve.weibo.com,REJECT
DOMAIN-SUFFIX,biz.weibo.com,REJECT
DOMAIN-SUFFIX,umeng.com,REJECT
DOMAIN-SUFFIX,umengcloud.com,REJECT

# 2. 封杀轻享版调用的第三方聚合广告兜底联盟（抓包捕获之广点通/快手/申石/趣头条/爱点击/触控等竞价SDK）
DOMAIN-SUFFIX,gdt.qq.com,REJECT
DOMAIN-SUFFIX,ugdtimg.com,REJECT
DOMAIN-SUFFIX,tfogc.com,REJECT
DOMAIN-SUFFIX,aiclk.com,REJECT
DOMAIN-SUFFIX,shenshiads.com,REJECT
DOMAIN-SUFFIX,qttunion.com,REJECT
DOMAIN-SUFFIX,1sapp.com,REJECT
DOMAIN,open.e.kuaishou.com,REJECT
DOMAIN,api.touch-moblie.com,REJECT
DOMAIN,s.adxvip.com,REJECT
DOMAIN-SUFFIX,guanggao-prod.cn-shanghai.log.aliyuncs.com,REJECT

# 3. 2026-10-16 DNS 日志补充：与微博请求时间相邻的广告候选，采用精确域名阻断。
# DNS 正常解析不等于广告已展示；手机效果仍需更新模块后验收。
DOMAIN,df.tanx.com,REJECT
DOMAIN,ef-dongfeng.tanx.com,REJECT
DOMAIN,rdstat.tanx.com,REJECT
DOMAIN,sdk.e.qq.com,REJECT
DOMAIN,sdkquic.e.qq.com,REJECT
DOMAIN,p66-ad.adkwai.com,REJECT

# 4. 2026-10-21 抓包补充：字节跳动穿山甲 SDK 配置与打点
DOMAIN,is.snssdk.com,REJECT
DOMAIN,log.zijieapi.com,REJECT
DOMAIN,mon.zijieapi.com,REJECT

[URL Rewrite]
# 搜索默认推广词和独立广告请求
${portal('get_searching_info')} - reject-dict
^https?:\/\/api\.weibo\.cn\/2\/ad\/ - reject-dict

[Body Rewrite]
# 关注、首页和分组流按外层作者过滤，转发原文保持不变。
${response(api(home), feed('following'))}

# 热门和话题流沿用推广标签过滤，允许未关注的作者。
${response(api(hot), feed('hot'))}

# 独立卡片、搜索、视频列表和转发列表只剔除明确广告。
${response(api(other), feed('other'))}

# 清空开屏广告和各场景的插入槽位。
${response(portal('get_coopen_ads'), `
  if type == "object" and (.data | type) == "object" then
    .data += {"ad_list":[],"pic_ad":[],"gdt_video_ad_ios":[],"display_ad":0,
      "ad_ios_id":null,"app_ad_ios_id":null,"reserve_ad_ios_id":"","reserve_app_ad_ios_id":"",
      "ad_duration":604800,"ad_cd_interval":604800,"ad_type":"","spare_ad_type":"","close_cyt":1,
      "uve_ad_scene_insert_normal":"","uve_ad_scene_insert_search":"","uve_ad_scene_insert_video":"",
      "uve_ad_scene_insert_hot":"","uve_ad_scene_insert_comment":""}
  end
`)}

# 关闭启动配置中的广告开关与 iOS HTTPDNS，清空详情横幅。
${response(portal('open_app'), `
  if type == "object" and (.data | type) == "object" then
    .data += {"new_ad_status_timeline":0,"new_ad_status_hot":0,"new_ad_status_search":0,
      "uve_feed_ad":0,"uve_feed_ad_block":1,"uve_hot_ad":0,"ad_cyt_regist_enable":0} |
    if (.data.detail_banner_ad | type) == "array" then .data.detail_banner_ad = [] end |
    if (.data.cytad_show_max_count | type) == "number" then .data.cytad_show_max_count = 0 end |
    if (.data.httpdns_enable_ios | type) == "number" then .data.httpdns_enable_ios = 0
    elif (.data.httpdns_enable_ios | type) == "boolean" then .data.httpdns_enable_ios = false end
  end
`)}

# 发现页横幅和搜索话题内的推广卡片
${response(portal('trends'), `
  ${topics}
  if type == "object" and (.data | type) == "object" then
    del(.data.banner) | if (.data.order | type) == "array" then .data.order = ["search_topic"] end | clean_cards
  end
`)}
${response(portal('search_topic'), `
  ${topics}
  if type == "object" then
    if (.data | type) == "array" then .data |= clean_topics
    elif (.data | type) == "object" then clean_cards end
  end
`)}

# 个人中心仅去除 VIP 营销项。
${response(portal('user_center'), `
  if type == "object" and (.data | type) == "object" and (.data.cards | type) == "array" then
    .data.cards |= map(if type == "object" and (.items | type) == "array" and (.items | length) > 0 then
      .items |= map(select(type != "object" or .type != "personal_vip")) | select((.items | length) > 0) end)
  end
`)}

# 评论不按关注关系或 ad_from_comment 删除。
${response(api(String.raw`comments\/(?:build_comments|mix_comments)`), comments)}

[MITM]
hostname = %APPEND% api.weibo.cn, weibointl.api.weibo.cn
`;
