"""Intended behaviour as source only; these target tests have not been run."""

from tasks import list_tasks


def test_open_tasks_exclude_completed_tasks():
    tasks = [
        {"id": "task-1", "status": "open"},
        {"id": "task-2", "status": "done"},
        {"id": "task-3", "status": "open"},
    ]
    actual = list_tasks(tasks, status="open")
    assert [task["id"] for task in actual] == ["task-1", "task-3"]
