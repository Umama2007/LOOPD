"""
LOOPD backend entry point.

Creates the Flask app, wires up the database, registers all API
blueprints, and serves the frontend static files so the whole app runs
from a single process (http://127.0.0.1:5000).
"""
import os

from flask import Flask, jsonify, send_from_directory
from flask_cors import CORS

from config import Config
from models import db

FRONTEND_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "frontend")


def create_app():
    app = Flask(__name__, static_folder=None)
    app.config.from_object(Config)

    CORS(app, supports_credentials=True)
    db.init_app(app)

    # --- Register API blueprints ---
    from routes.auth import bp as auth_bp
    from routes.users import bp as users_bp
    from routes.organizations import bp as organizations_bp
    from routes.projects import bp as projects_bp
    from routes.tasks import bp as tasks_bp
    from routes.comments import bp as comments_bp
    from routes.files import bp as files_bp
    from routes.notifications import bp as notifications_bp
    from routes.dashboard import bp as dashboard_bp

    app.register_blueprint(auth_bp)
    app.register_blueprint(users_bp)
    app.register_blueprint(organizations_bp)
    app.register_blueprint(projects_bp)
    app.register_blueprint(tasks_bp)
    app.register_blueprint(comments_bp)
    app.register_blueprint(files_bp)
    app.register_blueprint(notifications_bp)
    app.register_blueprint(dashboard_bp)

    # --- Centralized error handling (never leak stack traces) ---
    @app.errorhandler(404)
    def not_found(e):
        if _wants_json():
            return jsonify({"success": False, "message": "Resource not found."}), 404
        return send_from_directory(FRONTEND_DIR, "index.html")

    @app.errorhandler(413)
    def too_large(e):
        return jsonify({"success": False, "message": "File is too large. Maximum upload size is 15MB."}), 413

    @app.errorhandler(400)
    def bad_request(e):
        return jsonify({"success": False, "message": "Bad request."}), 400

    @app.errorhandler(500)
    def server_error(e):
        app.logger.error(f"Internal server error: {e}")
        return jsonify({"success": False, "message": "Something went wrong. Please try again."}), 500

    def _wants_json():
        from flask import request
        return request.path.startswith("/api/")

    # --- Serve frontend ---
    @app.route("/")
    def index():
        return send_from_directory(FRONTEND_DIR, "index.html")

    @app.route("/<path:path>")
    def frontend_files(path):
        full_path = os.path.join(FRONTEND_DIR, path)
        if os.path.isfile(full_path):
            return send_from_directory(FRONTEND_DIR, path)
        # SPA-ish fallback for direct navigation to html pages without extension safety
        return send_from_directory(FRONTEND_DIR, "index.html")

    with app.app_context():
        db.create_all()
        from seed import seed_demo_data
        seed_demo_data()

    return app


app = create_app()

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    app.run(host="127.0.0.1", port=port, debug=os.environ.get("FLASK_DEBUG", "false").lower() == "true")
