from fastapi.testclient import TestClient

from app.main import app


client = TestClient(app)


def test_workspace_search_returns_navigable_matches_without_private_links():
    response = client.get("/api/search", params={"q": "Python"})
    assert response.status_code == 200
    results = response.json()["results"]
    assert results
    assert any(item["type"] == "student" and item["path"] == "/discover-talent" for item in results)
    assert all({"type", "title", "subtitle", "path", "id"} == set(item) for item in results)
    assert client.get("/api/search", params={"q": "x"}).status_code == 422


def test_skill_analytics_uses_current_database_values():
    response = client.get("/api/analytics/skills")
    assert response.status_code == 200
    data = response.json()
    assert data["totals"]["profiles"] >= data["totals"]["demo_profiles"]
    assert data["totals"]["skills"] == len(data["skill_distribution"])
    assert data["skill_distribution"]
    assert data["category_distribution"]
    assert data["data_source"]
