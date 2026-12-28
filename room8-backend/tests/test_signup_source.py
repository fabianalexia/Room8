"""Signup source (?src=) tracking. Run from room8-backend/: python -m pytest -q tests"""
import os
import tempfile

import pytest

_db_file = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
os.environ.setdefault("DATABASE_URL", f"sqlite:///{_db_file.name}")
os.environ.setdefault("JWT_SECRET_KEY", "test-secret")
os.environ.setdefault("FLASK_ENV", "testing")
os.environ.setdefault("RATELIMIT_ENABLED", "false")

from flask_jwt_extended import create_access_token  # noqa: E402

import routes.auth_routes as auth  # noqa: E402
from app import app  # noqa: E402
from extensions import limiter  # noqa: E402
from room8_models import db  # noqa: E402
from room8_models.user import User  # noqa: E402

limiter.enabled = False


@pytest.fixture(autouse=True)
def clean_db(monkeypatch):
    monkeypatch.setattr(auth, "_send_verification_email", lambda u: None)
    with app.app_context():
        db.drop_all()
        db.create_all()
    yield


def signup(email, **extra):
    return app.test_client().post("/api/auth/register", json={"email": email, "password": "password1", **extra})


def source_of(email):
    with app.app_context():
        return User.query.filter_by(email=email).first().signup_source


def test_register_saves_clean_tag_and_never_returns_it():
    r = signup("a@wsu.edu", src=" TikTok-V2 ")
    assert r.status_code == 201
    assert "signup_source" not in r.get_json()["user"]
    assert source_of("a@wsu.edu") == "tiktok-v2"


@pytest.mark.parametrize("bad", [None, "", "a b", "<script>", "x" * 61, 5.5, {"a": 1}])
def test_bad_tags_are_dropped_but_signup_works(bad):
    assert signup("b@wsu.edu", src=bad).status_code == 201
    assert source_of("b@wsu.edu") is None


def test_google_signup_keeps_tag(monkeypatch):
    class FakeGoogle:
        def __init__(self, *a, **k): pass
        def authorization_url(self, *a, **k): return "https://accounts.google.com/x", "st"
        def fetch_token(self, *a, **k): return {}
        def get(self, url):
            return type("R", (), {"json": lambda s: {"email": "g@wwu.edu", "given_name": "G", "family_name": "H"}})()
    monkeypatch.setattr(auth, "OAuth2Session", FakeGoogle)
    monkeypatch.setattr(auth, "GOOGLE_CLIENT_ID", "id")
    c = app.test_client()
    c.get("/api/auth/google?src=ig-v1", base_url="https://localhost")
    c.get("/api/auth/google/callback?code=abc&state=st", base_url="https://localhost")
    assert source_of("g@wwu.edu") == "ig-v1"


def test_sources_are_admin_only_and_counted(monkeypatch):
    signup("a@wsu.edu", src="tiktok-v2"); signup("b@wsu.edu", src="tiktok-v2"); signup("boss@wsu.edu")
    monkeypatch.setenv("ADMIN_EMAILS", "boss@wsu.edu")
    with app.app_context():
        boss = User.query.filter_by(email="boss@wsu.edu").first()
        boss.email_verified = True
        db.session.commit()
        tokens = {e: create_access_token(identity=str(User.query.filter_by(email=e).first().id)) for e in ("boss@wsu.edu", "a@wsu.edu")}
    get = lambda e: app.test_client().get("/api/admin/sources", headers={"Authorization": f"Bearer {tokens[e]}"})
    assert app.test_client().get("/api/admin/sources").status_code == 401
    assert get("a@wsu.edu").status_code == 403
    assert {"source": "tiktok-v2", "total": 2, "last_30_days": 2} in get("boss@wsu.edu").get_json()
