import pytest
from fastapi.testclient import TestClient

from app.core.access import normalize_origin, public_origins
from app.main import app


@pytest.fixture
def configured_app(tmp_path, monkeypatch):
    monkeypatch.setenv("LEE_TOOLBOX_DATA_DIR", str(tmp_path / "data"))
    monkeypatch.setenv("LEE_TOOLBOX_WORKER", "0")
    monkeypatch.setenv("LEE_TOOLBOX_PUBLIC_ORIGINS", "https://203.0.113.10,https://tools.example.com")


def test_configured_ip_and_domain_allow_same_origin_requests(configured_app):
    for origin in ("https://203.0.113.10", "https://tools.example.com"):
        with TestClient(app, base_url=origin) as client:
            assert client.get("/api/health").status_code == 200
            response = client.post("/api/tasks", json={"source_text": "test"}, headers={"Origin": origin})
            assert response.status_code == 201


def test_public_host_rejects_other_hosts_and_cross_site_writes(configured_app):
    with TestClient(app, base_url="https://tools.example.com") as client:
        assert client.get("/api/health", headers={"Host": "attacker.example"}).status_code == 403
        for origin in ("https://attacker.example", "https://tools.example.com.attacker.example",
                       "http://tools.example.com", "https://tools.example.com:444", "null",
                       "https://203.0.113.10", "http://localhost:5173"):
            assert client.post("/api/tasks", json={"source_text": "test"}, headers={"Origin": origin}).status_code == 403
        assert client.post("/api/tasks", json={"source_text": "test"}, headers={"Sec-Fetch-Site": "cross-site"}).status_code == 403


def test_public_sites_remain_disabled_by_default(tmp_path, monkeypatch):
    monkeypatch.setenv("LEE_TOOLBOX_DATA_DIR", str(tmp_path / "data"))
    monkeypatch.setenv("LEE_TOOLBOX_WORKER", "0")
    monkeypatch.delenv("LEE_TOOLBOX_PUBLIC_ORIGINS", raising=False)
    with TestClient(app, base_url="https://tools.example.com") as client:
        assert client.get("/api/health").status_code == 403


@pytest.mark.parametrize("value", ["*", "https://*.example.com", "https://user:pass@example.com",
                                   "https://example.com/path", "https://example.com?q=1", "https://example.com#x",
                                   "https://example.com:99999", "https://example.com:0", "https://exam\tple.com"])
def test_invalid_site_configuration_fails_closed(value):
    with pytest.raises(ValueError, match="LEE_TOOLBOX_PUBLIC_ORIGINS"):
        public_origins(value)


def test_origin_canonicalization_and_deduplication():
    assert normalize_origin("https://TOOLS.example.com:443/") == "https://tools.example.com"
    assert normalize_origin("https://[2001:db8::1]:8443") == "https://[2001:db8::1]:8443"
    assert public_origins("https://tools.example.com, https://TOOLS.example.com:443/") == ("https://tools.example.com",)
