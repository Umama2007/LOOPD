"""
Secure file upload helpers.

Files are stored on disk under backend/uploads using randomly generated
stored filenames (never the user-supplied name) to avoid path traversal
or overwrite attacks. Extension + size are validated before saving.
"""
import os
import uuid

from werkzeug.utils import secure_filename

from config import Config


def allowed_file(filename: str) -> bool:
    if "." not in filename:
        return False
    ext = filename.rsplit(".", 1)[1].lower()
    return ext in Config.ALLOWED_EXTENSIONS


def save_upload(file_storage, organization_id: int):
    """
    Saves an uploaded file to a per-organization subfolder using a random
    stored filename. Returns (original_name, stored_name, relative_path, size, mime_type)
    or raises ValueError if invalid.
    """
    original_name = secure_filename(file_storage.filename or "")
    if not original_name:
        raise ValueError("Invalid file name.")
    if not allowed_file(original_name):
        raise ValueError("File type is not allowed.")

    ext = original_name.rsplit(".", 1)[1].lower()
    stored_name = f"{uuid.uuid4().hex}.{ext}"

    org_folder = os.path.join(Config.UPLOAD_FOLDER, str(organization_id))
    os.makedirs(org_folder, exist_ok=True)

    full_path = os.path.join(org_folder, stored_name)
    file_storage.save(full_path)

    size = os.path.getsize(full_path)
    if size > Config.MAX_CONTENT_LENGTH:
        os.remove(full_path)
        raise ValueError("File exceeds the maximum allowed size.")
    if size == 0:
        os.remove(full_path)
        raise ValueError("File is empty.")

    relative_path = os.path.join(str(organization_id), stored_name)
    mime_type = file_storage.mimetype or "application/octet-stream"

    return original_name, stored_name, relative_path, size, mime_type


def delete_upload(relative_path: str):
    full_path = os.path.join(Config.UPLOAD_FOLDER, relative_path)
    if os.path.exists(full_path) and os.path.isfile(full_path):
        os.remove(full_path)
