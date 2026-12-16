"""仅使用仓库内的公开模块和规则生成两端的订阅文件。"""
import argparse
from pathlib import Path
import re
import subprocess
import yaml

repo = Path(__file__).resolve().parents[1]
profiles = repo / 'profiles'
base = 'https://raw.githubusercontent.com/hyq58/WeiboIntl'
parser = argparse.ArgumentParser()
parser.add_argument('--check', action='store_true')
args = parser.parse_args()
if not __debug__:
    raise SystemExit('请使用启用校验的 Python 解释器')


def output(name, text):
    path = profiles / name
    assert not path.is_symlink()
    if args.check:
        if path.read_text() != text:
            raise SystemExit(f'{name} 与公开源不一致，请重新生成')
    else:
        path.write_text(text)


def sections(path):
    data = {}
    for line in path.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith('#'):
            continue
        if line.startswith('['):
            key = line.strip('[]')
            data[key] = []
        else:
            data[key].append(line)
    return data


src = repo / 'AdFilterCombined.sgmodule'
module = sections(src)
assert set(module) == {'Rule', 'URL Rewrite', 'Body Rewrite', 'Script', 'MITM'}
assert len(module['MITM']) == 1 and module['MITM'][0].startswith('hostname = %APPEND% ')
template = sections(profiles / 'Shadowrocket.conf')
assert set(template) == {'General', 'Proxy Group', 'Rule'}
routing = template['Rule']
assert routing[-1] == 'FINAL,H'

# 先处理广告拦截，再判断 Wi-Fi，避免直连规则抢先匹配。
wifi = src.read_text()
wifi = re.sub(r'^#!name = .*', '#!name = Wi-Fi 分流与微博、通用过滤', wifi, flags=re.M)
wifi = re.sub(r'^#!desc = .*', '''#!desc = 在编辑参数中填写直连 Wi-Fi，其他网络按主配置分流。不要叠加其他微博模块。
#!arguments=SSID:
#!arguments-desc=SSID 为直连 Wi-Fi 名称，含特殊字符时请先做 URL 编码。留空时按主配置分流。''', wifi, flags=re.M)
wifi = wifi.replace(f'{base}/main/AdFilterCombined.sgmodule', f'{base}/main/profiles/WiFi-Filter.sgmodule')
wifi = wifi.replace('[URL Rewrite]', 'SCRIPT,HomeWiFi,DIRECT\n\n[URL Rewrite]')
script = base + '/f86c48c5264fb082be3b1fc15200ce2ac0320e6c/scripts/wifi-ssid.js'
wifi = wifi.replace('[Script]', '[Script]\nHomeWiFi = type=rule,script-path=' + script +
                    ',argument={{{SSID}}},engine=jsc,timeout=1,enable=true')
assert wifi.count('SCRIPT,HomeWiFi,DIRECT') == wifi.count('argument={{{SSID}}}') == 1

rules = [r.removesuffix(',extended-matching').replace('(PROTOCOL,UDP)', '(NETWORK,udp)')
         for r in module['Rule']]
assert all(r.endswith(',REJECT') for r in rules)
rules += [r.replace(',H,', ',场景,') for r in routing[:-1]] + ['MATCH,场景']
rewrites = []
for entry in module['URL Rewrite']:
    pattern, action = entry.split()[0], entry.split()[-1]
    assert action in ('reject', 'reject-img', 'reject-dict', 'reject-200')
    re.compile(pattern)
    rewrites.append(f'{pattern} - {action}')
bodies = []
for entry in module['Body Rewrite']:
    pattern, expr = re.fullmatch(r"http-response-jq (\S+) '(.+)'", entry).groups()
    re.compile(pattern)
    subprocess.run(['jq', '-n', 'if false then (' + expr + ') else null end'],
                   check=True, stdout=subprocess.DEVNULL)
    bodies.append(f'{pattern} response-jq {expr}')
scripts, providers = [], {}
for line in module['Script']:
    name, opts = line.split('=', 1)
    opts = dict(part.split('=', 1) for part in re.split(r',(?=[a-z-]+=)', opts))
    assert opts['type'] == 'http-response' and opts['requires-body'] == '1'
    assert re.fullmatch(r'https://raw\.githubusercontent\.com/akiralereal/shadowrocket-toolkit/[a-f0-9]{40}/scripts/[a-z-]+\.js', opts['script-path'])
    re.compile(opts['pattern'])
    spec = {'name': name, 'match': opts['pattern'], 'type': 'response', 'require-body': True,
            'binary-mode': opts.get('binary-body-mode') == '1'}
    if 'argument' in opts:
        spec['argument'] = opts['argument']
    providers[name] = {'url': opts['script-path'], 'interval': 86400}
    scripts.append(spec)
hosts = module['MITM'][0].split('%APPEND% ')[1].split(', ')
http = {'force-http-engine': ['*:80','118.178.168.156:8091','47.111.8.123:8091'],
        'mitm': hosts, 'url-rewrite': rewrites, 'body-rewrite': bodies, 'script': scripts}
assert all((rules, rewrites, bodies, scripts, hosts)) and len(scripts) == len(providers)
# 只替换本套配置的规则和改写数组，保留原有策略组、节点和本机证书。
override = {'name': '分流与微博、通用过滤', 'desc': '适用于已有场景策略组的配置，替换整套规则和改写列表。',
            'rules': rules, 'http': http, 'script-providers': providers}
text = yaml.safe_dump(override, allow_unicode=True, sort_keys=False, width=100000)
text = re.sub(r'^(rules|  force-http-engine|  mitm|  url-rewrite|  body-rewrite|  script):$',
              r'\1: #!replace', text, flags=re.M)
assert text.count('#!replace') == 6 and yaml.safe_load(text) == override
text = '# 来源与许可 https://github.com/hyq58/WeiboIntl/blob/main/NOTICE.md\n' + text
output('WiFi-Filter.sgmodule', wifi)
output('Stash.stoverride', text)
print(f'公开配置已核对，{len(rules)} 条规则，{len(rewrites)} 条网址改写，{len(bodies)} 条正文改写。')
