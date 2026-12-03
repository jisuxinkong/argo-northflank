const express = require("express");
const app = express();
const axios = require("axios");
const os = require('os');
const fs = require("fs");
const path = require("path");
const { promisify } = require('util');
const exec = promisify(require('child_process').exec);
const UPLOAD_URL = process.env.UPLOAD_URL || '';      // 节点或订阅自动上传地址,需填写部署Merge-sub项目后的首页地址,例如：https://merge.xxx.com
const PROJECT_URL = process.env.PROJECT_URL || '';    // 需要上传订阅或保活时需填写项目分配的url,例如：https://google.com
const AUTO_ACCESS = process.env.AUTO_ACCESS || false; // false关闭自动保活，true开启,需同时填写PROJECT_URL变量
const FILE_PATH = process.env.FILE_PATH || '.tmp';   // 运行目录,sub节点文件保存目录
// 文件输出开关：true = 现状（sub.txt/list.txt 落盘，运行文件 90s 后删除）；
// false = 隐藏模式（订阅文件不落盘，二进制/配置/日志在进程启动后立即删除，.tmp 目录最终不残留文件。
// Linux 上运行中的二进制被 unlink 后 inode 保留到进程退出，不影响功能；Windows 本机删除运行中的 exe 会失败，按 best-effort 忽略）
const ENABLE_FILE_OUTPUT = true;
let lastSubTxt = ''; // 订阅内容内存副本：uploadNodes 与订阅路由改用此变量，避免依赖落盘的 list.txt
const SUB_PATH = process.env.SUB_PATH || 'klaiwqonicnioqiqwoeuouqoihisoncxoicxqnoiiiqwincniasalksjlkjoiqnc';       // 订阅路径
const PORT = process.env.SERVER_PORT || process.env.PORT || 3000;        // http服务订阅端口
const UUID = process.env.UUID || '79685205-543d-4de9-8fb1-80cffb29113c'; // 使用哪吒v1,在不同的平台运行需修改UUID,否则会覆盖
const NEZHA_SERVER = process.env.NEZHA_SERVER || '';        // 哪吒v1填写形式: nz.abc.com:8008  哪吒v0填写形式：nz.abc.com
const NEZHA_PORT = process.env.NEZHA_PORT || '';            // 使用哪吒v1请留空，哪吒v0需填写
const NEZHA_KEY = process.env.NEZHA_KEY || '';              // 哪吒v1的NZ_CLIENT_SECRET或哪吒v0的agent密钥
const ARGO_DOMAIN = process.env.ARGO_DOMAIN || 'north.ddzz.ccwu.cc';          // 固定隧道域名,留空即启用临时隧道
const ARGO_AUTH = process.env.ARGO_AUTH || 'eyJhIjoiZDFkZWQxNDk1OTJjMTc4NTMzNWE1NTZmODZiOWE3YzEiLCJ0IjoiZDhhZmJhMzQtMWExNy00Mjk3LTk0NWQtZGUzY2MyMGU4ODMxIiwicyI6Ik1XWm1NakF3T0dZdE5EZGlNeTAwWlRkaExUaGpNR0V0TldJMVpXRm1NV0V3TW1JeiJ9';              // 固定隧道密钥json或token,留空即启用临时隧道,json获取地址：https://json.zone.id
const ARGO_PORT = process.env.ARGO_PORT || 8001;            // 固定隧道端口,使用token需在cloudflare后台设置和这里一致
const CFIP = process.env.CFIP || 'saas.sin.fan';            // 节点优选域名或优选ip  
const CFPORT = process.env.CFPORT || 2096;                   // 节点优选域名或优选ip对应的端口
const NAME = process.env.NAME || 'Instabox';                        // 节点名称
const SS_METHOD = process.env.SS_METHOD || 'chacha20-ietf-poly1305'; // Shadowsocks encryption method
const SS_PASSWORD = process.env.SS_PASSWORD || UUID;              // Shadowsocks password
const PREFERRED_PORTS = [443, 2053, 2083, 2087, 2096, 8443]; // Cloudflare 官方支持的 HTTPS 端口
const PREFERRED_DOMAINS = [
  'saas.sin.fan',
  'www.wto.org',
  'cloudflare.com',
  'www.cloudflare.com',
  'api.cloudflare.com',
  'speed.cloudflare.com',
  'developers.cloudflare.com',
  'dash.cloudflare.com',
  'blog.cloudflare.com',
  'radar.cloudflare.com',
  'workers.cloudflare.com',
  'pages.cloudflare.com',
  'www.visa.com',
  'www.visa.com.sg',
  'www.visa.com.hk',
  'www.visa.com.tw',
  'www.visa.co.jp',
  'www.digitalocean.com',
  'www.shopify.com',
  'checkout.shopify.com',
  'ip.sb',
  'skk.moe',
  'japan.com',
  'malaysia.com',
  'singapore.com',
  'cdn.2020111.xyz',
  'cf.090227.xyz',
  'cf.877774.xyz',
  'cdns.doon.eu.org',
  'xn--b6gac.eu.org',
  "cloudflare.idc.rocks",
  // --- 增量优选域名 (分析补充) ---
  'cloudflare.182682.xyz',     // 微测网 (WeTest) 官方自动优选 (HKG/大带宽)
  'cm.cloudflare.182682.xyz',  // 移动专属优选 (CMI 直连低延迟)
  'cu.cloudflare.182682.xyz',  // 联通专属优选 (4837/9929 优质出口)
  'ct.cloudflare.182682.xyz',  // 电信专属优选 (避开晚高峰拥堵)
  'bestcf.030101.xyz',         // 社区常青优质节点源
  'cm.030101.xyz',             // 030101 移动优化
  'cu.030101.xyz',             // 030101 联通优化
  'ct.030101.xyz',             // 030101 电信优化
  'cm.090227.xyz',             // Coinbase 企业 CDN 移动分流
  'cu.090227.xyz',             // Coinbase 企业 CDN 联通分流
  'ct.090227.xyz',             // Coinbase 企业 CDN 电信分流
  'icook.hk',                  // 爱料理香港站 (亚太低延迟大带宽)
  'icook.tw',                  // 爱料理台湾站 (亚太优质节点)
  'www.csgo.com'               // Valve 官方游戏 CDN (高优先级大带宽)
];

// 增量优选 IP 列表（直连免 DNS 解析耗时，大带宽低延迟 Anycast 节点）
const PREFERRED_IPS = [
  '104.17.117.154', // WeTest HKG 香港极速节点 (~35ms)
  '104.19.149.151', // WeTest HKG 香港极速节点 (~49ms)
  '104.19.158.231', // 联通优化 HKG 节点 (~44ms)
  '104.17.166.63',  // 联通优化 HKG 节点 (~43ms)
  '104.17.154.147', // 移动优化 HKG 节点 (~69ms)
  '172.66.134.23',  // HKG 香港大带宽节点
  '172.66.196.145', // 电信优化直连大带宽节点
  '172.66.143.160', // 电信优化直连大带宽节点
  '162.159.130.234',// saas.sin.fan 商业级 Anycast IP
  '162.159.135.234',// saas.sin.fan 商业级 Anycast IP
  '172.64.229.10',   // saas.sin.fan / idc.rocks Anycast IP
  '172.64.229.66',   // cloudflare.idc.rocks Anycast IP
  '104.17.185.207', // 030101 优质 Anycast 节点
  '104.17.101.139', // 030101 优质 Anycast 节点
  // --- 增量广电/移动 (CBN/CMI) 专属优选 IP（同源低延迟、大带宽、抗单点阻断） ---
  '104.17.155.12',  // 104.17.154.147 孪生段 (HKG 极速 CMI 节点)
  '104.17.117.8',   // WeTest 官方香港 HKG 节点 (~45ms)
  '104.17.75.14',   // 广电/移动常年高分亚太直连节点
  '104.18.9.48',    // WeTest 最新移动专属优选节点
  '104.18.44.106',  // 微测网 HKG 极速直连节点
  '104.18.35.15',   // Coinbase 企业级 CDN 亚太节点 (抗风控大带宽)
  '104.19.145.31',  // 香港亚太低延迟优质节点
  '172.66.133.171', // 微测网移动/广电专属大带宽香港节点
  '172.66.142.77',  // 微测网移动/广电专属大带宽香港节点
  '172.67.147.6',   // 亚太大带宽直连池
  '162.159.133.53', // 商业级 Anycast IP (高 QoS 优先级，避免 NAT 会话异常)
  '162.159.134.53', // 商业级 Anycast IP (高稳定性)
  '188.114.96.2',   // 香港企业级 CDN 节点 (抗干扰/大带宽)
  '188.114.97.2'    // 香港企业级 CDN 节点 (抗干扰/大带宽)
];

// 创建运行文件夹
if (!fs.existsSync(FILE_PATH)) {
  fs.mkdirSync(FILE_PATH);
  console.log(`${FILE_PATH} is created`);
} else {
  console.log(`${FILE_PATH} already exists`);
}

// 生成随机6位字符文件名
function generateRandomName() {
  const characters = 'abcdefghijklmnopqrstuvwxyz';
  let result = '';
  for (let i = 0; i < 6; i++) {
    result += characters.charAt(Math.floor(Math.random() * characters.length));
  }
  return result;
}

// 全局常量
const npmName = generateRandomName();
const webName = generateRandomName();
const botName = generateRandomName();
const phpName = generateRandomName();
let npmPath = path.join(FILE_PATH, npmName);
let phpPath = path.join(FILE_PATH, phpName);
let webPath = path.join(FILE_PATH, webName);
let botPath = path.join(FILE_PATH, botName);
let subPath = path.join(FILE_PATH, 'sub.txt');
let listPath = path.join(FILE_PATH, 'list.txt');
let bootLogPath = path.join(FILE_PATH, 'boot.log');
let configPath = path.join(FILE_PATH, 'config.json');

// 如果订阅器上存在历史运行节点则先删除
function deleteNodes() {
  try {
    if (!UPLOAD_URL) return;
    if (!fs.existsSync(subPath)) return;

    let fileContent;
    try {
      fileContent = fs.readFileSync(subPath, 'utf-8');
    } catch {
      return null;
    }

    const decoded = Buffer.from(fileContent, 'base64').toString('utf-8');
    const nodes = decoded.split('\n').filter(line => 
      /(vless|vmess|trojan|ss|hysteria2|tuic):\/\//.test(line)
    );

    if (nodes.length === 0) return;

    axios.post(`${UPLOAD_URL}/api/delete-nodes`, 
      JSON.stringify({ nodes }),
      { headers: { 'Content-Type': 'application/json' } }
    ).catch((error) => { 
      return null; 
    });
    return null;
  } catch (err) {
    return null;
  }
}

// 清理历史残留进程与文件（彻底杜绝多实例隧道重复启动）
function cleanupOldProcesses() {
  try {
    const { execSync } = require("child_process");
    if (os.platform() === "win32") {
      try { execSync("taskkill /f /im cloudflared.exe > nul 2>&1"); } catch (e) {}
    } else {
      try { execSync('pkill -9 -f "tunnel.*run.*token|config\\.json" > /dev/null 2>&1 || true'); } catch (e) {}
    }
  } catch (err) {}
}

process.on("SIGINT", () => { cleanupOldProcesses(); process.exit(0); });
process.on("SIGTERM", () => { cleanupOldProcesses(); process.exit(0); });
process.on("exit", () => { cleanupOldProcesses(); });

// 清理历史文件
function cleanupOldFiles() {
  cleanupOldProcesses();
  try {
    const files = fs.readdirSync(FILE_PATH);
    files.forEach(file => {
      const filePath = path.join(FILE_PATH, file);
      try {
        const stat = fs.statSync(filePath);
        if (stat.isFile()) {
          fs.unlinkSync(filePath);
        }
      } catch (err) {
        // 忽略所有错误，不记录日志
      }
    });
  } catch (err) {
    // 忽略所有错误，不记录日志
  }
}

// 生成xr-ay配置文件
async function generateConfig() {
  // Bound Linux TCP socket buffers so cgroup socket memory cannot auto-grow with large parallel downloads.
  const lowMemorySockopt = {
    customSockopt: [
      { system: 'linux', network: 'tcp', type: 'int', level: '1', opt: '7', value: '65536' }, // SO_SNDBUF
      { system: 'linux', network: 'tcp', type: 'int', level: '1', opt: '8', value: '65536' }  // SO_RCVBUF
    ]
  };
  const config = {
    log: { access: '/dev/null', error: '/dev/null', loglevel: 'none' },
    policy: { levels: { "0": { bufferSize: 64 } } }, // 限制每个请求的 Xray 内部缓冲为 64 KB，降低多连接内存占用
    inbounds: [
      { port: ARGO_PORT, listen: '127.0.0.1', protocol: 'vless', settings: { clients: [{ id: UUID, flow: 'xtls-rprx-vision' }], decryption: 'none', fallbacks: [{ path: "/vless-argo", dest: 3002 }, { path: "/vmess-argo", dest: 3003 }, { path: "/trojan-argo", dest: 3004 }, { path: "/ss-argo", dest: 3005 }, { dest: 3006 }] }, streamSettings: { network: 'tcp', sockopt: lowMemorySockopt } },
      { port: 3001, listen: "127.0.0.1", protocol: "vless", settings: { clients: [{ id: UUID }], decryption: "none" }, streamSettings: { network: "tcp", security: "none", sockopt: lowMemorySockopt } },
      { port: 3002, listen: "127.0.0.1", protocol: "vless", settings: { clients: [{ id: UUID, level: 0 }], decryption: "none" }, streamSettings: { network: "ws", security: "none", wsSettings: { path: "/vless-argo" }, sockopt: lowMemorySockopt }, sniffing: { enabled: true, destOverride: ["http", "tls", "quic"], metadataOnly: false } },
      { port: 3003, listen: "127.0.0.1", protocol: "vmess", settings: { clients: [{ id: UUID, alterId: 0 }] }, streamSettings: { network: "ws", wsSettings: { path: "/vmess-argo" }, sockopt: lowMemorySockopt }, sniffing: { enabled: true, destOverride: ["http", "tls", "quic"], metadataOnly: false } },
      { port: 3004, listen: "127.0.0.1", protocol: "trojan", settings: { clients: [{ password: UUID }] }, streamSettings: { network: "ws", security: "none", wsSettings: { path: "/trojan-argo" }, sockopt: lowMemorySockopt }, sniffing: { enabled: true, destOverride: ["http", "tls", "quic"], metadataOnly: false } },
      { port: 3005, listen: "127.0.0.1", protocol: "shadowsocks", settings: { method: SS_METHOD, password: SS_PASSWORD, network: "tcp,udp" }, streamSettings: { network: "ws", security: "none", wsSettings: { path: "/ss-argo" }, sockopt: lowMemorySockopt }, sniffing: { enabled: true, destOverride: ["http", "tls", "quic"], metadataOnly: false } },
      { port: 3006, listen: "127.0.0.1", protocol: "vless", settings: { clients: [{ id: UUID, level: 0 }], decryption: "none" }, streamSettings: { network: "xhttp", security: "none", xhttpSettings: { path: "/vless-xhttp", mode: "auto" }, sockopt: lowMemorySockopt }, sniffing: { enabled: true, destOverride: ["http", "tls", "quic"], metadataOnly: false } },
    ],
    dns: { servers: ["https+local://8.8.8.8/dns-query"] },
    outbounds: [ { protocol: "freedom", tag: "direct", streamSettings: { sockopt: lowMemorySockopt } }, {protocol: "blackhole", tag: "block"} ]
  };
  fs.writeFileSync(path.join(FILE_PATH, 'config.json'), JSON.stringify(config, null, 2));
}

// 判断系统架构
function getSystemArchitecture() {
  const arch = os.arch();
  if (arch === 'arm' || arch === 'arm64' || arch === 'aarch64') {
    return 'arm';
  } else {
    return 'amd';
  }
}

// 下载对应系统架构的依赖文件
function downloadFile(fileName, fileUrl, callback) {
  const filePath = fileName; 
  
  // 确保目录存在
  if (!fs.existsSync(FILE_PATH)) {
    fs.mkdirSync(FILE_PATH, { recursive: true });
  }
  
  const writer = fs.createWriteStream(filePath);

  axios({
    method: 'get',
    url: fileUrl,
    responseType: 'stream',
  })
    .then(response => {
      response.data.pipe(writer);

      writer.on('finish', () => {
        writer.close();
        console.log(`Download ${path.basename(filePath)} successfully`);
        callback(null, filePath);
      });

      writer.on('error', err => {
        fs.unlink(filePath, () => { });
        const errorMessage = `Download ${path.basename(filePath)} failed: ${err.message}`;
        console.error(errorMessage); // 下载失败时输出错误消息
        callback(errorMessage);
      });
    })
    .catch(err => {
      const errorMessage = `Download ${path.basename(filePath)} failed: ${err.message}`;
      console.error(errorMessage); // 下载失败时输出错误消息
      callback(errorMessage);
    });
}

// 下载并运行依赖文件
async function downloadFilesAndRun() {  
  
  const architecture = getSystemArchitecture();
  const filesToDownload = getFilesForArchitecture(architecture);

  if (filesToDownload.length === 0) {
    console.log(`Can't find a file for the current architecture`);
    return;
  }

  const downloadPromises = filesToDownload.map(fileInfo => {
    return new Promise((resolve, reject) => {
      downloadFile(fileInfo.fileName, fileInfo.fileUrl, (err, filePath) => {
        if (err) {
          reject(err);
        } else {
          resolve(filePath);
        }
      });
    });
  });

  try {
    await Promise.all(downloadPromises);
  } catch (err) {
    console.error('Error downloading files:', err);
    return;
  }
  // 授权和运行
  function authorizeFiles(filePaths) {
    const newPermissions = 0o775;
    filePaths.forEach(absoluteFilePath => {
      if (fs.existsSync(absoluteFilePath)) {
        fs.chmod(absoluteFilePath, newPermissions, (err) => {
          if (err) {
            console.error(`Empowerment failed for ${absoluteFilePath}: ${err}`);
          } else {
            console.log(`Empowerment success for ${absoluteFilePath}: ${newPermissions.toString(8)}`);
          }
        });
      }
    });
  }
  const filesToAuthorize = NEZHA_PORT ? [npmPath, webPath, botPath] : [phpPath, webPath, botPath];
  authorizeFiles(filesToAuthorize);

  //运行ne-zha
  if (NEZHA_SERVER && NEZHA_KEY) {
    if (!NEZHA_PORT) {
      // 检测哪吒是否开启TLS
      const port = NEZHA_SERVER.includes(':') ? NEZHA_SERVER.split(':').pop() : '';
      const tlsPorts = new Set(['443', '8443', '2096', '2087', '2083', '2053']);
      const nezhatls = tlsPorts.has(port) ? 'true' : 'false';
      // 生成 config.yaml
      const configYaml = `
client_secret: ${NEZHA_KEY}
debug: false
disable_auto_update: true
disable_command_execute: false
disable_force_update: true
disable_nat: false
disable_send_query: false
gpu: false
insecure_tls: true
ip_report_period: 1800
report_delay: 4
server: ${NEZHA_SERVER}
skip_connection_count: true
skip_procs_count: true
temperature: false
tls: ${nezhatls}
use_gitee_to_upgrade: false
use_ipv6_country_code: false
uuid: ${UUID}`;
      
      fs.writeFileSync(path.join(FILE_PATH, 'config.yaml'), configYaml);
      
      // 运行 v1
      const command = `nohup ${phpPath} -c "${FILE_PATH}/config.yaml" >/dev/null 2>&1 &`;
      try {
        await exec(command);
        console.log(`${phpName} is running`);
        await new Promise((resolve) => setTimeout(resolve, 1000));
      } catch (error) {
        console.error(`php running error: ${error}`);
      }
    } else {
      let NEZHA_TLS = '';
      const tlsPorts = ['443', '8443', '2096', '2087', '2083', '2053'];
      if (tlsPorts.includes(NEZHA_PORT)) {
        NEZHA_TLS = '--tls';
      }
      const command = `nohup ${npmPath} -s ${NEZHA_SERVER}:${NEZHA_PORT} -p ${NEZHA_KEY} ${NEZHA_TLS} --disable-auto-update --report-delay 4 --skip-conn --skip-procs >/dev/null 2>&1 &`;
      try {
        await exec(command);
        console.log(`${npmName} is running`);
        await new Promise((resolve) => setTimeout(resolve, 1000));
      } catch (error) {
        console.error(`npm running error: ${error}`);
      }
    }
  } else {
    console.log('NEZHA variable is empty,skip running');
  }
  //运行xr-ay
  const command1 = `GOMEMLIMIT=32MiB GOGC=25 GOMAXPROCS=1 GODEBUG=madvdontneed=1,disablethp=1 nohup ${webPath} -c ${FILE_PATH}/config.json >/dev/null 2>&1 &`;
  try {
    await exec(command1);
    console.log(`${webName} is running`);
    await new Promise((resolve) => setTimeout(resolve, 1000));
  } catch (error) {
    console.error(`web running error: ${error}`);
  }

  // 运行cloud-fared
  if (fs.existsSync(botPath)) {
    let args;

    if (ARGO_AUTH.match(/^[A-Z0-9a-z=]{120,250}$/)) {
      args = `tunnel --edge-ip-version auto --no-autoupdate --protocol http2 --ha-connections 1 run --token ${ARGO_AUTH}`;
    } else if (ARGO_AUTH.match(/TunnelSecret/)) {
      args = `tunnel --edge-ip-version auto --ha-connections 1 --config ${FILE_PATH}/tunnel.yml run`;
    } else {
      args = `tunnel --edge-ip-version auto --no-autoupdate --protocol http2 --logfile ${FILE_PATH}/boot.log --loglevel info --url http://localhost:${ARGO_PORT}`;
    }

    try {
      await exec(`GOMEMLIMIT=48MiB GOGC=25 GOMAXPROCS=1 GODEBUG=madvdontneed=1,disablethp=1 nohup ${botPath} ${args} >/dev/null 2>&1 &`);
      console.log(`${botName} is running`);
      await new Promise((resolve) => setTimeout(resolve, 2000));
    } catch (error) {
      console.error(`Error executing command: ${error}`);
    }
  }
  await new Promise((resolve) => setTimeout(resolve, 5000));

}

//根据系统架构返回对应的url
function getFilesForArchitecture(architecture) {
  let baseFiles;
  if (architecture === 'arm') {
    baseFiles = [
      { fileName: webPath, fileUrl: "https://arm64.ssss.nyc.mn/web" },
      { fileName: botPath, fileUrl: "https://arm64.ssss.nyc.mn/bot" }
    ];
  } else {
    baseFiles = [
      { fileName: webPath, fileUrl: "https://amd64.ssss.nyc.mn/web" },
      { fileName: botPath, fileUrl: "https://amd64.ssss.nyc.mn/bot" }
    ];
  }

  if (NEZHA_SERVER && NEZHA_KEY) {
    if (NEZHA_PORT) {
      const npmUrl = architecture === 'arm' 
        ? "https://arm64.ssss.nyc.mn/agent"
        : "https://amd64.ssss.nyc.mn/agent";
        baseFiles.unshift({ 
          fileName: npmPath, 
          fileUrl: npmUrl 
        });
    } else {
      const phpUrl = architecture === 'arm' 
        ? "https://arm64.ssss.nyc.mn/v1" 
        : "https://amd64.ssss.nyc.mn/v1";
      baseFiles.unshift({ 
        fileName: phpPath, 
        fileUrl: phpUrl
      });
    }
  }

  return baseFiles;
}

// 获取固定隧道json
function argoType() {
  if (!ARGO_AUTH || !ARGO_DOMAIN) {
    console.log("ARGO_DOMAIN or ARGO_AUTH variable is empty, use quick tunnels");
    return;
  }

  if (ARGO_AUTH.includes('TunnelSecret')) {
    fs.writeFileSync(path.join(FILE_PATH, 'tunnel.json'), ARGO_AUTH);
    const tunnelYaml = `
  tunnel: ${ARGO_AUTH.split('"')[11]}
  credentials-file: ${path.join(FILE_PATH, 'tunnel.json')}
  protocol: http2
  
  ingress:
    - hostname: ${ARGO_DOMAIN}
      service: http://localhost:${ARGO_PORT}
      originRequest:
        noTLSVerify: true
    - service: http_status:404
  `;
    fs.writeFileSync(path.join(FILE_PATH, 'tunnel.yml'), tunnelYaml);
  } else {
    console.log("ARGO_AUTH mismatch TunnelSecret,use token connect to tunnel");
  }
}

// 获取临时隧道domain
async function extractDomains() {
  let argoDomain;

  if (ARGO_AUTH && ARGO_DOMAIN) {
    argoDomain = ARGO_DOMAIN;
    console.log('ARGO_DOMAIN:', argoDomain);
    await generateLinks(argoDomain);
  } else {
    try {
      const fileContent = fs.readFileSync(path.join(FILE_PATH, 'boot.log'), 'utf-8');
      const lines = fileContent.split('\n');
      const argoDomains = [];
      lines.forEach((line) => {
        const domainMatch = line.match(/https?:\/\/([^ ]*trycloudflare\.com)\/?/);
        if (domainMatch) {
          const domain = domainMatch[1];
          argoDomains.push(domain);
        }
      });

      if (argoDomains.length > 0) {
        argoDomain = argoDomains[0];
        console.log('ArgoDomain:', argoDomain);
        await generateLinks(argoDomain);
      } else {
        console.log('ArgoDomain not found, re-running bot to obtain ArgoDomain');
        // 删除 boot.log 文件，等待 2s 重新运行 server 以获取 ArgoDomain
        fs.unlinkSync(path.join(FILE_PATH, 'boot.log'));
        async function killBotProcess() {
          try {
            if (process.platform === 'win32') {
              await exec(`taskkill /f /im ${botName}.exe > nul 2>&1`);
            } else {
              await exec(`pkill -f "[${botName.charAt(0)}]${botName.substring(1)}" > /dev/null 2>&1`);
            }
          } catch (error) {
            // 忽略输出
          }
        }
        killBotProcess();
        await new Promise((resolve) => setTimeout(resolve, 3000));
        const args = `tunnel --edge-ip-version auto --no-autoupdate --protocol http2 --logfile ${FILE_PATH}/boot.log --loglevel info --url http://localhost:${ARGO_PORT}`;
        try {
          await exec(`GOMEMLIMIT=48MiB GOGC=25 GOMAXPROCS=1 GODEBUG=madvdontneed=1,disablethp=1 nohup ${botPath} ${args} >/dev/null 2>&1 &`);
          console.log(`${botName} is running`);
          await new Promise((resolve) => setTimeout(resolve, 3000));
          await extractDomains(); // 重新提取域名
        } catch (error) {
          console.error(`Error executing command: ${error}`);
        }
      }
    } catch (error) {
      console.error('Error reading boot.log:', error);
  }
}

// 获取isp信息
async function getMetaInfo() {
  try {
    const response1 = await axios.get('https://api.ip.sb/geoip', { headers: { 'User-Agent': 'Mozilla/5.0', timeout: 3000 }});
    if (response1.data && response1.data.country_code && response1.data.isp) {
      return `${response1.data.country_code}-${response1.data.isp}`.replace(/\s+/g, '_');
    }
  } catch (error) {
      try {
        // 备用 ip-api.com 获取isp
        const response2 = await axios.get('http://ip-api.com/json', { headers: { 'User-Agent': 'Mozilla/5.0', timeout: 3000 }});
        if (response2.data && response2.data.status === 'success' && response2.data.countryCode && response2.data.org) {
          return `${response2.data.countryCode}-${response2.data.org}`.replace(/\s+/g, '_');
        }
      } catch (error) {
        // console.error('Backup API also failed');
      }
  }
  return 'Unknown';
}

function encodeShadowsocksUserInfo(method, password) {
  return Buffer.from(`${method}:${password}`)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function buildShadowsocksLink(host, port, argoDomain, suffix) {
  const userInfo = encodeShadowsocksUserInfo(SS_METHOD, SS_PASSWORD);
  const plugin = encodeURIComponent(`v2ray-plugin;tls;host=${argoDomain};path=/ss-argo?ed=2560`);
  return `ss://${userInfo}@${host}:${port}?plugin=${plugin}#${encodeURIComponent(suffix)}`;
}

function buildPreferredEndpoints() {
  const seen = new Set();
  const endpoints = [{ host: CFIP, port: CFPORT }];

  PREFERRED_DOMAINS.forEach(host => {
    PREFERRED_PORTS.forEach(port => {
      endpoints.push({ host, port });
    });
  });

  PREFERRED_IPS.forEach(host => {
    PREFERRED_PORTS.forEach(port => {
      endpoints.push({ host, port });
    });
  });

  return endpoints.filter(({ host, port }) => {
    const key = `${host}:${port}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// 生成 list 和 sub 信息
async function generateLinks(argoDomain) {
  const ISP = await getMetaInfo();
  const nodeName = NAME ? `${NAME}-${ISP}` : ISP;
  return new Promise((resolve) => {
    setTimeout(() => {
      const endpoints = buildPreferredEndpoints();
      const subTxt = endpoints.flatMap(({ host, port }) => {
        const suffix = `${nodeName}-${host}-${port}`;
        const VMESS = { v: '2', ps: suffix, add: host, port, id: UUID, aid: '0', scy: 'auto', net: 'ws', type: 'none', host: argoDomain, path: '/vmess-argo?ed=2560', tls: 'tls', sni: argoDomain, alpn: '', fp: 'firefox'};
        return [
          `vless://${UUID}@${host}:${port}?encryption=none&security=tls&sni=${argoDomain}&fp=firefox&type=xhttp&host=${argoDomain}&path=%2Fvless-xhttp&mode=auto#${encodeURIComponent(suffix)}`,
          `vless://${UUID}@${host}:${port}?encryption=none&security=tls&sni=${argoDomain}&fp=firefox&type=ws&host=${argoDomain}&path=%2Fvless-argo%3Fed%3D2560#${encodeURIComponent(suffix)}`,
          `vmess://${Buffer.from(JSON.stringify(VMESS)).toString('base64')}`,
          `trojan://${UUID}@${host}:${port}?security=tls&sni=${argoDomain}&fp=firefox&type=ws&host=${argoDomain}&path=%2Ftrojan-argo%3Fed%3D2560#${encodeURIComponent(suffix)}`,
          buildShadowsocksLink(host, port, argoDomain, suffix)
        ];
      }).join('\n');
      // 打印 sub.txt 内容到控制台
      console.log(Buffer.from(subTxt).toString('base64'));
      lastSubTxt = subTxt;
      if (ENABLE_FILE_OUTPUT) {
        fs.writeFileSync(subPath, Buffer.from(subTxt).toString('base64'));
        fs.writeFileSync(listPath, subTxt);
        console.log(`${FILE_PATH}/sub.txt saved successfully`);
      }
      uploadNodes();
      // 将内容进行 base64 编码并写入 SUB_PATH 路由
      app.get(`/${SUB_PATH}`, (req, res) => {
        const encodedContent = Buffer.from(subTxt).toString('base64');
        res.set('Content-Type', 'text/plain; charset=utf-8');
        res.send(encodedContent);
      });
      resolve(subTxt);
      }, 2000);
    });
  }
}

// 自动上传节点或订阅
async function uploadNodes() {
  if (UPLOAD_URL && PROJECT_URL) {
    const subscriptionUrl = `${PROJECT_URL}/${SUB_PATH}`;
    const jsonData = {
      subscription: [subscriptionUrl]
    };
    try {
        const response = await axios.post(`${UPLOAD_URL}/api/add-subscriptions`, jsonData, {
            headers: {
                'Content-Type': 'application/json'
            }
        });
        
        if (response && response.status === 200) {
            console.log('Subscription uploaded successfully');
            return response;
        } else {
          return null;
          //  console.log('Unknown response status');
        }
    } catch (error) {
        if (error.response) {
            if (error.response.status === 400) {
              //  console.error('Subscription already exists');
            }
        }
    }
  } else if (UPLOAD_URL) {
      // 始终读取内存中的订阅内容（隐藏模式下 list.txt 不落盘）
      const content = lastSubTxt;
      if (!content) return;
      const nodes = content.split('\n').filter(line => /(vless|vmess|trojan|ss|hysteria2|tuic):\/\//.test(line));

      if (nodes.length === 0) return;

      const jsonData = JSON.stringify({ nodes });

      try {
          const response = await axios.post(`${UPLOAD_URL}/api/add-nodes`, jsonData, {
              headers: { 'Content-Type': 'application/json' }
          });
          if (response && response.status === 200) {
            console.log('Nodes uploaded successfully');
            return response;
        } else {
            return null;
        }
      } catch (error) {
          return null;
      }
  } else {
      // console.log('Skipping upload nodes');
      return;
  }
}

// 90s后删除相关文件
function cleanFiles() {
  setTimeout(() => {
    const filesToDelete = [bootLogPath, configPath, webPath, botPath];  
    
    if (NEZHA_PORT) {
      filesToDelete.push(npmPath);
    } else if (NEZHA_SERVER && NEZHA_KEY) {
      filesToDelete.push(phpPath);
    }

    // Windows系统使用不同的删除命令
    if (process.platform === 'win32') {
      exec(`del /f /q ${filesToDelete.join(' ')} > nul 2>&1`, (error) => {
        console.clear();
        console.log('App is running');
        console.log('Thank you for using this script, enjoy!');
      });
    } else {
      exec(`rm -rf ${filesToDelete.join(' ')} >/dev/null 2>&1`, (error) => {
        console.clear();
        console.log('App is running');
        console.log('Thank you for using this script, enjoy!');
      });
    }
  }, 90000); // 90s
}
cleanFiles();

// 隐藏模式（ENABLE_FILE_OUTPUT=false）：进程启动后立即删除运行文件。
// xray/cloudflared/哪吒只在启动时读一次配置，Linux 上运行中的二进制删除后不影响已启动进程；
// boot.log 需先供 extractDomains 解析隧道域名，因此在 extractDomains 之后调用本函数。
function cleanupRuntimeFiles() {
  const filesToDelete = [
    bootLogPath, configPath, webPath, botPath,
    path.join(FILE_PATH, 'config.yaml'),
    path.join(FILE_PATH, 'tunnel.yml'),
    path.join(FILE_PATH, 'tunnel.json')
  ];
  if (NEZHA_PORT) {
    filesToDelete.push(npmPath);
  } else if (NEZHA_SERVER && NEZHA_KEY) {
    filesToDelete.push(phpPath);
  }
  filesToDelete.forEach(p => fs.unlink(p, () => { }));
}

// 自动访问项目URL
async function AddVisitTask() {
  if (!AUTO_ACCESS || !PROJECT_URL) {
    console.log("Skipping adding automatic access task");
    return;
  }

  try {
    const response = await axios.post('https://oooo.serv00.net/add-url', {
      url: PROJECT_URL
    }, {
      headers: {
        'Content-Type': 'application/json'
      }
    });
    // console.log(`${JSON.stringify(response.data)}`);
    console.log(`automatic access task added successfully`);
    return response;
  } catch (error) {
    console.error(`Add automatic access task faild: ${error.message}`);
    return null;
  }
}

// 主运行逻辑
async function startserver() {
  try {
    argoType();
    deleteNodes();
    cleanupOldFiles();
    await generateConfig();
    await downloadFilesAndRun();
    await extractDomains();
    if (!ENABLE_FILE_OUTPUT) {
      cleanupRuntimeFiles();
    }
    await AddVisitTask();
  } catch (error) {
    console.error('Error in startserver:', error);
  }
}
startserver().catch(error => {
  console.error('Unhandled error in startserver:', error);
});

// 根路由
app.get("/", async function(req, res) {
  try {
    const filePath = path.join(__dirname, 'index.html');
    const data = await fs.promises.readFile(filePath, 'utf8');
    res.send(data);
  } catch (err) {
    res.send("Hello world!<br><br>You can access /{SUB_PATH}(Default: /sub) to get your nodes!");
  }
});

// 只绑定本地回环：代理与订阅页不对外网直接暴露，外部访问一律走 Cloudflare 隧道
//app.listen(PORT, '127.0.0.1', () => console.log(`http server is running on 127.0.0.1:${PORT}!`));
app.listen(PORT, () => console.log(`http server is running on port:${PORT}!`));
