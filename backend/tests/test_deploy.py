import importlib.util
from pathlib import Path
from unittest.mock import Mock

import pytest

spec = importlib.util.spec_from_file_location("toolbox_deploy_config", Path(__file__).resolve().parents[2] / "deploy/configure.py")
deploy = importlib.util.module_from_spec(spec)
spec.loader.exec_module(deploy)

SYNTHETIC_HASH = "$2b$12$" + "a" * 53


def test_ip_https_forces_public_shortlived_certificate_and_nat_fallback():
    config = deploy.render_caddy(["https://8.8.8.8"], "lee", SYNTHETIC_HASH)
    assert "default_sni 8.8.8.8" in config
    assert "profile shortlived" in config
    assert "dir https://acme-v02.api.letsencrypt.org/directory" in config
    assert "basic_auth {" in config and "reverse_proxy 127.0.0.1:8000" in config


def test_domain_and_ip_share_auth_without_changing_domain_issuer_profile():
    config = deploy.render_caddy(["https://8.8.8.8", "https://tools.example.com"], "lee", SYNTHETIC_HASH)
    assert config.count("basic_auth {") == 2
    assert config.count("profile shortlived") == 1
    assert "https://tools.example.com {" in config
    env = deploy.render_environment(["https://8.8.8.8", "https://tools.example.com"])
    assert "https://8.8.8.8,https://tools.example.com" in env
    assert SYNTHETIC_HASH not in env


@pytest.mark.parametrize("site", ["http://8.8.8.8", "https://127.0.0.1", "https://192.168.1.1",
                                    "https://8.8.8.8:8443", "https://user:pass@example.com",
                                    "https://example.com/path", "https://*.example.com"])
def test_unsafe_or_unsupported_site_inputs_are_rejected(site):
    with pytest.raises(ValueError):
        deploy.site_address(site)


def test_username_cannot_inject_caddy_directives():
    with pytest.raises(ValueError):
        deploy.render_caddy(["https://tools.example.com"], "lee\n}", SYNTHETIC_HASH)


def test_password_is_passed_on_stdin_not_in_process_arguments(monkeypatch):
    process = Mock(return_value=Mock(returncode=0, stdout=SYNTHETIC_HASH))
    monkeypatch.setattr(deploy.subprocess, "run", process)
    password = "synthetic-test-password"
    assert deploy.password_hash("caddy", password) == SYNTHETIC_HASH
    assert password not in repr(process.call_args.args)
    assert process.call_args.kwargs["input"] == password + "\n"


def test_hashing_failure_does_not_echo_password_or_child_output(monkeypatch):
    password = "synthetic-test-password"
    monkeypatch.setattr(deploy.subprocess, "run", Mock(return_value=Mock(returncode=1, stdout=password)))
    with pytest.raises(ValueError) as error:
        deploy.password_hash("caddy", password)
    assert password not in str(error.value)
