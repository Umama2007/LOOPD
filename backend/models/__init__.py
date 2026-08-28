"""
LOOPD data models package.

A single SQLAlchemy `db` instance is shared across all model modules to
avoid circular-import issues between app.py and the individual model files.
"""
from flask_sqlalchemy import SQLAlchemy

db = SQLAlchemy()

# Import models so they register with SQLAlchemy's metadata when the
# package is imported (needed for `db.create_all()`).
from .user import User  # noqa: E402,F401
from .organization import Organization  # noqa: E402,F401
from .membership import Membership  # noqa: E402,F401
from .invitation import Invitation  # noqa: E402,F401
from .project import Project, ProjectMember  # noqa: E402,F401
from .task import Task  # noqa: E402,F401
from .comment import Comment  # noqa: E402,F401
from .attachment import Attachment  # noqa: E402,F401
from .notification import Notification  # noqa: E402,F401
from .activity import Activity  # noqa: E402,F401
