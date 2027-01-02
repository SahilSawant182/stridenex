import { apiService } from "./api.services";

export interface College {
    name: string;
    college_name: string;
    status: string;
    registration_number: string;
    approved_status: string;
    college_code: string | null;
    university: string | null;
    college_type: string | null;
    website: string | null;
    is_active: number;
    country: string | null;
    state: string | null;
    district: string | null;
    city: string | null;
    taluka: string | null;
    approved_status_workflow: string | null;
    tahsil: string | null;
}

export interface CreateStudentPayload {
  first_name: string;
  last_name: string;
  mobile_no: string;
  email_id: string;
  stream: string;
  courses_type: Array<{ course_type: string }>;
  college: string;
  course: string;
  department: string;
  academic_year: string;
  semester: string;
  current_year?: string;
  date_of_birth: string;
  skill: Array<{ skill: string }>;
  career_interest: Array<{ career_interest: string }>;
  github?: string;
  linkedin?: string;
  resume?: File | null;
  other_college?: string;
}

export interface OtpResponse {
    message: string;
    data?: string;
}

export interface EmailOtpResponse {
    message: {
        status: string;
        message: string;
    };
}

export interface OtpVerification {
    message: string;
    data: {
        success: boolean
    }
}

// Send mobile OTP
export const sendMobileOTP = async (mobileNo: string, email: string): Promise<OtpResponse> => {
    try {
        const response = await apiService.get(
            `method/stridenex_app.api_stridenex_app.app.send_mobile_otp`,
            {
                params: {
                    mobile_no: mobileNo,
                    email: email
                }
            }
        );
        return response;
    } catch (error) {
        console.error("Error sending mobile OTP:", error);
        throw error;
    }
};

// Verify mobile OTP
export const verifyMobileOTP = async (mobileNo: string, otp: string, email: string): Promise<any> => {
    try {
        const response = await apiService.get(
            `method/stridenex_app.api_stridenex_app.app.validate_mobile_otp?mobile_no=${encodeURIComponent(mobileNo)}&otp=${encodeURIComponent(otp)}&email=${encodeURIComponent(email)}`
        );
        return response;
    } catch (error) {
        console.error("Error verifying mobile OTP:", error);
        throw error;
    }
};

// ============ NEW WHATSAPP OTP APIS ============

export const sendWhatsappOTP = async (mobileNo: string): Promise<OtpResponse> => {
    try {
        const mobile_number = mobileNo.length === 10 ? `91${mobileNo}` : mobileNo;
        const response = await apiService.post(
            `method/stridenex_app.api_stridenex_app.whatspp.send_verification_otp`,
            { mobile_number }
        );
        return response;
    } catch (error) {
        console.error("Error sending WhatsApp OTP:", error);
        throw error;
    }
};

export const verifyWhatsappOTP = async (mobileNo: string, otp: string): Promise<any> => {
    try {
        const mobile_number = mobileNo.length === 10 ? `91${mobileNo}` : mobileNo;
        const response = await apiService.post(
            `method/stridenex_app.api_stridenex_app.whatspp.verify_verification_otp`,
            { mobile_number, otp }
        );
        return response;
    } catch (error) {
        console.error("Error verifying WhatsApp OTP:", error);
        throw error;
    }
};

// ============ NEW EMAIL OTP APIS ============

// Send email OTP
export const sendEmailOTP = async (email: string): Promise<EmailOtpResponse> => {
    try {
        const response = await apiService.get(
            `method/stridenex_app.api_stridenex_app.app.send_email_otp?email=${encodeURIComponent(email)}`
        );
        return response;
    } catch (error) {
        console.error("Error sending email OTP:", error);
        throw error;
    }
};

// Verify email OTP
export const verifyEmailOTP = async (email: string, otp: string): Promise<any> => {
    try {
        const response = await apiService.get(
            `method/stridenex_app.api_stridenex_app.app.validate_email_otp?email=${encodeURIComponent(email)}&otp=${encodeURIComponent(otp)}`
        );
        return response;
    } catch (error) {
        console.error("Error verifying email OTP:", error);
        throw error;
    }
};

// Remembers a verified email in this browser: right after signup there are no API keys to ask the backend with
const VERIFIED_EMAIL_KEY = "verifiedEmail";

const sameEmail = (a: unknown, b: unknown) =>
  typeof a === "string" && typeof b === "string" && a.trim() !== "" && a.trim().toLowerCase() === b.trim().toLowerCase();

export const rememberEmailVerified = (email: string, verified: boolean) => {
  if (verified) localStorage.setItem(VERIFIED_EMAIL_KEY, email);
  else localStorage.removeItem(VERIFIED_EMAIL_KEY);
};

/** The signed-in user's saved verification progress, or null when it can't be loaded. */
export const getContactVerificationStatus = async (): Promise<{ email?: string; emailVerified: boolean } | null> => {
  try {
    const res = await apiService.get(
      `method/stridenex_app.api_stridenex_app.app.get_contact_verification_status`,
      { timeout: 8000 }
    );
    const status = res?.data ?? res?.message?.data ?? res?.message;
    if (typeof status?.email_verified !== "boolean" && typeof status?.email_verified !== "number") return null;
    return { email: status.email, emailVerified: Boolean(status.email_verified) };
  } catch {
    return null;
  }
};

/** Whether this email was verified before. The backend decides; this browser's note is for when it can't be asked. */
export const isEmailAlreadyVerified = async (email: string, signedIn: boolean): Promise<boolean> => {
  const status = signedIn ? await getContactVerificationStatus() : null;
  if (status && (!status.email || sameEmail(status.email, email))) {
    rememberEmailVerified(email, status.emailVerified);
    return status.emailVerified;
  }
  return sameEmail(localStorage.getItem(VERIFIED_EMAIL_KEY), email);
};

/** Used until the backend's limits are known, and when they can't be loaded. */
export const DEFAULT_STUDENT_LIMITS = { maxSkills: 15, maxCareerInterests: 3 };

/** The most skills and career interests a student may select. */
export const getStudentLimits = async (): Promise<typeof DEFAULT_STUDENT_LIMITS> => {
  const limit = (raw: unknown, fallback: number) => {
    const max = Number(raw);
    return Number.isInteger(max) && max > 0 ? max : fallback;
  };
  try {
    const res = await apiService.get(`method/stridenex_app.api_stridenex_app.student.student.get_student_skill_config`);
    const config = res?.data ?? res?.message?.data ?? res?.message;
    return {
      maxSkills: limit(config?.max_skills, DEFAULT_STUDENT_LIMITS.maxSkills),
      maxCareerInterests: limit(config?.max_career_interests, DEFAULT_STUDENT_LIMITS.maxCareerInterests)
    };
  } catch {
    return DEFAULT_STUDENT_LIMITS;
  }
};

/** Creates a custom skill. Unlike the dashboards' createSkill, a failure is only thrown, not shown in an alert. */
export const createSkill = (skill_name: string) =>
  apiService.post(`method/stridenex_app.stridenex_app.doctype.student.student.create_skill`, { skill_name });

export const createStudent = async (payload: CreateStudentPayload) => {
  try {
      // Create FormData for file upload
      const formData = new FormData();

      // Append all fields to FormData
      Object.keys(payload).forEach(key => {
        const value = payload[key as keyof CreateStudentPayload];
        
        if (key === 'resume' && value instanceof File) {
          // Append file separately
          formData.append('resume', value);
        } else if (key === 'courses_type' || key === 'skill' || key === 'career_interest') {
          // Append arrays as JSON strings
          formData.append(key, JSON.stringify(value));
        } else if (value !== null && value !== undefined) {
          // Append other fields
          formData.append(key, String(value));
        }
      });

      for (let pair of formData.entries()) {}

      const response = await apiService.post(
        `method/stridenex_app.api_stridenex_app.student.student.create_student`,
        formData,
        {
          headers: {
            'Content-Type': 'multipart/form-data',
          },
        }
      );

      return response;
  } catch (error) {
    console.error("Error creating student:", error);
    throw error;
  }
};

export interface AccountDeletionUser {
  email?: string;
  mobile_no?: string;
  full_name?: string;
  user_types?: string[];
}

export interface AccountDeletionPreview {
  user?: AccountDeletionUser;
  can_delete: boolean;
  blockers?: unknown[];
  warnings?: unknown[];
  will_be_deleted?: unknown;
  will_be_retained?: unknown;
}

export interface RequestWebDeletionOtpResponse {
  success?: boolean;
  status?: number;
  message?: string;
  email?: string;
  mobile_no?: string;
  expires_in_minutes?: number;
  expires_in_seconds?: number;
}

export interface VerifyWebDeletionOtpResponse {
  success: boolean;
  status?: number;
  deletion_token: string;
  expires_in_seconds?: number;
  expires_in_minutes?: number;
  email?: string;
  mobile_no?: string;
  preview: AccountDeletionPreview;
  message?: string;
}

export interface ConfirmAccountDeletionPayload {
  confirm_text: string;
  reason?: string;
  email?: string;
  mobile_no?: string;
  deletion_token?: string;
}

export interface AccountDeletionReceipt {
  success?: boolean;
  deleted_at?: string;
  user_types?: string[];
  deleted_summary?: Record<string, number | string>;
  retained_summary?: Record<string, number | string>;
  retention_policy_note?: string;
  [key: string]: unknown;
}

export interface ConfirmAccountDeletionResponse {
  success?: boolean;
  status?: number;
  message?: string;
  receipt?: AccountDeletionReceipt;
  deleted_at?: string;
  user_types?: string[];
  deleted_summary?: Record<string, number | string>;
  retained_summary?: Record<string, number | string>;
  retention_policy_note?: string;
  [key: string]: unknown;
}

const isPlainObject = (val: unknown): val is Record<string, unknown> =>
  Boolean(val) && typeof val === "object" && !Array.isArray(val);

const unwrapAccountDeletionPayload = <T,>(res: unknown): T => {
  const level1 =
    isPlainObject(res) && isPlainObject(res.message)
      ? res.message
      : res;

  if (isPlainObject(level1) && isPlainObject(level1.data)) {
    return {
      ...level1.data,
      status: level1.status,
      message:
        typeof level1.message === "string"
          ? level1.message
          : level1.data.message,
    } as T;
  }
  return level1 as T;
};

/** In-App Preview (Authenticated) */
export const getAccountDeletionPreview = async (): Promise<AccountDeletionPreview> => {
  const response = await apiService.post(
    "method/stridenex_app.api_stridenex_app.account_deletion.get_account_deletion_preview",
    {}
  );
  return unwrapAccountDeletionPayload(response);
};

/** Web Link — Step 1: Request 6-digit OTP (Guest — Email or Mobile) */
export const requestWebDeletionOtp = async (
  target: string | { email?: string; mobile_no?: string }
): Promise<RequestWebDeletionOtpResponse> => {
  const body =
    typeof target === "string"
      ? { email: target.trim().toLowerCase() }
      : target.mobile_no?.trim()
        ? { mobile_no: target.mobile_no.trim() }
        : { email: (target.email || "").trim().toLowerCase() };
  const response = await apiService.post(
    "method/stridenex_app.api_stridenex_app.account_deletion.request_web_deletion_otp",
    body
  );
  return unwrapAccountDeletionPayload(response);
};

/** Web Link — Step 2: Verify OTP & Get Preview (Guest — Email or Mobile) */
export const verifyWebDeletionOtp = async (
  target: string | { email?: string; mobile_no?: string },
  otp: string
): Promise<VerifyWebDeletionOtpResponse> => {
  const baseBody =
    typeof target === "string"
      ? { email: target.trim().toLowerCase() }
      : target.mobile_no?.trim()
        ? { mobile_no: target.mobile_no.trim() }
        : { email: (target.email || "").trim().toLowerCase() };
  const response = await apiService.post(
    "method/stridenex_app.api_stridenex_app.account_deletion.verify_web_deletion_otp",
    { ...baseBody, otp: otp.trim() }
  );
  return unwrapAccountDeletionPayload(response);
};

/** Confirm Account Deletion (Both In-App & Web) */
export const confirmAccountDeletion = async (
  payload: ConfirmAccountDeletionPayload
): Promise<ConfirmAccountDeletionResponse> => {
  const response = await apiService.post(
    "method/stridenex_app.api_stridenex_app.account_deletion.confirm_account_deletion",
    payload
  );
  return unwrapAccountDeletionPayload(response);
};
