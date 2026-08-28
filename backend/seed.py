"""
Optional demo-data seeding.

Only runs once: if any user already exists in the database, seeding is
skipped so real user data is never overwritten. Controlled by the
LOOPD_SEED_DEMO environment variable (default: true).
"""
from datetime import date, timedelta

from config import Config
from models import db
from models.activity import Activity
from models.comment import Comment
from models.membership import Membership
from models.notification import Notification
from models.organization import Organization
from models.project import Project, ProjectMember
from models.task import Task
from models.user import User


def seed_demo_data():
    if not Config.DEMO_SEED:
        return
    if User.query.first():
        return  # Never overwrite existing data.

    today = date.today()

    demo = User(name="Demo User", email="demo@loopd.app", avatar_color="#7C5CFF")
    demo.set_password("demo1234")
    ava = User(name="Ava Chen", email="ava@loopd.app", avatar_color="#A78BFA")
    ava.set_password("demo1234")
    leo = User(name="Leo Martins", email="leo@loopd.app", avatar_color="#C7F36B")
    leo.set_password("demo1234")
    db.session.add_all([demo, ava, leo])
    db.session.flush()

    org = Organization(name="Acme Studio", description="Our creative & product team workspace.", owner_id=demo.id)
    db.session.add(org)
    db.session.flush()

    db.session.add_all([
        Membership(user_id=demo.id, organization_id=org.id, role="owner"),
        Membership(user_id=ava.id, organization_id=org.id, role="admin"),
        Membership(user_id=leo.id, organization_id=org.id, role="member"),
    ])

    projects_data = [
        ("Product Redesign", "Refresh the core product experience end to end.", "active", "high", -10, 20),
        ("Marketing Campaign", "Q3 growth campaign across channels.", "planning", "medium", -2, 30),
        ("Website Revamp", "New marketing site with updated brand system.", "on_hold", "low", -20, 10),
    ]

    tasks_seed = [
        ("Audit current UI patterns", "todo", "medium", 5, ava),
        ("Design new component library", "in_progress", "high", 3, ava),
        ("Write onboarding copy", "review", "medium", 1, leo),
        ("Ship v1 of dashboard", "done", "high", -2, demo),
        ("Define campaign KPIs", "todo", "urgent", 2, leo),
        ("Create landing page mockups", "in_progress", "high", 4, ava),
        ("Collect stakeholder feedback", "todo", "low", 7, demo),
        ("Set up analytics tracking", "done", "medium", -5, leo),
    ]

    task_index = 0
    for name, desc, status, priority, due_offset, span in projects_data:
        project = Project(
            organization_id=org.id,
            name=name,
            description=desc,
            status=status,
            priority=priority,
            start_date=today + timedelta(days=due_offset),
            due_date=today + timedelta(days=span),
            created_by=demo.id,
        )
        db.session.add(project)
        db.session.flush()

        for uid in (demo.id, ava.id, leo.id):
            db.session.add(ProjectMember(project_id=project.id, user_id=uid))

        for _ in range(3):
            if task_index >= len(tasks_seed):
                break
            title, status_t, priority_t, due_off, assignee = tasks_seed[task_index]
            task_index += 1
            task = Task(
                project_id=project.id,
                organization_id=org.id,
                title=title,
                description="Demo task auto-generated for exploring LOOPD.",
                status=status_t,
                priority=priority_t,
                assignee_id=assignee.id,
                created_by=demo.id,
                due_date=today + timedelta(days=due_off),
            )
            db.session.add(task)
            db.session.flush()
            db.session.add(Comment(task_id=task.id, user_id=demo.id, content="Let's make sure this is on track!"))
            db.session.add(Activity(
                organization_id=org.id, project_id=project.id, task_id=task.id, user_id=demo.id,
                type="task_created", message=f"{demo.name} created task \"{task.title}\"."
            ))

    db.session.add(Notification(
        user_id=demo.id, organization_id=org.id, type="member_joined",
        title="New member joined", message="Leo Martins joined Acme Studio.",
    ))
    db.session.add(Notification(
        user_id=demo.id, organization_id=org.id, type="task_assigned",
        title="Task assigned to you", message="You were assigned \"Collect stakeholder feedback\".",
    ))

    db.session.add(Activity(
        organization_id=org.id, user_id=demo.id, type="workspace_created",
        message=f"{demo.name} created the workspace \"{org.name}\"."
    ))

    db.session.commit()
    print("[LOOPD] Demo data seeded. Login with demo@loopd.app / demo1234")
