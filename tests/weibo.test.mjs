import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { weibo } from '../source/weibo.mjs';

const read = name => readFile(new URL('../' + name, import.meta.url), 'utf8');
const entries = ['WeiboIntl.sgmodule', 'AdFilterCombined.sgmodule', 'AdFilter.sgmodule', 'AdFilterLocal.sgmodule'];
const api = 'https://api.weibo.cn/2/';
const portal = 'https://weibointl.api.weibo.cn/portal.php?';
function bodyRules(module) {
  return module.split('\n').filter(line => line.startsWith('http-response-jq ')).map(line => {
    const [, pattern, quoted] = line.match(/^http-response-jq (\S+) '(.+)'$/) || [];
    assert.ok(pattern && quoted, '正文重写规则格式无效');
    return { line, pattern, expression: quoted };
  });
}
function jq(expression, body) {
  const result = spawnSync('jq', ['-c', expression], { input: JSON.stringify(body), encoding: 'utf8' });
  if (result.error?.code === 'ENOENT') throw new Error('微博验证需要维护电脑安装 jq；手机无需安装。');
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

const rules = bodyRules(await read(entries[0]));
function match(url) {
  const found = rules.filter(rule => new RegExp(rule.pattern).test(url));
  assert.equal(found.length, 1, url);
  return found[0];
}

test('独立微博和三个合并入口的全部 jq 表达式可编译', async () => {
  for (const name of entries) {
    const rules = bodyRules(await read(name));
    assert.equal(rules.length, 9);
    for (const rule of rules) {
      // 编译实际发布的表达式，跳过运行，避免无关输入结构引起运行错误。
      jq(`if false then (${rule.expression}) else . end`, {});
    }
  }
});

test('关注流广告标记被过滤，普通内容和未知元数据保持原样', async () => {
  const rule = match(api + 'statuses/friends/timeline');
  for (const path of ['friends/timeline', 'friends_timeline', 'unread_friends_timeline']) {
    assert.ok(new RegExp(rule.pattern).test('https://api.weibo.cn/2/statuses/' + path + '?test=1'));
  }
  // 构造数据只验证现有广告条件；不视为用户实际抓包或完整广告覆盖。
  const normal = { id: 'normal', text: '正常关注内容', promotion: {}, tag_struct: [], other: { n: 23 } };
  const ads = [
    { id: 'label', mblogtypename: '广告' }, { id: 'promotion', promotion: { type: 'ad' } },
    { id: 'marked', ad_marked: true }, { id: 'boolean', is_ad: true }, { id: 'integer', is_ad: 1 },
    { id: 'card', card_type: 19 }, { id: 'auth-title', content_auth_info: { content_auth_title: '广告' } },
    { id: 'tag', tag_struct: [{ tag_name: '广告' }] },
  ];
  const normalCard = { mblog: { id: 'normal-card', text: '正常内容' } };
  const original = { statuses: [normal, ...ads], cards: [{ mblog: { mblogtypename: '广告' } }, normalCard],
    ad: [{ id: 'slot' }], advertises: [{ id: 'insertion' }], trends: [], cursor: 'synthetic', extra: { v: 23 } };
  assert.deepEqual(jq(rule.expression, original), { statuses: [normal], cards: [normalCard], cursor: 'synthetic', extra: { v: 23 } });
  assert.deepEqual(jq(rule.expression, { cursor: 'keep', statuses: [] }), { cursor: 'keep', statuses: [] });
});

test('合并入口使用同一微博规则，当前来源哈希对应修复文件', async () => {
  const source = await read('WeiboIntl.sgmodule');
  assert.equal(source, weibo);
  for (const name of entries) {
    const mod = await read(name);
    assert.ok(mod.includes('AND,((PROTOCOL,UDP),(DEST-PORT,443)),REJECT-NO-DROP'), name + ' 缺少裸 IP QUIC 阻断');
    assert.ok(mod.includes('DOMAIN,dns.weibo.cn,REJECT'), name + ' 缺少微博 HTTPDNS 阻断');
  }
  for (const name of entries.slice(1)) {
    const combined = await read(name);
    assert.deepEqual(bodyRules(combined), bodyRules(source));
    for (const line of source.split('\n').filter(l => /^(?:#!update|DOMAIN|AND,|\^http|hostname)/.test(l))) {
      assert.ok(combined.includes(line), name + ' 缺少 ' + line);
    }
    if (name === 'AdFilterCombined.sgmodule') {
      assert.doesNotMatch(combined, /youtube|googlevideo/i);
      assert.match(combined, /# iFansClub ADBlock\namap_response=/);
    }
  }
  const metadata = JSON.parse(await read('sources.json'));
  assert.equal(createHash('sha256').update(source).digest('hex'), metadata.weibo.currentSha256);
});

test('荐读和明确广告在时间线、卡片及嵌套卡片组一致过滤，不扫描正文和转发内容', async () => {
  const rule = match(api + 'statuses/friends/timeline');
  const normal = { id: 'normal', text: '荐读：双十一、痘痘和疤痕的正常讨论',
    page_info: { actionlog: { source: 'organic' } },
    retweeted_status: { mblogtypename: '荐读', text: '保留转发内容' } };
  const ads = [
    { mblogtypename: '荐读' }, { mblogtypename: '薦讀' },
    { content_auth_info: { content_auth_title: '荐读' } },
    { tag_struct: [{ tag_name: '荐读' }] }, { adType: '荐读' },
    { page_info: { actionlog: { source: 'ad' } } },
    { is_ad: 1 }, { is_ad: true }, { ad_marked: true },
  ];
  const normalCard = { card_type: 9, mblog: normal, unknown: '保留' };
  const group = { card_type: 11, card_group: [...ads.map(mblog => ({ mblog })), normalCard] };
  const input = { statuses: [...ads, normal], cards: [...ads.map(mblog => ({ mblog })),
    { adType: '荐读' }, normalCard, group], cursor: 17, extra: '保留分页和未知字段' };
  assert.deepEqual(jq(rule.expression, input), { ...input, statuses: [normal],
    cards: [normalCard, { ...group, card_group: [normalCard] }] });
  assert.deepEqual(jq(rule.expression, { statuses: null, cards: [], extra: 17 }),
    { statuses: null, cards: [], extra: 17 });
  assert.deepEqual(jq(rule.expression, { statuses: [{ tag_struct: null }, normal] }),
    { statuses: [{ tag_struct: null }, normal] });
});


test('评论区仅移除明确广告标记，推荐内容、原微博和分页保留', async () => {
  const source = await read('WeiboIntl.sgmodule');
  const rule = bodyRules(source).find(rule => rule.pattern.includes('build_comments'));
  assert.ok(new RegExp(rule.pattern).test('https://api.weibo.cn/2/comments/build_comments?test=1'));
  const normal = [{ type: 0, data: { text: '正常评论', ad_marked: false } },
    { type: 1, data: { text: '推荐内容', ad_from_comment: true, ad_marked: false } },
    { type: 99, extra: '未知结构' }];
  const ads = [{ data: { ad_marked: true } }, { data: { is_ad: 1 } },
    { data: { promotion: { type: 'ad' } } }, { data: { mblogtypename: '广告' } }];
  const original = { status: { text: '原微博' }, datas: [...normal, ...ads], max_id: 23, total_number: 99 };
  assert.deepEqual(jq(rule.expression, original), { ...original, datas: normal });
  assert.deepEqual(jq(rule.expression, { unknown: '保留' }), { unknown: '保留' });
});

test('发现页移除横幅，保留搜索与未知字段，缺少 data 时保持原样', async () => {
  const rule = match(portal + 'a=trends');
  assert.deepEqual(jq(rule.expression, { data: { banner: [{ id: 'promo' }], order: ['search_topic', 'banner'], search_topic: { text: '搜索' }, unknown: 23 } }),
    { data: { order: ['search_topic'], search_topic: { text: '搜索' }, unknown: 23 } });
  assert.deepEqual(jq(rule.expression, { unknown: 23 }), { unknown: 23 });
});

test('仅首页、关注和分组流过滤未关注作者，转发只看外层，保留本人和关系未知的微博', () => {
  const stranger = { user: { following: false }, text: '未关注的直发' };
  const kept = [
    { user: { following: true }, text: '你可能感兴趣，推荐一篇文章', retweeted_status: { ...stranger, is_ad: 1 } },
    { user: { following: 1 }, text: '关注的人' },
    { user: { following: false, is_self: true } }, { is_me: 1, user: { following: 0 } },
    { user: { following: null } }, { user: {} }, { id: '未知作者' },
    { user: { following: true }, ad_state: 1 }, { ad_state: 1, mark: 'WeiboADNatural' },
  ];
  const removed = [stranger, { user: { following: 0 } }, { user: { following: '0' } },
    { title: { text: '为你推荐' } }, { title: { text: '你可能感兴趣的微博' } },
    { title: { text: '他关注的人也关注' } }, { is_ad_card: 1 }, { ads_material_info: { is_ads: true } },
    { mblogtypename: '推广' }, { adType: '推廣' }, { type: 'ad' }, { ad_state: 1 }];
  const feed = { statuses: [...removed, ...kept], since_id: '987654321012345678', cursor: { next: 47 } };
  for (const path of ['statuses/friends/timeline', 'statuses/friends_timeline', 'statuses/unread_friends_timeline',
    'statuses/container_timeline', 'statuses/container_timeline_unread', 'groups/timeline']) {
    const { expression } = match(api + path + '?page=2');
    assert.deepEqual(jq(expression, feed), { ...feed, statuses: kept }, path);
  }
});

test('新版 items、混合分组和卡片保留顺序与分页，不深入正常帖的附件', () => {
  const rule = match(api + 'statuses/unread_friends_timeline');
  const normal = { category: 'feed', data: { user: { following: true }, items: [{ is_ad: 1 }] } };
  const ad = { category: 'feed', data: { is_ad_card: 1 } };
  const stranger = { category: 'feed', status: { user: { following: false } } };
  const mixed = { category: 'group', title: '分组', items: [stranger, normal, ad, { category: 'unknown' }] };
  const items = [normal, ad, stranger, mixed, { category: 'group', items: [ad] },
    { category: 'group', trend_name: 'super_topic_recommend_card', items: [normal] },
    { category: 'group', trend_name: 'recommend_video_card' },
    { category: 'group', items: [{ data: { desc: '可能感兴趣的人' } }] },
    { mblog: { ads_material_info: { is_ads: true } } }, { category: 'group', items: [] }];
  const expected = [normal, { ...mixed, items: [normal, { category: 'unknown' }] }, items.at(-1)];
  const result = jq(rule.expression, { items, moreInfo: { next: 'cursor' } });
  assert.deepEqual(result, { items: expected, moreInfo: { next: 'cursor' } });
  assert.deepEqual(jq(rule.expression, result), result);
});

test('热榜、话题、搜索、卡片、视频与转发列表保留未关注作者，只按各自的广告条件过滤', () => {
  const post = { user: { following: false }, text: '广告推广讨论', retweeted_status: { is_ad: true } };
  const normal = { category: 'feed', data: post };
  const ad = { category: 'feed', data: { is_ad_card: 1 } };
  for (const path of ['statuses/unread_hot_timeline', 'statuses/container_timeline_hot',
    'statuses/container_timeline_topic', 'statuses/container_timeline_topicpage', 'statuses/unread_topic_timeline',
    'search/container_timeline', 'search/container_discover', 'statuses/video_mixtimeline', 'video/flow_video_list',
    'video/flow_stream', 'video/full_screen_stream', 'video/tiny_stream_video_list']) {
    const { expression } = match(api + path);
    assert.deepEqual(jq(expression, { items: [normal, ad, { status: { is_ad: true } }] }), { items: [normal] }, path);
  }
  const card = { mblog: post, card_type: 19 };
  const promoted = { mblog: { ad_marked: true } };
  const group = { card_group: [promoted, card, { card_type: 42, title_extra_text: '广告' }] };
  const cards = { cards: [promoted, card, group, { card_group: [promoted] }], trends: ['保留'], page: 2 };
  assert.deepEqual(jq(match(api + 'cardlist?aid=1').expression, cards),
    { ...cards, cards: [card, { card_group: [card] }] });
  const reposts = { reposts: [post, { is_ad: true }], hot_reposts: [{ mblogtypename: '推广' }, post], next: 7 };
  assert.deepEqual(jq(match(api + 'statuses/repost_timeline').expression, reposts),
    { ...reposts, reposts: [post], hot_reposts: [post] });
});

test('评论外层、正文和根评论的广告标记均生效，普通推荐和被评论原帖保持原样', () => {
  const keep = { user: { following: false }, ad_from_comment: true, adType: '推荐', text: '广告' };
  const wrapped = { data: keep, type: 1 };
  const body = { status: { is_ad: 1 }, datas: [wrapped, { adType: '广告', data: {} }, { data: { is_ad_card: 1 } }],
    comments: [keep, { is_ad: true }], root_comments: [{ ads_material_info: { is_ads: true } }, keep], max_id: 4 };
  for (const path of ['comments/build_comments', 'comments/mix_comments']) {
    assert.deepEqual(jq(match(api + path).expression, body),
      { ...body, datas: [wrapped], comments: [keep], root_comments: [keep] });
  }
});

test('启动和开屏只修改广告配置，搜索话题支持数组和卡片两种响应', () => {
  const data = { vip_info: { is_vip: 0 }, extra: 23 };
  const openRule = match(portal + 'lang=zh&a=open_app&ct=feed').expression;
  const open = jq(openRule, { data: { ...data, httpdns_enable_ios: 1, detail_banner_ad: [{}], cytad_show_max_count: 3, uve_feed_ad: 1 } });
  assert.deepEqual(open.data.detail_banner_ad, []);
  assert.equal(open.data.cytad_show_max_count, 0);
  assert.equal(open.data.uve_feed_ad, 0);
  assert.equal(open.data.httpdns_enable_ios, 0);
  for (const [k, v] of Object.entries(data)) assert.deepEqual(open.data[k], v);
  const openBool = jq(openRule, { data: { ...data, httpdns_enable_ios: true } });
  assert.equal(openBool.data.httpdns_enable_ios, false);
  for (const [k, v] of Object.entries(data)) assert.deepEqual(openBool.data[k], v);
  const openNoHttpdns = jq(openRule, { data: { ...data } });
  assert.equal(Object.hasOwn(openNoHttpdns.data, 'httpdns_enable_ios'), false);
  for (const [k, v] of Object.entries(data)) assert.deepEqual(openNoHttpdns.data[k], v);
  const splash = jq(match(portal + 'a=get_coopen_ads').expression, { data: { ...data, display_ad: 1, ad_list: [{}] } });
  assert.equal(splash.data.display_ad, 0);
  assert.deepEqual(splash.data.ad_list, []);
  assert.deepEqual(splash.data.vip_info, data.vip_info);
  assert.equal(splash.data.extra, 23);
  const topic = { type: 'topic', text: '广告', promotion: {} };
  const cards = [{ type: 'searchtop' }, topic, { type: 'ad' }, { is_ad: 1 }];
  for (const action of ['search_topic', 'trends']) {
    const { expression } = match(portal + 'ct=feed&a=' + action);
    assert.deepEqual(jq(expression, { data: { search_topic: { cards } } }),
      { data: { search_topic: { cards: [topic] } } });
  }
  assert.deepEqual(jq(match(portal + 'a=search_topic').expression, { data: cards }), { data: [topic] });
  const user = { data: { cards: [{ items: [{ type: 'personal_vip' }, topic] }, { unknown: true }] } };
  assert.deepEqual(jq(match(portal + 'a=user_center').expression, user),
    { data: { cards: [{ items: [topic] }, { unknown: true }] } });
});

test('路径和参数完整匹配，不影响登录、私信、主页、播放与相邻路径', () => {
  const rewrites = weibo.split('\n').filter(l => l.startsWith('^http')).map(l => new RegExp(l.split(' ')[0]));
  for (const url of [portal + 'ct=feed&a=get_searching_info&x=1', api + 'ad/weibointl?pos=3']) {
    assert.equal(rewrites.filter(re => re.test(url)).length, 1);
  }
  const all = [...rewrites, ...rules.map(r => new RegExp(r.pattern))];
  for (const url of [api + 'account/login', api + 'profile/container_timeline', api + 'direct_messages/user_list',
    api + 'groups/allgroups/v2', api + '!/multimedia/playback/batch_get', api + 'statuses/longtext_show_batch',
    api + 'statuses/friends/timeline_extra', api + 'statuses/container_timeline_unknown', api + 'cardlist/other',
    portal + 'data=open_app', portal + 'a=open_app_extra', portal + 'a=show&qa=get_coopen_ads',
    portal + 'a=get_searching_info_more', portal + 'a=show&key=a=get_searching_info', portal + 'a=get_user_preference',
    'https://api.weibo.cn.example.org/2/statuses/friends/timeline']) {
    assert.equal(all.some(re => re.test(url)), false, url);
  }
});

test('异常结构和未知字段不会吞掉整页，每条规则只产生一个响应', () => {
  const inputs = [null, false, 0, 'error', [], {}, { data: null }, { data: 1 }, { data: 'error' },
    { data: [null, 'unknown', { type: 'keep' }] }, { error: 'failed', data: false }];
  for (const { expression } of rules) {
    const replies = jq('map(' + expression + ')', inputs);
    assert.deepEqual(replies, inputs);
  }
  for (const action of ['trends', 'search_topic']) {
    const body = { data: { search_topic: 'unknown', extra: 1 } };
    assert.deepEqual(jq(match(portal + 'a=' + action).expression, body), body);
  }
  const normal = [null, 'unsupported', 4, { promotion: 1, tag_struct: ['x'], user: false, title: { text: 17 },
    page_info: 'unknown', content_auth_info: [], ads_material_info: false, is_ad: 0 }];
  const body = { statuses: [...normal, { is_ad: 1 }], cards: normal, items: normal, unknown: 17 };
  assert.deepEqual(jq(match(api + 'statuses/friends/timeline').expression, body), { ...body, statuses: normal });
});
