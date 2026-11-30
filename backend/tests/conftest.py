import pytest

import sarvam


@pytest.fixture(autouse=True)
def no_real_env_file(monkeypatch, tmp_path):
    """Tests never see the developer's real key in .env."""
    path = tmp_path / ".env"
    monkeypatch.setattr(sarvam, "ENV_FILE", path)
    return path
