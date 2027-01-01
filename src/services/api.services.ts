import axios, { AxiosRequestConfig } from "axios";
import { filesInFormData, withStorageQuotaGuard } from "@/services/storageQuota.services";

const rawBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL || "";
export const BASE_URL = rawBaseUrl ? (rawBaseUrl.endsWith('/') ? rawBaseUrl : rawBaseUrl + '/') : '/';
export const BASE_DOMAIN = BASE_URL.replace(/\/api\/?$/, "") || "";

export const api = axios.create({
  baseURL: BASE_URL,
  timeout: 600000,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
    Accept: "application/json",
  },
});

export const getCleanToken = (key: string): string | null => {
  if (typeof window === "undefined") return null;
  const val = localStorage.getItem(key);
  if (!val || val === "undefined" || val === "null") return null;
  const trimmed = val.replace(/^["']|["']$/g, "").trim();
  if (trimmed === "") return null;
  return trimmed;
};

/** Send a multipart/form-data request with native fetch (keeps the boundary header intact). */
const sendFormData = async (config: AxiosRequestConfig, resolvedAuthHeader: string | null) => {
  let url = config.url || "";
  if (!url.startsWith("http")) {
    url = `${BASE_URL}${url.replace(/^\/+/, "")}`;
  }

  const fetchHeaders: Record<string, string> = {
    Accept: "application/json",
  };
  if (resolvedAuthHeader) {
    fetchHeaders["Authorization"] = resolvedAuthHeader;
  }
  // Note: Do NOT set Content-Type header so browser automatically sets multipart/form-data; boundary=...

  try {
    const fetchResponse = await fetch(url, {
      method: (config.method || "POST").toUpperCase(),
      credentials: "include",
      headers: fetchHeaders,
      body: config.data,
    });

    const resData = await fetchResponse.json();
    if (!fetchResponse.ok || (resData?.http_status_code && resData.http_status_code >= 400)) {
      const msg = resData?.message?.message || resData?.message || resData?.exception || `Request failed (${fetchResponse.status})`;
      const customError = new Error(typeof msg === "string" ? msg : JSON.stringify(msg));
      (customError as any).status = fetchResponse.status;
      (customError as any).response = { data: resData };
      throw customError;
    }

    return resData;
  } catch (err: any) {
    console.error(`API Error (${config.method || "POST"} ${config.url}):`, err.message || err);
    throw err;
  }
};

// Generic API caller with token injection
/**
 * Backends sometimes put a JSON payload inside an error string, e.g.
 * '{"message":{"success":false,"message":"Community already exists"}}'.
 * Dig out the human-readable message; return the input unchanged if it isn't JSON.
 */
export const extractReadableMessage = (value: any, depth = 0): string | null => {
  if (value == null || depth > 5) return null;
  if (typeof value === "string") {
    // Frappe HTML-escapes frappe.throw() text, so JSON may arrive as {&quot;message&quot;: ...}.
    const trimmed = value
      .trim()
      .replace(/&quot;|&#34;|&#x22;/gi, '"')
      .replace(/&#39;|&#x27;|&apos;/gi, "'")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&amp;/gi, "&");
    if (!trimmed) return null;
    if (trimmed.startsWith("{") || trimmed.startsWith("[") || trimmed.startsWith('"')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (typeof parsed !== "string" || parsed !== trimmed) {
          return extractReadableMessage(parsed, depth + 1) || trimmed;
        }
      } catch {
        // not JSON: fall through and use the text as-is
      }
    }
    return trimmed;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const msg = extractReadableMessage(item, depth + 1);
      if (msg) return msg;
    }
    return null;
  }
  if (typeof value === "object") {
    return (
      extractReadableMessage(value.message, depth + 1) ||
      extractReadableMessage(value.error, depth + 1) ||
      extractReadableMessage(value.detail, depth + 1)
    );
  }
  return null;
};

/** Parse JSON-in-a-string payloads and report whether any `message` level has success === false. */
const parseIfJson = (v: any) => {
  if (typeof v !== "string") return v;
  const t = v.trim();
  if (!t.startsWith("{")) return v;
  try { return JSON.parse(t); } catch { return v; }
};
const findFailure = (data: any): any | null => {
  let cur = parseIfJson(data);
  for (let i = 0; i < 5 && cur && typeof cur === "object"; i++) {
    if (cur.success === false) return cur;
    cur = parseIfJson(cur.message);
  }
  return null;
};

export function getAuthorizationHeader(): string | null {
  const apiKey = getCleanToken("apiKey") || getCleanToken("api_key");
  const apiSecret = getCleanToken("apiSecret") || getCleanToken("api_secret");
  const rawToken = getCleanToken("token") || getCleanToken("authToken") || getCleanToken("access_token");

  if (apiKey && apiSecret) return `token ${apiKey}:${apiSecret}`;
  if (!rawToken) return null;
  return rawToken.startsWith("token ") || rawToken.startsWith("Bearer ")
    ? rawToken
    : `token ${rawToken}`;
}

const apiRequest = async (config: AxiosRequestConfig) => {
  const isAuthRoute =
    typeof config.url === "string" &&
    (config.url.includes("login") ||
      config.url.includes("signup") ||
      config.url.includes("forgot_password") ||
      config.url.includes("reset_user_password") ||
      config.url.includes("send_email_otp") ||
      config.url.includes("validate_email_otp") ||
      config.url.includes("send_mobile_otp") ||
      config.url.includes("validate_mobile_otp") ||
      config.url.includes("send_verification_otp") ||
      config.url.includes("verify_verification_otp") ||
      config.url.includes("request_web_deletion_otp") ||
      config.url.includes("verify_web_deletion_otp") ||
      (config.url.includes("confirm_account_deletion") && Boolean(config.data?.deletion_token)));

  const resolvedAuthHeader = isAuthRoute ? null : getAuthorizationHeader();

  // If request data is FormData, send via native fetch to guarantee multipart/form-data boundary.
  // Uploads carrying files are checked against the organization's storage quota first.
  if (typeof FormData !== "undefined" && config.data instanceof FormData) {
    const files = isAuthRoute ? [] : filesInFormData(config.data);
    return withStorageQuotaGuard(files, () => sendFormData(config, resolvedAuthHeader));
  }

  const headers: any = {
    ...(resolvedAuthHeader ? { Authorization: resolvedAuthHeader } : {}),
    ...config.headers, // user-provided headers override if explicitly given
  };

  try {
    const response = await api({ ...config, headers });
    
    const failure = findFailure(response.data);
    if (failure) {
      const errorMessage = extractReadableMessage(failure) || "Operation failed";
      const customError = new Error(errorMessage);
      (customError as any).status = 400; // Mock status
      (customError as any).response = { data: response.data };
      throw customError;
    }

    return response.data;
  } catch (error: any) {
    if (error.response?.status === 401 && typeof window !== "undefined") {
      const storedKey = localStorage.getItem("apiKey");
      const storedSecret = localStorage.getItem("apiSecret");
      if (storedKey === "undefined" || storedKey === "null" || storedSecret === "undefined" || storedSecret === "null") {
        localStorage.removeItem("apiKey");
        localStorage.removeItem("apiSecret");
      }
    }

    if (axios.isCancel(error)) {
      // Deliberately aborted (e.g. superseded by a newer request): not an error.
    } else if (error.response && error.response.status >= 400 && error.response.status < 500) {
      console.warn(`API Warning (${config.method} ${config.url}):`, error.message || "Request failed");
    } else {
      console.error(`API Error (${config.method} ${config.url}):`, error.message || "Request failed");
    }

    if (error.response && error.response.data) {
      let data = error.response.data;
      if (typeof data === "string") {
        try { data = JSON.parse(data); } catch { data = { message: data }; }
      }
      // Extract the most meaningful error message from Frappe/ERPNext response
      let serverMessage = null;

      if (data.exception && (data.exc_type === "ValidationError" || String(data.exception).includes("ValidationError"))) {
        const excStr = String(data.exception);
        const index = excStr.indexOf(":");
        serverMessage = index !== -1 ? excStr.slice(index + 1).trim() : excStr;
      }

      if (!serverMessage && data._server_messages) {
        try {
          const messages = typeof data._server_messages === 'string' ? JSON.parse(data._server_messages) : data._server_messages;
          if (Array.isArray(messages)) {
            serverMessage = messages.map((m: any) => {
              const msgObj = typeof m === 'string' ? JSON.parse(m) : m;
              return msgObj?.message;
            }).filter(Boolean).join(", ");
          }
        } catch (e) {
          console.error("Error parsing _server_messages", e);
        }
      }

      if (!serverMessage && data.exception) {
        const excStr = String(data.exception);
        const index = excStr.indexOf(":");
        serverMessage = index !== -1 ? excStr.slice(index + 1).trim() : excStr;
      }

      if (!serverMessage) {
        if (data.message && data.message.success === false && data.message.message) {
          serverMessage = data.message.message;
        } else {
          serverMessage = data.message || (data.exc && typeof data.exc === 'string' && !data.exc.includes("Traceback") ? data.exc : null);
        }
      }

      // Unwrap JSON embedded in the message (e.g. frappe.throw(json.dumps({...})))
      if (serverMessage && typeof serverMessage === 'string') {
        serverMessage = extractReadableMessage(serverMessage) || serverMessage;
      } else if (serverMessage && typeof serverMessage === 'object') {
        serverMessage = extractReadableMessage(serverMessage);
      }

      // Strip HTML tags from message
      if (serverMessage && typeof serverMessage === 'string') {
        serverMessage = serverMessage.replace(/<[^>]*>/g, '').trim();
      }

      // Cleanup common raw database errors
      if (serverMessage && typeof serverMessage === 'string') {
        // Data too long error
        if (serverMessage.includes("Data too long for column")) {
          const match = serverMessage.match(/column '([^']+)'/);
          const columnName = match ? match[1] : "one of the fields";
          serverMessage = `The content in the '${columnName}' field is too long. Please shorten it.`;
        }
        // Duplicate entry error
        else if (serverMessage.includes("Duplicate entry")) {
          const match = serverMessage.match(/for key '([^']+)'/);
          const keyName = match ? match[1] : "this value";
          serverMessage = `This ${keyName.includes('primary') ? 'record' : keyName} already exists. Please use a unique value.`;
        }
        // General cleanup: remove (code, "message") wrapping if present
        else if (serverMessage.startsWith("(") && serverMessage.endsWith(")")) {
          const parts = serverMessage.match(/\(([^,]+),\s*"([^"]+)"\)/);
          if (parts && parts[2]) {
            serverMessage = parts[2];
          }
        }
      }

      const errorMessage = typeof serverMessage === 'string' ? serverMessage : (error.message || "An unexpected error occurred");
      const customError = new Error(errorMessage);
      (customError as any).status = error.response.status;
      (customError as any).data = data;
      (customError as any).response = error.response; // keep original response for UI catch blocks
      throw customError;
    }
    throw error;
  }
};

export const apiService = {
  get: (url: string, config?: AxiosRequestConfig) => apiRequest({ ...config, method: "GET", url }),
  post: (url: string, data?: any, config?: AxiosRequestConfig) => apiRequest({ ...config, method: "POST", url, data }),
  put: (url: string, data?: any, config?: AxiosRequestConfig) => apiRequest({ ...config, method: "PUT", url, data }),
  patch: (url: string, data?: any, config?: AxiosRequestConfig) => apiRequest({ ...config, method: "PATCH", url, data }),
  delete: (url: string, config?: AxiosRequestConfig) => apiRequest({ ...config, method: "DELETE", url }),
};

/**
 * Upload a profile picture file to Frappe.
 * Uses multipart/form-data so the binary is sent correctly.
 */
export const uploadProfilePicture = (file: File): Promise<{ file_url: string; file_name: string }> =>
  withStorageQuotaGuard([file], () => uploadProfilePictureRequest(file));

const uploadProfilePictureRequest = async (file: File): Promise<{ file_url: string; file_name: string }> => {
  const apiKey = getCleanToken("apiKey");
  const apiSecret = getCleanToken("apiSecret");

  const formData = new FormData();
  formData.append("file", file);

  const response = await fetch(
    `${BASE_URL}method/stridenex_app.api_stridenex_app.app.upload_profile_picture`,
    {
      method: "POST",
      credentials: "include",
      headers: {
        ...(apiKey && apiSecret ? { Authorization: `token ${apiKey}:${apiSecret}` } : {}),
      },
      body: formData,
    }
  );

  const data = await response.json();

  if (!response.ok || data?.http_status_code >= 400) {
    const msg =
      data?.message ||
      data?.exception ||
      `Upload failed (HTTP ${response.status})`;
    throw Object.assign(new Error(typeof msg === "string" ? msg : JSON.stringify(msg)), {
      status: response.status,
      response: { data },
    });
  }

  // Frappe wraps response in { message: { ... } } or sets response.data for gen_response
  const payload = data?.data ?? data?.message ?? data;
  if (!payload?.file_url) {
    throw new Error("Upload succeeded but no file URL was returned");
  }

  return { file_url: payload.file_url, file_name: payload.file_name };
};

/**
 * Upload a document/file to Frappe via upload_file_api endpoint.
 */
export const uploadFileApi = (
  file: File,
  doctype: string = "Student",
  docname: string = "",
  fieldname: string = "marksheet"
): Promise<{ file_url: string; file_name: string }> =>
  withStorageQuotaGuard([file], () => uploadFileApiRequest(file, doctype, docname, fieldname));

const uploadFileApiRequest = async (
  file: File,
  doctype: string,
  docname: string,
  fieldname: string
): Promise<{ file_url: string; file_name: string }> => {
  const apiKey = getCleanToken("apiKey");
  const apiSecret = getCleanToken("apiSecret");

  const formData = new FormData();
  formData.append("file", file);
  if (doctype) formData.append("doctype", doctype);
  if (docname) formData.append("docname", docname);
  if (fieldname) formData.append("fieldname", fieldname);
  formData.append("is_private", "0");

  const headers: Record<string, string> = {};
  if (apiKey && apiSecret) {
    headers["Authorization"] = `token ${apiKey}:${apiSecret}`;
  }

  const response = await fetch(
    `${BASE_DOMAIN}/api/method/stridenex_app.api_stridenex_app.app.upload_file_api`,
    {
      method: "POST",
      credentials: "include",
      headers,
      body: formData,
    }
  );

  const data = await response.json();

  if (!response.ok || data?.http_status_code >= 400) {
    const msg =
      data?.message?.message ||
      data?.message ||
      data?.exception ||
      `Upload failed (HTTP ${response.status})`;
    throw Object.assign(new Error(typeof msg === "string" ? msg : JSON.stringify(msg)), {
      status: response.status,
      response: { data },
    });
  }

  const payload = data?.data ?? data?.message ?? data;
  const fileUrl = payload?.file_url || payload?.message?.file_url || (typeof payload === "string" ? payload : "");

  return {
    file_url: fileUrl,
    file_name: payload?.file_name || payload?.name || file.name,
  };
};


export const getSkillScore = async (data: { student: string }) => {
  return apiRequest({
    url: "method/nexedu.skill_ledger.doctype.student_skill.student_skill.get_skill_score",
    method: "POST",
    data,
  });
};

export const createCategory = async (data: { category_name: string, description: string, parent_category: string }) => {
  return apiRequest({
    url: "method/stridenex_app.stridenex_app.doctype.community.community.create_category",
    method: "POST",
    data,
  });
};

/**
 * Fetch the profile picture URL for the current user.
 */
export const getProfilePicture = async (): Promise<string | null> => {
  const apiKey = getCleanToken("apiKey");
  const apiSecret = getCleanToken("apiSecret");

  if (!apiKey || !apiSecret) return null;

  const response = await fetch(
    `${BASE_URL}method/stridenex_app.api_stridenex_app.app.get_profile_picture`,
    {
      method: "GET",
      credentials: "include",
      headers: {
        Authorization: `token ${apiKey}:${apiSecret}`,
        Accept: "application/json",
      },
    }
  );

  if (!response.ok) return null;
  const data = await response.json();
  return data?.data?.user_image ?? data?.message?.user_image ?? null;
};

/**
 * Build an absolute URL for a Frappe file_url so it can be rendered in an <img> tag.
 * Private Frappe files have paths like /private/files/... which need the backend domain prepended.
 */
export const buildProfileImageUrl = (fileUrl: string | null | undefined): string | null => {
  if (!fileUrl) return null;
  if (fileUrl.startsWith("http")) return fileUrl;
  return `${BASE_DOMAIN}${fileUrl}`;
};

export const createCommunity = async (payload: {
  community_name: string;
  description: string;
  community_type: string;
  user_type: string;
  community_owner: string;
}) => {
  const fallback = "Failed to create community";
  try {
    // apiRequest already returns the Axios body; unwrap Frappe's `message` envelope.
    const res = await apiRequest({
      method: "POST",
      url: "method/stridenex_app.stridenex_app.doctype.community.community.create_community",
      data: payload,
    });
    const result = res?.message && typeof res.message === "object" ? res.message : res;
    if (result?.success === false) {
      throw new Error(extractReadableMessage(result) || fallback);
    }
    return result;
  } catch (error: any) {
    // 400 / 409 / 500: surface the backend's reason (e.g. "Community already exists").
    const rawData = error?.response?.data ?? error?.data;
    const msg =
      extractReadableMessage(rawData?._server_messages) ||
      extractReadableMessage(rawData?.message) ||
      extractReadableMessage(rawData) ||
      extractReadableMessage(error?.message) ||
      fallback;
    const wrapped = new Error(msg);
    (wrapped as any).status = error?.response?.status ?? error?.status;
    throw wrapped;
  }
};

export interface CommunitiesPagination {
  page: number;
  page_size: number;
  total_count: number;
  total_pages: number;
}

/**
 * Fetch one page of communities, filtered server-side by `search`
 * (community_name / description). Frappe's `message` envelope is unwrapped and
 * the result normalized to { success, data, pagination }.
 */
export const getCommunities = async ({
  user,
  userType,
  page = 1,
  pageSize = 20,
  search = "",
}: {
  user: string;
  userType?: string;
  page?: number;
  pageSize?: number;
  search?: string;
}): Promise<{ success: boolean; data: any[]; pagination: CommunitiesPagination }> => {
  const res = await apiRequest({
    method: "POST",
    url: "method/stridenex_app.stridenex_app.doctype.community.community.get_communities",
    data: {
      user,
      ...(userType ? { user_type: userType } : {}),
      page,
      page_size: pageSize,
      search: search.trim() || undefined,
    },
  });

  const payload = res?.message && typeof res.message === "object" && !Array.isArray(res.message) ? res.message : res;
  if (payload?.success === false) {
    throw new Error(typeof payload?.message === "string" ? payload.message : "Failed to load communities");
  }

  const data: any[] = Array.isArray(payload?.data)
    ? payload.data
    : Array.isArray(payload?.communities)
      ? payload.communities
      : Array.isArray(payload)
        ? payload
        : [];

  const p = payload?.pagination || {};
  const pagination: CommunitiesPagination = {
    page: Number(p.page) || page,
    page_size: Number(p.page_size) || pageSize,
    total_count: Number(p.total_count ?? data.length) || 0,
    total_pages: Number(p.total_pages ?? 1) || 0,
  };

  return { success: true, data, pagination };
};

export const joinCommunity = async (payload: { community: string; student: string }) => {
  return apiRequest({
    method: "POST",
    url: "method/stridenex_app.stridenex_app.doctype.community.community.join_community",
    data: payload,
  });
};

export const leaveCommunity = async (payload: { community: string; student: string }) => {
  return apiRequest({
    method: "POST",
    url: "method/stridenex_app.stridenex_app.doctype.community.community.leave_community",
    data: payload,
  });
};

export const getCommunity = async (payload: {
  community: string;
}) => {
  return apiRequest({
    method: "POST",
    url: "method/stridenex_app.stridenex_app.doctype.community.community.get_community",
    data: payload,
  });
};

/**
 * Permanently delete a community (owner only). Frappe wraps whitelisted
 * responses in `message`, so the inner payload is unwrapped here.
 * Resolves to { success, message, data: { name } }; throws if success is false.
 */
export const deleteCommunity = async (communityId: string) => {
  const res = await apiRequest({
    method: "POST",
    url: "method/stridenex_app.stridenex_app.doctype.community.community.delete_community",
    data: { community: communityId },
  });
  const payload = res?.message && typeof res.message === "object" ? res.message : res;
  if (payload?.success === false) {
    throw new Error(
      typeof payload?.message === "string" ? payload.message : "Failed to delete community"
    );
  }
  return payload;
};

export const createPost = async (payload: {
  community: string;
  user: string;
  content: string;
  post_type: string;
  category: string;
}) => {
  return apiRequest({
    method: "POST",
    url: "method/stridenex_app.stridenex_app.doctype.community.community.create_post",
    data: payload,
  });
};

export const getPosts = async (payload: {
  community: string;
  category: string;
}) => {
  return apiRequest({
    method: "POST",
    url: "method/stridenex_app.stridenex_app.doctype.community.community.get_posts",
    data: payload,
  });
};

export const getPostDetail = async (payload: {
  post: string;
}) => {
  return apiRequest({
    method: "POST",
    url: "method/stridenex_app.stridenex_app.doctype.community.community.get_post_detail",
    data: payload,
  });
};

export const postComment = async (payload: {
  post: string;
  comment: string;
  parent_comment: string;
  student: string;
}) => {
  return apiRequest({
    method: "POST",
    url: "method/stridenex_app.stridenex_app.doctype.community.community.post_comment",
    data: payload,
  });
};

export const toggleCommentLike = async (payload: { comment: string }) => {
  return apiRequest({
    method: "POST",
    url: "method/stridenex_app.stridenex_app.doctype.community.community.toggle_comment_like",
    data: payload,
  });
};

/**
 * Submit a rating and review for a completed mentor session booking.
 * Maps to: submit_review(booking_name, rating, review, skill_highlights)
 */
export const submitSessionReview = async (payload: {
  booking_name: string;
  rating: number;
  review: string;
  skill_highlights?: string;
}) => {
  return apiRequest({
    method: "POST",
    url: "method/stridenex_app.stridenex_app.doctype.mentor_session_booking.mentor_session_booking.submit_review",
    data: payload,
  });
};

/**
 * Check if the current student has already reviewed a booking.
 */
export const getSessionReviewStatus = async (payload: { booking_name: string }) => {
  return apiRequest({
    method: "POST",
    url: "method/stridenex_app.stridenex_app.doctype.mentor_session_booking.mentor_session_booking.get_review_status",
    data: payload,
  });
};

export const updateCommunityMemberStatus = async (payload: { name: string; status: string }) => {
  return apiRequest({
    method: "POST",
    url: "method/stridenex_app.stridenex_app.doctype.community_member.community_member.update_community_member_status",
    data: payload,
  });
};

export const removeCommunityMember = async (payload: { name: string }) => {
  return apiRequest({
    method: "POST",
    url: "method/stridenex_app.stridenex_app.doctype.community_member.community_member.remove_community_member",
    data: payload,
  });
};

export const getReferenceCard = async (payload: { reference_code: string; module: string }) => {
  return apiRequest({
    method: "POST",
    url: "method/stridenex_app.stridenex_app.doctype.stridenex_partner.stridenex_partner.get_reference_card",
    data: payload,
  });
};

export const getReferralModuleCount = async (payload: { referral_code: string }) => {
  return apiRequest({
    method: "POST",
    url: "method/stridenex_app.stridenex_app.doctype.referal_details.referal_details.get_referral_module_count",
    data: payload,
  });
};