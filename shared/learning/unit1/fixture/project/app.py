"""Public teaching target: inspect as text; do not import or execute."""

from tasks import list_tasks


def open_task_view(tasks):
    """Return the tasks intended for the open-task view."""
    return list_tasks(tasks, status="open")
