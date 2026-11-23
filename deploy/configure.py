#!/usr/bin/env python3
"""Create HTTPS/basic-auth deployment config with hidden password input."""
import argparse
import getpass
import grp
import ipaddress
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
from urllib.parse import urlsplit
import warnings

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
from app.core.access import normalize_origin


def site_address(value):
    try:
        origin = normalize_origin(value)
    except (ValueError, UnicodeError):
        raise ValueError("站点格式无效，请使用 https://公网IP 或 https://域名，不包含账号、路径或查询参数。") from None
    site = urlsplit(origin)
    if site.scheme != "https" or site.port:
        raise ValueError("站点需使用 HTTPS 默认端口，例如 https://服务器公网IP。")
    try:
        address = ipaddress.ip_address(site.hostname)
    except ValueError:
        if not re.fullmatch(r"[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?", site.hostname) or "." not in site.hostname:
            raise ValueError("域名格式无效。") from None
    else:
        if not address.is_global:
            raise ValueError("IP 站点必须使用服务器的公网 IP。")
    return origin


def render_caddy(sites, username, password_hash):
    if not re.fullmatch(r"[A-Za-z0-9_][A-Za-z0-9_.-]{0,31}", username):
        raise ValueError("用户名只支持 1 至 32 位字母、数字、下划线、点和短横线。")
    if not re.fullmatch(r"\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}", password_hash):
        raise ValueError("密码哈希格式无效。")
    sites = tuple(dict.fromkeys(site_address(site) for site in sites))
    if not sites:
        raise ValueError("至少需要一个站点。")
    ip_sites = []
    for site in sites:
        try:
            ipaddress.ip_address(urlsplit(site).hostname)
            ip_sites.append(site)
        except ValueError:
            pass
    # Browsers generally omit TLS SNI when accessing an IP. On NAT-based cloud
    # instances, the socket's local IP is private, so set the public fallback.
    parts = []
    if ip_sites:
        parts.append("{\n    default_sni " + urlsplit(ip_sites[0]).hostname + "\n}\n")
    for site in sites:
        block = [site + " {"]
        if site in ip_sites:
            block.extend([
                "    tls {", "        issuer acme {",
                "            dir https://acme-v02.api.letsencrypt.org/directory",
                "            profile shortlived", "        }", "    }",
            ])
        block.extend([
            "    basic_auth {", f"        {username} {password_hash}", "    }",
            "    encode zstd gzip", "    reverse_proxy 127.0.0.1:8000", "}",
        ])
        parts.append("\n".join(block))
    return "\n\n".join(parts) + "\n"


def render_environment(sites):
    sites = tuple(dict.fromkeys(site_address(site) for site in sites))
    if not sites:
        raise ValueError("至少需要一个站点。")
    return ("LEE_TOOLBOX_DATA_DIR=/var/lib/lee-toolbox\n"
            "LEE_TOOLBOX_FRONTEND_DIR=/opt/lee-toolbox/frontend/dist\n"
            "LEE_TOOLBOX_WORKER=1\nLEE_TOOLBOX_PUBLIC_ORIGINS=" + ",".join(sites) + "\n")


def hidden_password(prompt):
    with warnings.catch_warnings():
        warnings.simplefilter("error", getpass.GetPassWarning)
        try:
            return getpass.getpass(prompt)
        except getpass.GetPassWarning:
            raise ValueError("终端无法隐藏输入，请使用交互式服务器终端。") from None


def password_hash(caddy, password):
    try:
        size = len(password.encode("utf-8"))
    except UnicodeError:
        raise ValueError("密码必须是有效的 UTF-8 文本。") from None
    if (len(password) < 12 or size > 72 or password != password.strip()
            or any(ord(char) < 32 or ord(char) == 127 for char in password)):
        raise ValueError("密码需至少 12 个字符、最多 72 个 UTF-8 字节，且不能有控制字符或首尾空白。")
    try:
        result = subprocess.run([caddy, "hash-password", "--algorithm", "bcrypt", "--bcrypt-cost", "12"],
                                input=password + "\n", text=True, capture_output=True, timeout=20)
    except (OSError, subprocess.TimeoutExpired):
        raise ValueError("无法生成密码哈希；凭据未输出。") from None
    value = result.stdout.strip()
    if result.returncode or not re.fullmatch(r"\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}", value):
        raise ValueError("Caddy 密码哈希生成失败；凭据未输出。")
    return value


def write_file(path, contents, group, mode):
    if path.is_symlink() or (path.exists() and not path.is_file()):
        raise ValueError("配置目标必须是普通文件。")
    descriptor, temporary = tempfile.mkstemp(prefix=".toolbox-", dir=path.parent)
    try:
        os.fchown(descriptor, 0, group)
        os.fchmod(descriptor, mode)
        with os.fdopen(descriptor, "w", encoding="utf-8") as stream:
            stream.write(contents)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temporary, path)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)


def main():
    parser = argparse.ArgumentParser(description="隐藏设置整站访问密码，生成工具箱 HTTPS 配置。")
    parser.add_argument("--site", action="append", required=True, help="HTTPS 公网 IP 或域名；可重复设置")
    parser.add_argument("--output-dir", type=Path, default=Path("/etc/lee-toolbox"))
    parser.add_argument("--replace", action="store_true", help="更新已有工具箱配置，并重新设置访问密码")
    args = parser.parse_args()
    try:
        if os.geteuid() != 0:
            raise ValueError("请通过 sudo 运行此脚本。")
        sites = tuple(site_address(site) for site in args.site)
        caddy = shutil.which("caddy")
        if not caddy:
            raise ValueError("请先安装官方稳定版 Caddy 2.11+。")
        version = subprocess.run([caddy, "version"], capture_output=True, text=True, timeout=10)
        match = re.match(r"v?(\d+)\.(\d+)\.", version.stdout)
        if version.returncode or not match or tuple(map(int, match.groups())) < (2, 11):
            raise ValueError("本部署模板需要 Caddy 2.11+，请先更新到官方稳定版。")
        directory = args.output_dir
        if directory.is_symlink() or (directory.exists() and not directory.is_dir()):
            raise ValueError("配置目录无效。")
        targets = (directory / "Caddyfile", directory / "toolbox.env")
        if not args.replace and any(path.exists() or path.is_symlink() for path in targets):
            raise ValueError("配置已存在；更新站点时增加 --replace，并重新设置访问密码。")
        username = input("整站访问用户名（默认 lee）：").strip() or "lee"
        if not re.fullmatch(r"[A-Za-z0-9_][A-Za-z0-9_.-]{0,31}", username):
            raise ValueError("访问用户名格式无效。")
        password = hidden_password("整站访问密码（隐藏输入，至少12字符）：")
        if password != hidden_password("再次输入密码："):
            raise ValueError("两次密码不一致。")
        rendered = render_caddy(sites, username, password_hash(caddy, password))
        with tempfile.TemporaryDirectory(prefix="toolbox-caddy-") as temporary:
            preview = Path(temporary) / "Caddyfile"
            preview.write_text(rendered)
            preview.chmod(0o600)
            checked = subprocess.run([caddy, "adapt", "--config", str(preview), "--adapter", "caddyfile"],
                                     capture_output=True, text=True, timeout=20)
            if checked.returncode:
                raise ValueError("Caddy 配置格式检查失败；未写入配置，未输出凭据。")
        group = grp.getgrnam("caddy").gr_gid
        directory.mkdir(parents=True, exist_ok=True)
        os.chown(directory, 0, group)
        directory.chmod(0o750)
        write_file(targets[0], rendered, group, 0o640)
        write_file(targets[1], render_environment(sites), group, 0o640)
        print("工具箱站点配置已生成；密码仅保存为哈希，未输出凭据。")
        print("尚未启用服务；下一步按 deploy/README.md 安装服务并启用 Caddy。")
    except ValueError as error:
        print(f"配置未完成：{error}", file=sys.stderr)
        return 1
    except (OSError, subprocess.SubprocessError, KeyError):
        print("配置未完成：请检查 Caddy、系统用户和目录权限；凭据未输出。", file=sys.stderr)
        return 1
    except (EOFError, KeyboardInterrupt):
        print("已取消配置。", file=sys.stderr)
        return 130
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
