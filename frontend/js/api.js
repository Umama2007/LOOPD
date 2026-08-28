/**
 * LOOPD API client.
 * Thin wrapper around fetch() that always sends credentials (session
 * cookie), parses JSON, and normalizes error handling so callers get a
 * consistent { success, message, ...data } shape or a thrown ApiError.
 */

class ApiError extends Error {
  constructor(message, status, payload) {
    super(message);
    this.status = status;
    this.payload = payload;
  }
}

const Api = {
  async request(path, { method = "GET", body, isForm = false } = {}) {
    const opts = {
      method,
      credentials: "include",
      headers: {},
    };

    if (body !== undefined) {
      if (isForm) {
        opts.body = body; // FormData — browser sets content-type w/ boundary
      } else {
        opts.headers["Content-Type"] = "application/json";
        opts.body = JSON.stringify(body);
      }
    }

    let response;
    try {
      response = await fetch(`/api${path}`, opts);
    } catch (networkErr) {
      throw new ApiError("Unable to reach the server. Check your connection.", 0, null);
    }

    let data = null;
    const contentType = response.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      data = await response.json().catch(() => null);
    }

    if (!response.ok) {
      const message = (data && data.message) || `Request failed (${response.status}).`;
      throw new ApiError(message, response.status, data);
    }

    return data;
  },

  get(path) {
    return this.request(path, { method: "GET" });
  },
  post(path, body) {
    return this.request(path, { method: "POST", body });
  },
  put(path, body) {
    return this.request(path, { method: "PUT", body });
  },
  del(path) {
    return this.request(path, { method: "DELETE" });
  },
  postForm(path, formData) {
    return this.request(path, { method: "POST", body: formData, isForm: true });
  },
};

window.Api = Api;
window.ApiError = ApiError;
