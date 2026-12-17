from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_public_health_is_ok():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_internal_endpoint_rejects_missing_key():
    assert client.get("/api/v1/ping").status_code == 401


def test_internal_endpoint_rejects_wrong_key():
    response = client.get("/api/v1/ping", headers={"X-Internal-Api-Key": "wrong-key-wrong-key"})
    assert response.status_code == 401


def test_internal_endpoint_accepts_correct_key():
    response = client.get("/api/v1/ping", headers={"X-Internal-Api-Key": "test-internal-key-123456"})
    assert response.status_code == 200
