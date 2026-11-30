import pytest

import main
import sarvam
from limits import Budget


@pytest.fixture(autouse=True)
def no_real_env_file(monkeypatch, tmp_path):
    """Tests never see the developer's real key in .env."""
    path = tmp_path / ".env"
    monkeypatch.setattr(sarvam, "ENV_FILE", path)
    return path


@pytest.fixture(autouse=True)
def roomy_budget(monkeypatch):
    """Each test starts with an unused spending allowance."""
    monkeypatch.setattr(main, "budget", Budget(per_minute=1000, per_day=1000))
