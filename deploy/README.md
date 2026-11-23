# Ubuntu 私有部署

方案：预构建 Vue 前端 + Python/FastAPI + systemd + Caddy。整站使用一组访问账号，任务和下载结果由使用者共用；收藏、最近使用仍保存在各浏览器中。

## 上传与安装

将 `lee-toolbox-deploy.tar.gz` 通过腾讯云网页终端上传到 `/tmp`。以 `ubuntu` 用户执行：

```bash
sudo apt-get update
sudo apt-get install -y python3-venv ffmpeg curl gnupg debian-keyring debian-archive-keyring apt-transport-https
sudo install -d -m 0755 /opt/lee-toolbox
sudo tar --no-same-owner -xzf /tmp/lee-toolbox-deploy.tar.gz -C /opt/lee-toolbox
id lee-toolbox >/dev/null 2>&1 || sudo useradd --system --user-group --home-dir /var/lib/lee-toolbox --shell /usr/sbin/nologin lee-toolbox
sudo install -d -o lee-toolbox -g lee-toolbox -m 0750 /var/lib/lee-toolbox
sudo python3 -m venv /opt/lee-toolbox/backend/.venv
sudo /opt/lee-toolbox/backend/.venv/bin/python -m pip install -c /opt/lee-toolbox/backend/requirements.lock.txt /opt/lee-toolbox/backend
```

安装官方稳定版 Caddy 2.11+：

```bash
curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/gpg.key -o /tmp/caddy-stable.key
sudo gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg /tmp/caddy-stable.key
curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt -o /tmp/caddy-stable.list
sudo install -m 0644 /tmp/caddy-stable.list /etc/apt/sources.list.d/caddy-stable.list
sudo chmod 0644 /usr/share/keyrings/caddy-stable-archive-keyring.gpg
sudo apt-get update
sudo apt-get install -y caddy
caddy version
```

服务器端不需要 Node.js；前端构建产物已在部署包内。

## IP、HTTPS 与访问密码

在腾讯云实例防火墙中放通 TCP 80、443；应用端口 8000 仅绑定本机。下例中的 IP 替换为服务器当前公网 IP：

```bash
sudo python3 /opt/lee-toolbox/deploy/configure.py --site https://服务器公网IP
```

按提示设置网站用户名与访问密码，密码隐藏输入，不使用 Pro 登录密码。脚本生成 `/etc/lee-toolbox/toolbox.env` 和 `/etc/lee-toolbox/Caddyfile`，只存储密码哈希。IP 证书由 Let's Encrypt 的 `shortlived` 配置签发并由 Caddy 续期。

先确认现有 Caddy 没有承载其他站点；初次部署时备份并安装配置：

```bash
sudo cp -n /etc/caddy/Caddyfile /etc/caddy/Caddyfile.before-toolbox
sudo install -o root -g caddy -m 0640 /etc/lee-toolbox/Caddyfile /etc/caddy/Caddyfile
sudo cp /opt/lee-toolbox/deploy/lee-toolbox.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now lee-toolbox.service
sudo systemctl enable --now caddy
sudo systemctl reload caddy
```

浏览器访问 `https://服务器公网IP`，输入设置的网站账号。HTTP 自动跳转 HTTPS。证书签发要求公网 80/443 可达，Caddy 的证书存储目录需持久保留。首次启用时需实际验收 Caddy 配置、证书签发和浏览器访问。

## 验证与日志

```bash
curl --fail http://127.0.0.1:8000/api/health
systemctl is-active lee-toolbox caddy
sudo journalctl -u lee-toolbox -n 30 --no-pager
sudo journalctl -u caddy -n 30 --no-pager
```

验收：外部访问先要求登录；登录后页面、深层路由刷新和任务接口可用。IP 查询由浏览器请求 IP.SB，显示的是访问者出口 IP。Linux 不支持依赖 Apple 框架的 Live Photo 配对，其余浏览器工具和普通图片、视频导出按实际来源网络可用性运行。

## 后续接域名

购买域名后，为 `tools` 子域名添加 A 记录指向同一服务器公网 IP。没有可用公网 IPv6 时先不添加 AAAA。然后保留 IP 并增加域名：

```bash
sudo python3 /opt/lee-toolbox/deploy/configure.py --site https://服务器公网IP --site https://tools.example.com --replace
sudo install -o root -g caddy -m 0640 /etc/lee-toolbox/Caddyfile /etc/caddy/Caddyfile
sudo systemctl restart lee-toolbox
sudo systemctl reload caddy
```

重新隐藏设置网站密码后，用 `https://tools.example.com` 访问，Caddy 自动管理域名证书。原始域名、示例域名需要替换为自己的域名。

参考：[Caddy 安装](https://caddyserver.com/docs/install)、[反向代理](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy)、[IP 证书](https://letsencrypt.org/2026/01/15/6day-and-ip-general-availability/)。
