"""Explicit site origins for local use and a trusted reverse proxy."""
from urllib.parse import urlsplit

LOOPBACK_HOSTS = {"localhost", "127.0.0.1", "::1"}


def normalize_origin(value: str) -> str:
    if not value or any(char.isspace() or ord(char) < 32 for char in value) or "\\" in value:
        raise ValueError("Invalid site origin")
    parsed = urlsplit(value)
    if (parsed.scheme not in {"http", "https"} or not parsed.hostname
            or parsed.username is not None or parsed.password is not None
            or parsed.path not in {"", "/"} or parsed.query or parsed.fragment):
        raise ValueError("Invalid site origin")
    host = parsed.hostname.lower()
    if "*" in host:
        raise ValueError("Wildcard site origins are not allowed")
    port = parsed.port
    if port is not None and not 1 <= port <= 65535:
        raise ValueError("Invalid site port")
    authority = f"[{host}]" if ":" in host else host.encode("idna").decode("ascii")
    default = 443 if parsed.scheme == "https" else 80
    if port is not None and port != default:
        authority += f":{port}"
    return f"{parsed.scheme}://{authority}"


def public_origins(value: str) -> tuple[str, ...]:
    try:
        return tuple(dict.fromkeys(normalize_origin(item.strip()) for item in value.split(",") if item.strip()))
    except (ValueError, UnicodeError):
        raise ValueError("LEE_TOOLBOX_PUBLIC_ORIGINS 必须为逗号分隔的完整 HTTP/HTTPS 站点地址，不支持通配符。") from None


def accepts_origin(origin: str, target: str, dev_port: int) -> bool:
    try:
        source = normalize_origin(origin)
        if source == target:
            return True
        parsed_source, parsed_target = urlsplit(source), urlsplit(target)
        target_port = parsed_target.port or (443 if parsed_target.scheme == "https" else 80)
        source_port = parsed_source.port or (443 if parsed_source.scheme == "https" else 80)
        return (parsed_source.hostname in LOOPBACK_HOSTS and parsed_target.hostname in LOOPBACK_HOSTS
                and source_port in {target_port, dev_port})
    except (ValueError, UnicodeError):
        return False
