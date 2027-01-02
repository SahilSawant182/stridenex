"use client";

import React, { useEffect, useState, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import OnboardingLayout from "./OnboardingLayout";
import { SessionCheck, useOnboardingSession } from "./onboardingSession";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import DynamicForm from "@/components/forms/DynamicForm";
import { FormField } from "@/types/doctypes.types";
import { BASE_URL, getCleanToken } from "@/services/api.services";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { ChevronDown, Plus, Trash2, Loader2 } from "lucide-react";
import { Busy, useOtpRequest } from "./otpRequest";
import axios from "axios";
import { ContactPersonsTable } from "@/components/ContactPersonsTable";
import { displayMessage, stripHtmlAndUnescape } from "@/utils/error.utils";
import { INVALID_MOBILE_MESSAGE, isValidMobile, validateEmail, withMobileError } from "@/lib/validators";
import Dropdown from "@/components/ui/Dropdown";
import {
  sendMobileOTP,
  verifyMobileOTP,
  sendWhatsappOTP,
  verifyWhatsappOTP,
  sendEmailOTP,
  verifyEmailOTP
} from "@/services/onboarding.services";

interface CollegeOnboardingProps {
  onSubmit?: (data: any) => Promise<void>;
  onSkip?: () => void;
}

interface ContactPerson {
  title: string;
  first_name: string;
  last_name: string;
  designation: string;
  contact_no: string;
  is_admin?: boolean;
  email?: string;
}

/** The row as it is checked and saved: no stray spaces, and a bare number without the +91 prefix. */
const trimmedContact = (person: ContactPerson): ContactPerson => ({
  ...person,
  title: (person.title || "").trim(),
  first_name: (person.first_name || "").trim(),
  last_name: (person.last_name || "").trim(),
  designation: (person.designation || "").trim(),
  contact_no: (person.contact_no || "").trim().replace(/^\+91/, "").replace(/[\s-]/g, ""),
});

const contactPersonsError = (persons: ContactPerson[]): string => {
  const rows = persons.map(trimmedContact);
  if (rows.some(p => !p.title || !p.first_name || !p.last_name || !p.designation || !p.contact_no)) {
    return "All contact person fields are required";
  }
  return rows.every(p => isValidMobile(p.contact_no)) ? "" : INVALID_MOBILE_MESSAGE;
};

interface Course {
  stream: string;
}

interface Option {
  value: string;
  label: string;
}

interface AddedCourseRow {
  id: string;
  course_type: string;
  stream: string;
  course: string;
  department: string[];
}

const parseDepartmentList = (dept: unknown): string[] => {
  if (Array.isArray(dept)) {
    return Array.from(new Set(dept.map((d) => String(d).trim()).filter(Boolean)));
  }
  if (typeof dept === "string") {
    return Array.from(new Set(dept.split(",").map((d) => d.trim()).filter(Boolean)));
  }
  return [];
};

type Step = 1 | 2 | 3 | 4;

// Using BASE_URL from api.services

// The backend refuses anything earlier as well
const MIN_ESTABLISHMENT_YEAR = 1800;

export default function CollegeOnboarding({
  onSubmit,
  onSkip
}: CollegeOnboardingProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isMobileSource = searchParams.get("source") === "mobile";
  const { apiKey, apiSecret, currentUser, isOnboarded, isInitialized, updateOnboardedFlag, logout } = useAuth();
  const session = useOnboardingSession(isMobileSource ? "https://testwebstridenex.quantcloud.in/login" : "/login");
  const [currentStep, setCurrentStep] = useState<Step>(1);
  const [loading, setLoading] = useState(false);
  const [hasCreatedRecord, setHasCreatedRecord] = useState(false);
  const [createdCollegeName, setCreatedCollegeName] = useState("");
  // Fields changed since this step opened, so that a slow get_college reply doesn't undo them
  const editedFieldsRef = useRef(new Set<string>());
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [designationOptions, setDesignationOptions] = useState<Option[]>([]);
  const [salutationOptions, setSalutationOptions] = useState<Option[]>([]);
  const [streamOptions, setStreamOptions] = useState<Option[]>([]);
  const [loadingDesignations, setLoadingDesignations] = useState(false);
  const [loadingSalutations, setLoadingSalutations] = useState(false);
  const [loadingStreams, setLoadingStreams] = useState(false);
  const [designationError, setDesignationError] = useState("");
  const [salutationError, setSalutationError] = useState("");
  const [streamError, setStreamError] = useState("");

  const [openDesignationDropdown, setOpenDesignationDropdown] = useState<number | null>(null);
  const [openStreamDropdown, setOpenStreamDropdown] = useState<number | null>(null);

  const designationDropdownRefs = useRef<(HTMLDivElement | null)[]>([]);
  const streamDropdownRefs = useRef<(HTMLDivElement | null)[]>([]);

  const [contactPersons, setContactPersons] = useState<ContactPerson[]>([
    { title: "", first_name: "", last_name: "", designation: "", contact_no: "", is_admin: true, email: "" }
  ]);

  const [courses, setCourses] = useState<Course[]>([
    { stream: "" }
  ]);

  const [selectedCourseTypes, setSelectedCourseTypes] = useState<string[]>([]);
  const [selectedStreams, setSelectedStreams] = useState<string[]>([]);
  const [selectedCourses, setSelectedCourses] = useState<string[]>([]);
  const [selectedDepartments, setSelectedDepartments] = useState<string[]>([]);
  const [addedCourses, setAddedCourses] = useState<AddedCourseRow[]>([]);
  const [coursesList, setCoursesList] = useState<any[]>([]);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [emailVerificationCode, setEmailVerificationCode] = useState("");
  const [mobileVerificationCode, setMobileVerificationCode] = useState("");
  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [mobileOtpSent, setMobileOtpSent] = useState(false);
  const [mobileOtpMethod, setMobileOtpMethod] = useState<'sms' | 'whatsapp' | null>(null);
  const [emailTimer, setEmailTimer] = useState(0);
  const { otpRequest, otpBusy, otpBusyRef, trackOtpRequest } = useOtpRequest();
  const [mobileTimer, setMobileTimer] = useState(0);

  const [formData, setFormData] = useState({  
    college_name: "",
    trust__governing_body: "",             
    year_of_establishment: "",
    intake_capacity: "",
    country: "India",
    college_code: "",
    state: "",
    university: "",
    district: "",
    college_type: "",
    tahsil: "",
    website: "",
    city: "",
    email: "",
    isActive: true,
    approvedStatus: "Pending",
    emailVerified: false,
    mobileNo: "",
    mobileVerified: false,
    gst_number: "",
    address_line_1: "",
    address_line2: "",
    pincode: ""
  });

  useEffect(() => {
    const fetchInitialData = async () => {
      const flag = parseInt(isOnboarded || "0", 10);
      if (flag === 1) {
        setCurrentStep(2);
      } else if (flag === 2) {
        setCurrentStep(3);
        setHasCreatedRecord(true);
      } else if (flag === 3) {
        setCurrentStep(4);
        setHasCreatedRecord(true);
      } else if (flag >= 4) {
        router.push("/college/dashboard");
        return;
      }

      const userEmail = localStorage.getItem("userEmail") || currentUser || "";
      if (userEmail) {
        setFormData(prev => ({
          ...prev,
          email: userEmail,
          emailVerified: flag >= 1 ? true : prev.emailVerified,
          mobileVerified: flag >= 1 ? true : prev.mobileVerified
        }));
      }
    };

    if (isInitialized) {
      fetchInitialData();
    }
  }, [isOnboarded, isInitialized, currentUser, router]);

  useEffect(() => {
    editedFieldsRef.current.clear();
  }, [currentStep]);

  useEffect(() => {
    const userEmail = localStorage.getItem("userEmail") || currentUser || formData.email || "";
    if (userEmail && currentStep >= 2) {
      fetchCollegeData(userEmail);
    }
  }, [currentStep, currentUser]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      designationDropdownRefs.current.forEach((ref, index) => {
        if (ref && !ref.contains(event.target as Node) && openDesignationDropdown === index) {
          setOpenDesignationDropdown(null);
        }
      });
      streamDropdownRefs.current.forEach((ref, index) => {
        if (ref && !ref.contains(event.target as Node) && openStreamDropdown === index) {
          setOpenStreamDropdown(null);
        }
      });
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [openDesignationDropdown, openStreamDropdown]);

  useEffect(() => {
    fetchDesignations();
    fetchSalutations();
    fetchStreams();
  }, []);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (emailTimer > 0) {
      interval = setInterval(() => {
        setEmailTimer(prev => prev - 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [emailTimer]);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (mobileTimer > 0) {
      interval = setInterval(() => {
        setMobileTimer(prev => prev - 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [mobileTimer]);

  const handleSendEmailOTP = async () => {
    if (otpBusyRef.current) return;
    const emailValidation = validateEmail(formData.email);
    if (!emailValidation.isValid) {
      setFieldErrors(prev => ({ ...prev, email: emailValidation.error || "Invalid email" }));
      return;
    }
    setError("");
    setSuccess("");
    trackOtpRequest("sendEmail");
    try {
      const response = await sendEmailOTP(formData.email);
      if (response?.message?.status === "success") {
        setSuccess(response.message.message || "Verification code sent to your email");
        setEmailOtpSent(true);
        setEmailTimer(120);
      } else {
        setError(response?.message?.message || "Failed to send OTP");
      }
    } catch (err: any) {
      setError(err?.response?.data?.message?.message || "Failed to send verification code");
    } finally {
      trackOtpRequest(null);
    }
  };

  const handleVerifyEmail = async () => {
    if (otpBusyRef.current) return;
    setError("");
    setSuccess("");
    trackOtpRequest("verifyEmail");
    try {
      const response = await verifyEmailOTP(formData.email, emailVerificationCode);
      if (response?.message === "Email verified successfully") {
        setFormData(prev => ({ ...prev, emailVerified: true }));
        setSuccess(response.message);
      } else {
        setError(response?.message || "Invalid verification code");
      }
    } catch (err: any) {
      setError(err?.message || err?.response?.data?.message || "Verification failed");
    } finally {
      trackOtpRequest(null);
    }
  };

  const handleSendMobileOTP = async () => {
    if (otpBusyRef.current) return;
    setError("");
    setSuccess("");
    if (!isValidMobile(formData.mobileNo)) {
      setFieldErrors(prev => ({ ...prev, mobileNo: INVALID_MOBILE_MESSAGE }));
      return;
    }
    trackOtpRequest("sendSms");
    try {
      const response = await sendMobileOTP(formData.mobileNo, formData.email);
      if (response?.message === "OTP sent successfully") {
        setSuccess("OTP sent via SMS successfully");
        setMobileOtpSent(true);
        setMobileOtpMethod('sms');
        setMobileTimer(120);
      } else {
        setError(response?.message || "Failed to send OTP");
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || "Failed to send verification code");
    } finally {
      trackOtpRequest(null);
    }
  };

  const handleSendWhatsappOTP = async () => {
    if (otpBusyRef.current) return;
    setError("");
    setSuccess("");
    if (!isValidMobile(formData.mobileNo)) {
      setFieldErrors(prev => ({ ...prev, mobileNo: INVALID_MOBILE_MESSAGE }));
      return;
    }
    trackOtpRequest("sendWhatsapp");
    try {
      const response = await sendWhatsappOTP(formData.mobileNo);
      setSuccess("OTP sent via WhatsApp successfully");
      setMobileOtpSent(true);
      setMobileOtpMethod('whatsapp');
      setMobileTimer(120);
    } catch (err: any) {
      setError(err?.response?.data?.message || "Failed to send verification code");
    } finally {
      trackOtpRequest(null);
    }
  };

  const handleVerifyMobile = async () => {
    if (otpBusyRef.current) return;
    setError("");
    setSuccess("");
    trackOtpRequest("verifyMobile");
    try {
      let response;
      if (mobileOtpMethod === 'whatsapp') {
        response = await verifyWhatsappOTP(formData.mobileNo, mobileVerificationCode);
      } else {
        response = await verifyMobileOTP(formData.mobileNo, mobileVerificationCode, formData.email);
      }
      let responseMessage = response?.message;
      let isSuccess = response?.data?.success || false;

      if (typeof responseMessage === 'object' && responseMessage !== null) {
        isSuccess = isSuccess || responseMessage.success;
        responseMessage = responseMessage.message;
      }

      const successMessages = ["Mobile number verified successfully", "OTP verified successfully", "OTP Verified Successfully", "success"];
      if (successMessages.includes(responseMessage) || isSuccess) {
        setFormData(prev => ({ ...prev, mobileVerified: true }));
        setSuccess("Mobile verified successfully");
      } else {
        setError(responseMessage || "Invalid verification code");
      }
    } catch (err: any) {
      setError(err?.message || err?.response?.data?.message || "Verification failed");
    } finally {
      trackOtpRequest(null);
    }
  };

  /** No College exists for this user yet, so step 2 has to create it. Fills in what the account already knows. */
  const startWithoutRecord = (user?: { first_name?: string; last_name?: string; mobile_no?: string } | null) => {
    // A record created or loaded earlier stays known, so that going back can't create a second one
    if (createdCollegeName) return;
    setHasCreatedRecord(false);
    if (!user) return;
    const mobile = (user.mobile_no || "").replace(/\D/g, "").slice(-10);
    if (isValidMobile(mobile)) setFormData(prev => ({ ...prev, mobileNo: prev.mobileNo || mobile }));
    setContactPersons(prev => prev.map((person, i) => i > 0 ? person : {
      ...person,
      first_name: person.first_name || user.first_name || "",
      last_name: person.last_name || user.last_name || "",
    }));
  };

  const fetchCollegeData = async (email: string) => {
    setLoading(true);
    try {
      const response = await axios.get(
        `${BASE_URL}method/stridenex_app.api_stridenex_app.college.college.get_college?email=${encodeURIComponent(email)}`
      );

      const messageObj = response.data?.data || response.data?.message?.data || response.data?.message || response.data;
      const resData = Array.isArray(messageObj) ? messageObj[0] : messageObj;
      if (resData?.exists === false) {
        startWithoutRecord(resData.user_details);
        return;
      }
      if (resData && (resData.college_name || resData.email)) {
        setHasCreatedRecord(true);
        if (typeof resData.name === "string" && resData.name) setCreatedCollegeName(resData.name);
        const edited = [...editedFieldsRef.current];
        setFormData(prev => ({
          ...prev,
          college_name: resData.college_name || prev.college_name,
          trust__governing_body: resData.trust__governing_body || prev.trust__governing_body,
          year_of_establishment: resData.year_of_establishment?.toString() || prev.year_of_establishment,
          intake_capacity: resData.intake_capacity?.toString() || prev.intake_capacity,
          college_code: resData.college_code || prev.college_code,
          country: resData.country || prev.country,
          state: resData.state || prev.state,
          district: resData.district || prev.district,
          tahsil: resData.taluka || resData.tahsil || prev.tahsil,
          city: resData.city || prev.city,
          university: resData.university || prev.university,
          college_type: resData.college_type || prev.college_type,
          website: resData.website || prev.website,
          isActive: resData.is_active === 1 || resData.isActive === true || prev.isActive,
          approvedStatus: resData.approved_status || resData.approvedStatus || prev.approvedStatus,
          gst_number: resData.gst_number || prev.gst_number || "",
          address_line_1: resData.address_line_1 || resData.address_line_1 || prev.address_line_1 || "",
          address_line2: resData.address_line_2 || resData.address_line2 || prev.address_line2 || "",
          pincode: resData.pincode || prev.pincode || "",
          ...Object.fromEntries(edited.map(field => [field, prev[field as keyof typeof prev]]))
        }));

        if (resData.contact_details && Array.isArray(resData.contact_details) && resData.contact_details.length > 0) {
          setContactPersons(resData.contact_details.map((cp: any, idx: number) => ({
            title: cp.title || "",
            first_name: cp.first_name || (idx === 0 ? (resData.user_details?.first_name || "") : ""),
            last_name: cp.last_name || (idx === 0 ? (resData.user_details?.last_name || "") : ""),
            designation: cp.designation || "",
            contact_no: cp.contact_no?.replace(/^\+91-/, '') || "",
            is_admin: cp.is_admin === 1 || cp.is_admin === true || (idx === 0 ? true : false),
            email: cp.email || (idx === 0 ? (resData.email || "") : "")
          })));
        } else {
          setContactPersons([
            {
              title: "",
              first_name: resData.user_details?.first_name || "",
              last_name: resData.user_details?.last_name || "",
              designation: "",
              contact_no: "",
              is_admin: true,
              email: resData.email || ""
            }
          ]);
        }

        if (resData.courses && Array.isArray(resData.courses) && resData.courses.length > 0) {
          setCourses(resData.courses.map((c: any) => ({
            stream: c.stream || ""
          })));

          const groupedCourses = new Map<string, AddedCourseRow>();
          resData.courses.forEach((c: { course_type?: string; stream?: string; course?: string; course_name?: string; department?: unknown }, index: number) => {
            const courseName = (c.course || c.course_name || "").trim();
            if (!courseName) return;
            const depts = parseDepartmentList(c.department);
            const existing = groupedCourses.get(courseName);
            if (existing) {
              existing.department = Array.from(new Set([...existing.department, ...depts]));
              if (!existing.course_type && c.course_type) existing.course_type = c.course_type;
              if (!existing.stream && c.stream) existing.stream = c.stream;
            } else {
              groupedCourses.set(courseName, {
                id: `loaded-${index}-${courseName}`,
                course_type: c.course_type || "",
                stream: c.stream || "",
                course: courseName,
                department: depts,
              });
            }
          });
          setAddedCourses(Array.from(groupedCourses.values()));
          setSelectedCourses([]);
          setSelectedDepartments([]);
          const loadedStreams = Array.from(new Set(resData.courses.map((c: any) => c.stream).filter(Boolean))) as string[];
          if (loadedStreams.length > 0) setSelectedStreams(loadedStreams);
          const loadedTypes = Array.from(new Set(resData.courses.map((c: any) => c.course_type).filter(Boolean))) as string[];
          if (loadedTypes.length > 0) setSelectedCourseTypes(loadedTypes);
        }
      }
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 404) startWithoutRecord();
      else console.error("Error fetching college data:", err);
    } finally {
      setLoading(false);
    }
  };

  const fetchMasterData = async (doctype: string, setOptions: any, setLoading: any, setError: any) => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(
        `${BASE_URL}method/stridenex_app.api_stridenex_app.college.master.get_master_data`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ doctype })
        }
      );
      const data = await response.json();

      let options: Option[] = [];
      let arrayData = null;
      if (Array.isArray(data)) {
        arrayData = data;
      } else if (data && data.data) {
        if (Array.isArray(data.data)) {
          arrayData = data.data;
        } else if (data.data.data && Array.isArray(data.data.data)) {
          arrayData = data.data.data;
        }
      } else if (data && data.message) {
        if (Array.isArray(data.message)) {
          arrayData = data.message;
        } else if (data.message.data && Array.isArray(data.message.data)) {
          arrayData = data.message.data;
        }
      }

      if (arrayData) {
        options = arrayData.map((item: any) => ({ value: item.name, label: item.name }));
      }

      setOptions(options);
    } catch (err: any) {
      console.error(`Error fetching ${doctype}:`, err);
      setError(`Failed to load ${doctype}`);
    } finally {
      setLoading(false);
    }
  };

  const fetchDesignations = () => fetchMasterData("Designation", setDesignationOptions, setLoadingDesignations, setDesignationError);
  const fetchSalutations = () => fetchMasterData("Salutation", setSalutationOptions, setLoadingSalutations, setSalutationError);
  const fetchStreams = () => fetchMasterData("Stream", setStreamOptions, setLoadingStreams, setStreamError);

  const removeContactPerson = (index: number) => {
    if (contactPersons.length > 1) {
      updateContactPersons(contactPersons.filter((_, i) => i !== index));
    }
  };

  const removeCourse = (index: number) => {
    if (courses.length > 1) {
      setCourses(courses.filter((_, i) => i !== index));
    }
  };

  const handleContactPersonChange = (index: number, field: keyof ContactPerson, value: string | boolean) => {
    updateContactPersons(contactPersons.map((person, i) => (i === index ? { ...person, [field]: value } : person)));
  };

  /** Saves the rows and drops the contact error once it no longer applies to them. */
  const updateContactPersons = (updated: ContactPerson[]) => {
    setContactPersons(updated);
    if (fieldErrors.contactPersons && contactPersonsError(updated) !== fieldErrors.contactPersons) {
      setFieldErrors(prev => {
        const newErrors = { ...prev };
        delete newErrors.contactPersons;
        return newErrors;
      });
      setError("");
    }
  };

  const addContactPerson = () => {
    setContactPersons([...contactPersons, {
      title: "", first_name: "", last_name: "", designation: "", contact_no: "", is_admin: false, email: ""
    }]);
  };

  const handleCourseChange = (index: number, value: string) => {
    const updated = [...courses];
    updated[index] = { stream: value };
    setCourses(updated);
    if (fieldErrors.courses) {
      setFieldErrors(prev => {
        const newErrors = { ...prev };
        delete newErrors.courses;
        return newErrors;
      });
    }
  };

  const addCourse = () => {
    setCourses([...courses, { stream: "" }]);
  };

  const buildCourseEntriesFromSelection = (): AddedCourseRow[] => {
    const cleanDepts = parseDepartmentList(selectedDepartments);
    return selectedCourses.map((courseName, index) => {
      const courseDetails = coursesList.find(c => c.name === courseName || c.course_name === courseName);
      const resolvedName = courseDetails?.name || courseDetails?.course_name || courseName;
      return {
        id: `${Date.now()}-${index}-${resolvedName}`,
        course_type: courseDetails?.course_type || (selectedCourseTypes.length > 0 ? selectedCourseTypes.join(",") : ""),
        stream: courseDetails?.stream || (selectedStreams.length > 0 ? selectedStreams.join(",") : ""),
        course: resolvedName,
        department: cleanDepts,
      };
    });
  };

  const handleAddCourses = () => {
    if (selectedCourses.length === 0) return;

    const entriesToAdd = buildCourseEntriesFromSelection();
    setAddedCourses(prev => {
      const updated = [...prev];
      entriesToAdd.forEach(entry => {
        const existingIdx = updated.findIndex(item => item.course === entry.course);
        if (existingIdx >= 0) {
          const existing = updated[existingIdx];
          updated[existingIdx] = {
            ...existing,
            course_type: entry.course_type || existing.course_type,
            stream: entry.stream || existing.stream,
            department: Array.from(new Set([...existing.department, ...entry.department])),
          };
        } else {
          updated.push(entry);
        }
      });
      return updated;
    });

    setSelectedCourses([]);
    setSelectedDepartments([]);

    if (fieldErrors.courses) {
      setFieldErrors(prev => {
        const newErrors = { ...prev };
        delete newErrors.courses;
        return newErrors;
      });
    }
    setError("");
  };

  const handleRemoveAddedCourse = (rowId: string) => {
    setAddedCourses(prev => prev.filter(item => item.id !== rowId));
  };

  const toggleDesignationDropdown = (index: number) => {
    setOpenDesignationDropdown(openDesignationDropdown === index ? null : index);
  };

  const toggleStreamDropdown = (index: number) => {
    setOpenStreamDropdown(openStreamDropdown === index ? null : index);
  };

  const selectDesignation = (index: number, value: string) => {
    handleContactPersonChange(index, 'designation', value);
    setOpenDesignationDropdown(null);
  };

  const selectStream = (index: number, value: string) => {
    handleCourseChange(index, value);
    setOpenStreamDropdown(null);
  };

  const getSelectedDesignationLabel = (value: string) => {
    if (!value) return "Select Designation";
    const option = designationOptions.find(opt => opt.value === value);
    return option ? option.label : "Select Designation";
  };

  const getSelectedStreamLabel = (value: string) => {
    if (!value) return "Select Stream";
    const option = streamOptions.find(opt => opt.value === value);
    return option ? option.label : "Select Stream";
  };

  const setDesignationRef = (index: number) => (el: HTMLDivElement | null) => {
    designationDropdownRefs.current[index] = el;
  };

  const setStreamRef = (index: number) => (el: HTMLDivElement | null) => {
    streamDropdownRefs.current[index] = el;
  };

  const validateStep1 = (): boolean => {
    const errors: Record<string, string> = {};
    if (!formData.emailVerified) errors.email = "Please verify your email first";
    if (!formData.mobileVerified) errors.mobileNo = "Please verify your mobile number first";
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  /** Step 2's text fields without surrounding spaces: what is validated is also what gets saved. */
  const trimmedBasicInfo = () => {
    const trim = (value: unknown) => String(value ?? "").trim();
    return {
      college_name: trim(formData.college_name),
      trust__governing_body: trim(formData.trust__governing_body),
      college_code: trim(formData.college_code),
      email: trim(formData.email)
    };
  };

  const validateStep2 = (): boolean => {
    const errors: Record<string, string> = {};
    const basicInfo = trimmedBasicInfo();

    if (!basicInfo.college_name) errors.college_name = "College name is required";
    if (!basicInfo.trust__governing_body) errors.trust__governing_body = "Trust / Governing body is required";

    const establishedIn = String(formData.year_of_establishment ?? "").trim();
    if (!establishedIn) {
      errors.year_of_establishment = "Year of establishment is required";
    } else if (!/^\d{4}$/.test(establishedIn)) {
      errors.year_of_establishment = "Please enter a valid 4-digit year";
    } else if (Number(establishedIn) > new Date().getFullYear()) {
      errors.year_of_establishment = "Year of establishment cannot be in the future";
    } else if (Number(establishedIn) < MIN_ESTABLISHMENT_YEAR) {
      errors.year_of_establishment = `Year of establishment cannot be earlier than ${MIN_ESTABLISHMENT_YEAR}`;
    }

    if (!formData.intake_capacity) {
      errors.intake_capacity = "Intake capacity is required";
    } else if (!/^\d+$/.test(formData.intake_capacity)) {
      errors.intake_capacity = "Please enter a valid number";
    }

    if (!basicInfo.email) {
      errors.email = "Email is required";
    } else if (!/\S+@\S+\.\S+/.test(basicInfo.email)) {
      errors.email = "Please enter a valid email address";
    }
    if (!basicInfo.college_code) errors.college_code = "College code is required";

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const validateStep3 = (): boolean => {
    const errors: Record<string, string> = {};
    if (!formData.state) errors.state = "State is required";
    if (!formData.district) errors.district = "District is required";
    if (!formData.tahsil) errors.tahsil = "Taluka is required";
    if (!formData.city) errors.city = "City is required";
    if (!formData.university) errors.university = "University is required";
    if (!formData.college_type) errors.college_type = "College type is required";
    if (!formData.address_line_1?.trim()) {
      errors.address_line_1 = "Address Line 1 is required";
    }
    if (!formData.pincode) {
      errors.pincode = "Pincode is required";
    } else if (!/^\d{6}$/.test(formData.pincode)) {
      errors.pincode = "Please enter a valid 6-digit pincode";
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  /** Returns the first error, or "" when the step is valid. */
  const validateStep4 = (): string => {
    const errors: Record<string, string> = {};
    if (addedCourses.length === 0 && selectedCourses.length === 0) {
      errors.courses = "Please add at least one course";
    }
    const contactError = contactPersonsError(contactPersons);
    if (contactError) errors.contactPersons = contactError;
    setFieldErrors(errors);
    return Object.values(errors)[0] || "";
  };

  const collegeEmail = () => formData.email.trim() || localStorage.getItem("userEmail")?.trim() || "";

  const collegeHeaders = (): Record<string, string> => {
    const clean = (value: string | null) => (value && value !== "undefined" && value !== "null" ? value : null);
    const key = clean(apiKey) || getCleanToken("apiKey");
    const secret = clean(apiSecret) || getCleanToken("apiSecret");
    return {
      "Content-Type": "application/json",
      ...(key && secret ? { Authorization: `token ${key}:${secret}` } : {}),
    };
  };

  /** Updates the college created in step 2, found by its record name when known and otherwise by email. */
  const putCollege = (data: ReturnType<typeof buildUpdatePayload>) => {
    const query = new URLSearchParams({ email: collegeEmail() });
    if (createdCollegeName) query.set("name", createdCollegeName);
    return axios.put(
      `${BASE_URL}method/stridenex_app.api_stridenex_app.college.college.update_college?${query}`,
      data,
      { headers: collegeHeaders() }
    );
  };

  const buildUpdatePayload = () => {
    // Steps 2 and 3 save too, so rows that step 4 would refuse are left out instead of failing those saves.
    const validContactPersons = contactPersons.map(trimmedContact).filter(person => !contactPersonsError([person]));
    const formattedContactPersons = validContactPersons.map(person => ({
      title: person.title,
      first_name: person.first_name,
      last_name: person.last_name,
      designation: person.designation,
      contact_no: `+91-${person.contact_no}`,
      is_admin: person.is_admin ? 1 : 0,
      email: person.email
    }));

    const mergedCoursesMap = new Map<string, { course_type: string; stream: string; course: string; department: string[] }>();
    addedCourses.forEach(item => {
      mergedCoursesMap.set(item.course, {
        course_type: item.course_type,
        stream: item.stream,
        course: item.course,
        department: item.department,
      });
    });
    buildCourseEntriesFromSelection().forEach(item => {
      const existing = mergedCoursesMap.get(item.course);
      if (existing) {
        existing.department = Array.from(new Set([...existing.department, ...item.department]));
        if (!existing.course_type && item.course_type) existing.course_type = item.course_type;
        if (!existing.stream && item.stream) existing.stream = item.stream;
      } else {
        mergedCoursesMap.set(item.course, {
          course_type: item.course_type,
          stream: item.stream,
          course: item.course,
          department: item.department,
        });
      }
    });
    const formattedCourses = Array.from(mergedCoursesMap.values());
    const basicInfo = trimmedBasicInfo();

    return {
      college_name: basicInfo.college_name,
      email: collegeEmail(),
      college_code: basicInfo.college_code || undefined,
      year_of_establishment: formData.year_of_establishment ? parseInt(formData.year_of_establishment) : undefined,
      trust__governing_body: basicInfo.trust__governing_body,
      intake_capacity: formData.intake_capacity ? parseInt(formData.intake_capacity) : undefined,
      country: formData.country || "India",
      state: formData.state || undefined,
      district: formData.district || undefined,
      taluka: formData.tahsil || undefined,
      tahsil: formData.tahsil || undefined,
      city: formData.city || undefined,
      university: formData.university || undefined,
      college_type: formData.college_type || undefined,
      website: formData.website || undefined,
      address_line_1: formData.address_line_1 || undefined,
      address_line_2: formData.address_line2 || undefined,
      pincode: formData.pincode || undefined,
      is_active: formData.isActive ? 1 : 0,
      approved_status: formData.approvedStatus || "Pending",
      contact_details: formattedContactPersons,
      courses: formattedCourses,
      is_admin: 0
    };
  };

  const handleContinueToStep2 = () => {
    if (validateStep1()) {
      if (typeof updateOnboardedFlag === "function") {
        updateOnboardedFlag("1");
      }
      localStorage.setItem("isOnboarded", "1");
      setCurrentStep(2);
      setSuccess("");
    }
  };

  /** Step 2 save errors: the backend's year check is shown under its field, anything else above the form. */
  const showBasicInfoError = (message: unknown) => {
    if (typeof message === "string" && /year of establishment/i.test(message)) {
      setFieldErrors(prev => ({ ...prev, year_of_establishment: stripHtmlAndUnescape(message) }));
      document.querySelector('[data-field="year_of_establishment"]')?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setError(message as string);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleContinueToStep3 = async () => {
    if (!validateStep2()) return;
    const basicInfo = trimmedBasicInfo();

    setLoading(true);
    setError("");
    setSuccess("");

    try {
      let response;
      if (hasCreatedRecord) {
        const updateData = buildUpdatePayload();
        response = await putCollege(updateData);
      } else {
        const payload = {
          college_name: basicInfo.college_name,
          email: basicInfo.email,
          college_code: basicInfo.college_code || undefined,
          year_of_establishment: formData.year_of_establishment ? parseInt(formData.year_of_establishment) : undefined,
          trust__governing_body: basicInfo.trust__governing_body,
          intake_capacity: formData.intake_capacity ? parseInt(formData.intake_capacity) : undefined,
          address_line_1: undefined,
          address_line_2: undefined
        };
        response = await axios.post(
          `${BASE_URL}method/stridenex_app.api_stridenex_app.college.college.create_college`,
          payload,
          { headers: collegeHeaders() }
        );
      }

      // Check success
      const internalStatus = response.data?.message?.status;
      const isSuccess = response.status === 200 && (
        internalStatus === 200 ||
        internalStatus === undefined ||
        internalStatus === "success" ||
        response.data?.message === "College created successfully" ||
        response.data?.message?.message === "College created successfully" ||
        response.data?.message === "College updated successfully" ||
        response.data?.message?.message === "College updated successfully"
      );

      if (isSuccess) {
        if (!hasCreatedRecord) {
          setHasCreatedRecord(true);
          // Only a name the backend returned: a guess could match another college, and without one it uses the email
          const body = response.data;
          const returnedName = body?.message?.data?.name || body?.data?.name || body?.message?.name || body?.name;
          if (typeof returnedName === "string") setCreatedCollegeName(returnedName);
        }
        if (typeof updateOnboardedFlag === "function") {
          updateOnboardedFlag("2");
        }
        localStorage.setItem("isOnboarded", "2");
        setSuccess("Basic college information saved successfully!");
        setCurrentStep(3);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        let errorMsg = hasCreatedRecord ? "Failed to update college. Please try again." : "Failed to create college. Please try again.";
        if (response.data?._server_messages) {
          try {
            const messages = JSON.parse(response.data._server_messages);
            const parsedMessage = JSON.parse(messages[0]);
            errorMsg = parsedMessage.message || errorMsg;
          } catch (e) {
            errorMsg = response.data?.message?.message || response.data?.message || errorMsg;
          }
        } else {
          errorMsg = response.data?.message?.message || response.data?.message || errorMsg;
        }
        showBasicInfoError(errorMsg);
      }
    } catch (err: any) {
      console.error("Error saving college data:", err);
      let errorMessage = "Error submitting college data";
      if (err?.response?.data?._server_messages) {
        try {
          const messages = JSON.parse(err.response.data._server_messages);
          const parsedMessage = JSON.parse(messages[0]);
          errorMessage = parsedMessage.message || "Validation error";
        } catch {
          errorMessage = err?.response?.data?.message || "Error submitting data";
        }
      } else {
        const nestedMessage = err?.response?.data?.message;
        if (typeof nestedMessage === 'object' && nestedMessage !== null) {
          errorMessage = nestedMessage.message || errorMessage;
        } else if (typeof nestedMessage === 'string') {
          errorMessage = nestedMessage;
        } else {
          errorMessage = err?.message || errorMessage;
        }
      }
      showBasicInfoError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const handleContinueToStep4 = async () => {
    if (!validateStep3()) return;

    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const updateData = buildUpdatePayload();

      const response = await putCollege(updateData);

      const internalStatus = response.data?.message?.status;
      const isSuccess = response.status === 200 && (
        internalStatus === 200 ||
        internalStatus === undefined ||
        internalStatus === "success" ||
        response.data?.message === "College updated successfully" ||
        response.data?.message?.message === "College updated successfully"
      );

      if (isSuccess) {
        if (typeof updateOnboardedFlag === "function") {
          updateOnboardedFlag("3");
        }
        localStorage.setItem("isOnboarded", "3");
        setSuccess("Location and affiliation details saved successfully!");
        setCurrentStep(4);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        let errorMsg = "Failed to update college location details. Please try again.";
        if (response.data?._server_messages) {
          try {
            const messages = JSON.parse(response.data._server_messages);
            const parsedMessage = JSON.parse(messages[0]);
            errorMsg = parsedMessage.message || errorMsg;
          } catch (e) {
            errorMsg = response.data?.message?.message || response.data?.message || errorMsg;
          }
        } else {
          errorMsg = response.data?.message?.message || response.data?.message || errorMsg;
        }
        setError(errorMsg);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch (err: any) {
      console.error("Error saving college location details:", err);
      let errorMessage = "Error submitting location details";
      if (err?.response?.data?._server_messages) {
        try {
          const messages = JSON.parse(err.response.data._server_messages);
          const parsedMessage = JSON.parse(messages[0]);
          errorMessage = parsedMessage.message || "Validation error";
        } catch {
          errorMessage = err?.response?.data?.message || "Error submitting data";
        }
      } else {
        const nestedMessage = err?.response?.data?.message;
        if (typeof nestedMessage === 'object' && nestedMessage !== null) {
          errorMessage = nestedMessage.message || errorMessage;
        } else if (typeof nestedMessage === 'string') {
          errorMessage = nestedMessage;
        } else {
          errorMessage = err?.message || errorMessage;
        }
      }
      setError(errorMessage);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setLoading(false);
    }
  };

  const goToStep1 = () => {
    setCurrentStep(1);
    setSuccess("");
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const goToStep2 = () => {
    setCurrentStep(2);
    setSuccess("");
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const goToStep3 = () => {
    setCurrentStep(3);
    setSuccess("");
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const firstError = validateStep4();
    if (firstError) {
      setError(firstError);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const userEmail = collegeEmail();
      const updateData = buildUpdatePayload();

      const response = await putCollege(updateData);

      const internalStatus = response.data?.message?.status;
      const isSuccess = response.status === 200 && (
        internalStatus === 200 ||
        internalStatus === undefined ||
        internalStatus === "success" ||
        response.data?.message === "College updated successfully" ||
        response.data?.message?.message === "College updated successfully"
      );

      if (isSuccess) {
        // ─── BILLING INTEGRATION STARTS HERE ─────────────────────────────────
        try {
          const billingPayload = {
            data: {
              account_type: "Organization",
              role_type: "College Base",
              company_name: updateData.college_name,
              abbr: updateData.college_name ? updateData.college_name.substring(0, 3).toUpperCase() : "CO",
              gstin: formData.gst_number || "",
              email: userEmail,
              user_password: localStorage.getItem("userPassword") || "",
              first_name: localStorage.getItem("userFirstName") || "User",
              last_name: localStorage.getItem("userLastName") || "",
              default_currency: "INR",
              country: formData.country || "India",
              state: formData.state,
              city: formData.city,
              address_line_1: formData.address_line_1 || "Not Provided",
              address_line_2: formData.address_line2 || "",
              pincode: formData.pincode || "",
              billing_details: [{ title: "Stridenex App" }]
            }
          };

          const storedApiKey = localStorage.getItem("apiKey") || "";
          const storedApiSecret = localStorage.getItem("apiSecret") || "";
          const billingHeaders: Record<string, string> = {
            "Content-Type": "application/json"
          };
          if (storedApiKey && storedApiSecret) {
            billingHeaders["Authorization"] = `token ${storedApiKey}:${storedApiSecret}`;
          }

          const billingResponse = await axios.post(
            `${BASE_URL}method/quantbit_billing_platform.quantbit_billing_platform.doctype.billing_account_master.billing_account_master.create_billing_registration`,
            billingPayload,
            { headers: billingHeaders }
          );

          // Frappe wraps return values inside "message", so check the correct path
          const billingResult = billingResponse.data?.message || billingResponse.data;
          if (billingResult?.status === "error") {
            throw new Error(billingResult.message || "Failed to create billing account.");
          }
        } catch (billingErr: any) {
          console.error("Billing API Integration Error:", billingErr);
          let errorMsg = "Profile saved, but failed to assign the default billing package.";
          if (billingErr?.message) {
            errorMsg = billingErr.message;
          } else if (billingErr?.response?.data?.message) {
            errorMsg = typeof billingErr.response.data.message === 'string'
              ? billingErr.response.data.message
              : "Billing registration failed.";
          }
          setError(errorMsg);
          setLoading(false);
          window.scrollTo({ top: 0, behavior: "smooth" });
          return; // Stop the redirect if billing fails so the user can see the error
        }
        // ─── BILLING INTEGRATION ENDS HERE ──────────────────────────────────

        if (userEmail) {
          localStorage.setItem(`is_first_login_${userEmail}`, "true");
          sessionStorage.setItem(`is_first_login_${userEmail}`, "true");
          sessionStorage.setItem("newly_registered_email", userEmail);
        }
        sessionStorage.setItem("just_signed_up", "true");

        setSuccess("College onboarding completed successfully!");

        setTimeout(async () => {
          const redirectUrl = isMobileSource ? "https://testwebstridenex.quantcloud.in/login" : "/login";
          await logout(redirectUrl);
        }, 1500);
      } else {
        let errorMsg = "Failed to complete college onboarding. Please try again.";
        if (response.data?._server_messages) {
          try {
            const messages = JSON.parse(response.data._server_messages);
            const parsedMessage = JSON.parse(messages[0]);
            errorMsg = parsedMessage.message || errorMsg;
          } catch (errParse) {
            errorMsg = response.data?.message?.message || response.data?.message || errorMsg;
          }
        } else {
          errorMsg = response.data?.message?.message || response.data?.message || errorMsg;
        }
        setError(errorMsg);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch (err: any) {
      console.error("Error completing college onboarding:", err);
      let errorMessage = "Error submitting onboarding details";
      if (err?.response?.data?._server_messages) {
        try {
          const messages = JSON.parse(err.response.data._server_messages);
          const parsedMessage = JSON.parse(messages[0]);
          errorMessage = parsedMessage.message || "Validation error";
        } catch {
          errorMessage = err?.response?.data?.message || "Error submitting data";
        }
      } else {
        const nestedMessage = err?.response?.data?.message;
        if (typeof nestedMessage === 'object' && nestedMessage !== null) {
          errorMessage = nestedMessage.message || errorMessage;
        } else if (typeof nestedMessage === 'string') {
          errorMessage = nestedMessage;
        } else {
          errorMessage = err?.message || errorMessage;
        }
      }
      setError(errorMessage);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setLoading(false);
    }
  };

  const handleSkip = async () => {
    if (onSkip) {
      onSkip();
    } else {
      await logout(isMobileSource ? "https://testwebstridenex.quantcloud.in/login" : "/login");
    }
  };

  const getStepTitle = () => {
    switch (currentStep) {
      case 1: return "Verification";
      case 2: return "Basic College Information";
      case 3: return "Location & Affiliation";
      case 4: return "Contact & Courses";
      default: return "College Onboarding";
    }
  };

  const getStepDescription = () => {
    switch (currentStep) {
      case 1: return "Please verify your email and mobile number.";
      case 2: return "Please provide basic information about your college.";
      case 3: return "Tell us about your college's location and affiliation.";
      case 4: return "Add contact persons and courses offered.";
      default: return "";
    }
  };

  const renderStep1 = () => {
    const emailField: FormField[] = [
      { fieldname: "email", label: "Email Address", fieldtype: "Data", required: true, placeholder: "Enter your email address", layout: "full", read_only: true }
    ];
    const mobileField: FormField[] = [
      { fieldname: "mobileNo", label: "Mobile Number", fieldtype: "Data", required: true, placeholder: "Enter 10-digit mobile number", read_only: otpBusy, layout: "full", maxLength: 10 }
    ];

    return (
      <div className="space-y-6">
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-2 sm:gap-3 sm:items-start">
            <div className="flex-1 w-full min-w-0">
              <DynamicForm
                fields={emailField}
                onSubmit={() => { }}
                buttonLabel=""
                loading={loading}
                initialValues={{ email: formData.email }}
                onChange={(data) => {
                  setSuccess('');
                  setError('');
                  if (data.email !== formData.email) {
                    setEmailOtpSent(false);
                    setEmailVerificationCode('');
                    setFormData(prev => ({ ...prev, email: data.email, emailVerified: false }));
                  }
                }}
              />
            </div>
            {!formData.emailVerified && !emailOtpSent && (
              <Button
                type="button"
                onClick={handleSendEmailOTP}
                disabled={!formData.email || emailTimer > 0 || otpBusy}
                variant="accent"
                className="w-full sm:w-auto sm:mt-[25px] whitespace-nowrap h-10 px-4 shrink-0"
              >
                {otpRequest === "sendEmail" ? <Busy>Sending OTP...</Busy> : emailTimer > 0 ? `Resend in ${emailTimer}s` : "Send OTP"}
              </Button>
            )}
            {emailOtpSent && !formData.emailVerified && (
              <Button
                type="button"
                onClick={handleSendEmailOTP}
                disabled={emailTimer > 0 || otpBusy}
                variant="accent"
                className="w-full sm:w-auto sm:mt-[25px] whitespace-nowrap h-10 px-4 shrink-0"
              >
                {otpRequest === "sendEmail" ? <Busy>Sending OTP...</Busy> : emailTimer > 0 ? `Resend in ${emailTimer}s` : "Resend OTP"}
              </Button>
            )}
          </div>
          {emailOtpSent && !formData.emailVerified && (
            <div className="space-y-1">
              <Label htmlFor="emailOtp" className="text-sm font-medium text-slate-700">
                Verification Code <span className="text-red-500">*</span>
              </Label>
              <div className="flex gap-2 mt-1">
                <Input
                  id="emailOtp"
                  value={emailVerificationCode}
                  onChange={(e) => setEmailVerificationCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 6-digit code"
                  maxLength={6}
                  className="flex-1 h-10"
                  disabled={loading || otpRequest === "verifyEmail"}
                />
                <Button
                  type="button"
                  onClick={handleVerifyEmail}
                  disabled={emailVerificationCode.length !== 6 || loading || otpBusy}
                  variant="accent"
                  className="whitespace-nowrap shrink-0 px-5 h-10"
                >
                  {otpRequest === "verifyEmail" ? <Busy>Verifying...</Busy> : "Verify"}
                </Button>
              </div>
            </div>
          )}
          {formData.emailVerified && (
            <p className="text-sm text-green-600 font-medium">✓ Email verified</p>
          )}
        </div>

        {formData.emailVerified && (
          <div className="space-y-4 pt-4 border-t border-slate-100">
            <div className="space-y-3">
              <div className="w-full min-w-0">
                <DynamicForm
                  fields={mobileField}
                  onSubmit={() => { }}
                  buttonLabel=""
                  loading={loading}
                  errors={withMobileError(fieldErrors, formData.mobileNo, formData.mobileVerified)}
                  initialValues={{ mobileNo: formData.mobileNo }}
                  onChange={(data) => {
                    setSuccess("");
                    setError("");
                    let mobileNo = data.mobileNo || "";
                    mobileNo = mobileNo.replace(/\D/g, '').slice(0, 10);
                    setFieldErrors(prev => {
                      const newErrors = { ...prev };
                      delete newErrors.mobileNo;
                      return newErrors;
                    });
                    if (mobileNo !== formData.mobileNo) {
                      setMobileOtpSent(false);
                      setMobileVerificationCode('');
                      setFormData(prev => ({ ...prev, mobileNo, mobileVerified: false }));
                    }
                  }}
                />
              </div>
              {!formData.mobileVerified && !mobileOtpSent && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full">
                  <Button
                    type="button"
                    onClick={handleSendMobileOTP}
                    disabled={!isValidMobile(formData.mobileNo) || loading || mobileTimer > 0 || otpBusy}
                    variant="outline"
                    className="w-full justify-center text-xs sm:text-sm h-10 whitespace-nowrap"
                  >
                    {otpRequest === "sendSms" ? <Busy>Sending OTP...</Busy> : mobileTimer > 0 ? `Resend SMS in ${mobileTimer}s` : "Get OTP on Text"}
                  </Button>
                  <Button
                    type="button"
                    onClick={handleSendWhatsappOTP}
                    disabled={!isValidMobile(formData.mobileNo) || loading || mobileTimer > 0 || otpBusy}
                    variant="accent"
                    className="w-full justify-center text-xs sm:text-sm h-10 whitespace-nowrap"
                  >
                    {otpRequest === "sendWhatsapp" ? <Busy>Sending OTP...</Busy> : mobileTimer > 0 ? `Resend WA in ${mobileTimer}s` : "Get OTP on WhatsApp"}
                  </Button>
                </div>
              )}
              {mobileOtpSent && !formData.mobileVerified && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full">
                  <Button
                    type="button"
                    onClick={handleSendMobileOTP}
                    disabled={loading || mobileTimer > 0 || otpBusy}
                    variant="outline"
                    className="w-full justify-center text-xs sm:text-sm h-10 whitespace-nowrap"
                  >
                    {otpRequest === "sendSms" ? <Busy>Sending OTP...</Busy> : mobileTimer > 0 ? `Resend SMS in ${mobileTimer}s` : "Resend on Text"}
                  </Button>
                  <Button
                    type="button"
                    onClick={handleSendWhatsappOTP}
                    disabled={loading || mobileTimer > 0 || otpBusy}
                    variant="accent"
                    className="w-full justify-center text-xs sm:text-sm h-10 whitespace-nowrap"
                  >
                    {otpRequest === "sendWhatsapp" ? <Busy>Sending OTP...</Busy> : mobileTimer > 0 ? `Resend WA in ${mobileTimer}s` : "Resend on WhatsApp"}
                  </Button>
                </div>
              )}
            </div>
            {mobileOtpSent && !formData.mobileVerified && (
              <div className="space-y-1">
                <Label htmlFor="mobileOtp" className="text-sm font-medium text-slate-700">
                  Verification Code <span className="text-red-500">*</span>
                </Label>
                <div className="flex gap-2 mt-1">
                  <Input
                    id="mobileOtp"
                    value={mobileVerificationCode}
                    onChange={(e) => setMobileVerificationCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Enter 6-digit code"
                    maxLength={6}
                    className="flex-1 h-10"
                    disabled={loading || otpRequest === "verifyMobile"}
                  />
                  <Button
                    type="button"
                    onClick={handleVerifyMobile}
                    disabled={mobileVerificationCode.length !== 6 || loading || otpBusy}
                    variant="accent"
                    className="whitespace-nowrap shrink-0 px-5 h-10"
                  >
                    {otpRequest === "verifyMobile" ? <Busy>Verifying...</Busy> : "Verify"}
                  </Button>
                </div>
              </div>
            )}
            {formData.mobileVerified && (
              <p className="text-sm text-green-600 font-medium">✓ Mobile verified</p>
            )}
          </div>
        )}

        {formData.emailVerified && formData.mobileVerified && (
          <Button type="button" onClick={handleContinueToStep2} variant="accent" className="w-full mt-6 h-10">
            Continue to Basic College Information
          </Button>
        )}
      </div>
    );
  };

  const markEdited = (data: Record<string, unknown>) => {
    Object.keys(data)
      .filter(field => data[field] !== formData[field as keyof typeof formData])
      .forEach(field => editedFieldsRef.current.add(field));
  };

  /** A form reports all its fields on every change: only the edited one loses its error, and only once it isn't blank. */
  const clearEditedErrors = (data: Record<string, unknown>) => {
    const edited = Object.keys(data).filter(key =>
      data[key] !== formData[key as keyof typeof formData] && String(data[key] ?? "").trim() !== ""
    );
    setFieldErrors(prev => Object.fromEntries(Object.entries(prev).filter(([key]) => !edited.includes(key))));
  };

  const renderStep2 = () => {
    const step2Fields: FormField[] = [
      {
        fieldname: "college_name",
        label: "College Name",
        fieldtype: "Data",
        required: true,
        placeholder: "Enter college name",
        layout: "full"
      },
      {
        fieldname: "trust__governing_body",
        label: "Trust / Governing Body",
        fieldtype: "Data",
        required: true,
        placeholder: "Enter trust or governing body name",
        layout: "half"
      },
      {
        fieldname: "year_of_establishment",
        label: "Year of Establishment",
        fieldtype: "Int",
        required: true,
        placeholder: "YYYY",
        layout: "half",
        maxLength: 4
      },
      {
        fieldname: "intake_capacity",
        label: "Intake Capacity",
        fieldtype: "Int",
        required: true,
        placeholder: "Enter total intake capacity",
        layout: "half"
      },
      {
        fieldname: "email",
        label: "Email Address",
        fieldtype: "Data",
        required: true,
        placeholder: "Enter college email address",
        layout: "half",
        read_only: true
      },
      {
        fieldname: "college_code",
        label: "College Code (Registration Number)",
        fieldtype: "Data",
        required: true,
        placeholder: "Enter registration number",
        layout: "full"
      },
      {
        fieldname: "gst_number",
        label: "GST Number (Optional)",
        fieldtype: "Data",
        required: false,
        placeholder: "Enter GST number",
        layout: "half"
      },
    ];

    return (
      <div className="space-y-4">
        <DynamicForm
          fields={step2Fields}
          onSubmit={() => { }}
          buttonLabel=""
          loading={loading}
          initialValues={formData}
          errors={fieldErrors}
          onChange={(data) => {
            setFormData(prev => ({ ...prev, ...data }));
            markEdited(data);
            clearEditedErrors(data);
            setError("");
          }}
        />
        <div className="flex gap-3">
          <Button type="button" variant="outline" onClick={goToStep1}>Back</Button>
          <Button type="button" onClick={handleContinueToStep3} variant="accent" className="flex-1" disabled={loading}>
            Continue to Location Details
          </Button>
        </div>
      </div>
    );
  };

  const renderStep3 = () => {
    const step3Fields: FormField[] = [
      {
        fieldname: "country",
        label: "Country",
        fieldtype: "Data",
        required: true,
        placeholder: "Select Country",
        layout: "half",
        apiEndpoint: `${BASE_URL}method/stridenex_app.api_stridenex_app.college.master.get_master_data`,
        apiParams: { doctype: "Country" },
        mapOptions: (data) => data.map((country: any) => ({
          value: country.name,
          label: country.name
        }))
      },
      {
        fieldname: "state",
        label: "State",
        fieldtype: "Data",
        required: true,
        placeholder: "Select State",
        layout: "half",
        apiEndpoint: `${BASE_URL}method/stridenex_app.api_stridenex_app.college.master.get_master_data`,
        apiParams: { doctype: "State" },
        mapOptions: (data) => data.map((state: any) => ({
          value: state.name,
          label: state.name
        }))
      },
      {
        fieldname: "district",
        label: "District",
        fieldtype: "Data",
        required: true,
        placeholder: formData.state ? "Select District" : "Select State first",
        layout: "half",
        apiEndpoint: `${BASE_URL}method/stridenex_app.api_stridenex_app.college.master.get_master_data`,
        apiParams: formData.state ? {
          doctype: "District",
          fields: ["name", "district_name"],
          filters: [["state", "=", formData.state]],
          order_by: "district_name asc",
          limit_page_length: 1000
        } : undefined,
        mapOptions: (data) => data.map((district: any) => ({
          value: district.name,
          label: district.district_name || district.name
        })),
        disabled: !formData.state
      },
      {
        fieldname: "tahsil",
        label: "Taluka",
        fieldtype: "Data",
        required: true,
        placeholder: formData.district ? "Select Taluka" : "Select District first",
        layout: "half",
        apiEndpoint: `${BASE_URL}method/stridenex_app.api_stridenex_app.college.master.get_master_data`,
        apiParams: formData.district ? {
          doctype: "Tahsil",
          fields: ["name", "tahsil_name"],
          filters: [["district", "=", formData.district]],
          order_by: "tahsil_name asc",
          limit_page_length: 1000
        } : undefined,
        mapOptions: (data) => data.map((tahsil: any) => ({
          value: tahsil.name,
          label: tahsil.name
        })),
        disabled: !formData.district
      },
      {
        fieldname: "city",
        label: "City",
        fieldtype: "Data",
        required: true,
        placeholder: formData.tahsil ? "Select City" : "Select Taluka first",
        layout: "half",
        apiEndpoint: `${BASE_URL}method/stridenex_app.api_stridenex_app.college.master.get_master_data`,
        apiParams: formData.tahsil ? {
          doctype: "City",
          fields: ["name", "city_name"],
          filters: [["tahsil", "=", formData.tahsil]],
          order_by: "city_name asc",
          limit_page_length: 1000
        } : undefined,
        mapOptions: (data) => data.map((city: any) => ({
          value: city.name,
          label: city.name
        })),
        disabled: !formData.tahsil
      },
      {
        fieldname: "university",
        label: "University",
        fieldtype: "Data",
        required: true,
        placeholder: "Select University",
        layout: "half",
        apiEndpoint: `${BASE_URL}method/stridenex_app.api_stridenex_app.college.master.get_master_data`,
        apiParams: { doctype: "University" },
        mapOptions: (data) => data.map((university: any) => ({
          value: university.name,
          label: university.name
        }))
      },
      {
        fieldname: "college_type",
        label: "College Type",
        fieldtype: "Data",
        required: true,
        placeholder: "Select College Type",
        layout: "half",
        apiEndpoint: `${BASE_URL}method/stridenex_app.api_stridenex_app.college.master.get_master_data`,
        apiParams: { doctype: "College Type" },
        mapOptions: (data) => data.map((collegeType: any) => ({
          value: collegeType.name,
          label: collegeType.name
        }))
      },
      {
        fieldname: "website",
        label: "Website",
        fieldtype: "Data",
        required: false,
        placeholder: "https://www.college.edu",
        layout: "half",
        inputClassName: "font-mono text-sm"
      },
      {
        fieldname: "address_line_1",
        label: "Address Line 1",
        fieldtype: "Data",
        required: true,
        placeholder: "Enter Address Line 1",
        layout: "full"
      },
      {
        fieldname: "address_line2",
        label: "Address Line 2 (Optional)",
        fieldtype: "Data",
        required: false,
        placeholder: "Enter Address Line 2",
        layout: "full"
      },
      {
        fieldname: "pincode",
        label: "Pincode",
        fieldtype: "Data",
        required: true,
        placeholder: "Enter 6-digit Pincode",
        layout: "half",
        maxLength: 6
      }
    ];

    return (
      <div className="space-y-4">
        <DynamicForm
          fields={step3Fields}
          onSubmit={() => { }}
          buttonLabel=""
          loading={loading}
          initialValues={formData}
          errors={fieldErrors}
          onChange={(data) => {
            // A new parent makes the places chosen below it invalid. Compared with the values before this edit,
            // because the form can report the same edit twice
            const next = { ...data };
            if (next.state !== formData.state) next.district = "";
            if (next.district !== formData.district) next.tahsil = "";
            if (next.tahsil !== formData.tahsil) next.city = "";
            setFormData(prev => ({ ...prev, ...next }));
            markEdited(next);
            clearEditedErrors(data);
            setError("");
          }}
        />

        <div className="flex gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={goToStep2}
          >
            Back
          </Button>
          <Button
            type="button"
            onClick={handleContinueToStep4}
            variant="accent"
            className="flex-1"
            disabled={loading}
          >
            Continue to Contact & Courses
          </Button>
        </div>
      </div>
    );
  };

  const renderStep4 = () => {
    return (
      <div className="space-y-6">
        <div className="relative space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
            <div>
              <Dropdown
                id="course_type"
                label="Course Type"
                placeholder="Select Course Type"
                endpoint={`${BASE_URL}method/stridenex_app.api_stridenex_app.college.master.get_master_data`}
                params={{ doctype: "Course Type" }}
                value={selectedCourseTypes}
                onChange={(val) => {
                  setSelectedCourseTypes(val);
                  setSelectedCourses([]);
                }}
                multiSelect={true}
                searchable={true}
                modalTitle="Select Course Type"
              />
            </div>
            <div>
              <Dropdown
                id="stream"
                label="Stream"
                placeholder="Select Stream"
                endpoint={`${BASE_URL}method/stridenex_app.api_stridenex_app.college.master.get_master_data`}
                params={{ doctype: "Stream" }}
                value={selectedStreams}
                onChange={(val) => {
                  setSelectedStreams(val);
                  setSelectedCourses([]);
                }}
                multiSelect={true}
                searchable={true}
                modalTitle="Select Stream"
              />
            </div>
            <div>
              <Dropdown
                key={`course-dropdown-${selectedCourseTypes.join(",")}-${selectedStreams.join(",")}`}
                id="course"
                label="Course"
                placeholder={selectedCourseTypes.length === 0 || selectedStreams.length === 0 ? "Select Course Type & Stream first" : "Select Course"}
                endpoint={`${BASE_URL}method/stridenex_app.api_stridenex_app.college.master.get_courses_by_type`}
                params={{
                  course_type: selectedCourseTypes.join(","),
                  stream: selectedStreams.join(",")
                }}
                mapOptions={(data) => {
                  const courses = data?.data?.courses
                    || data?.courses
                    || data?.message?.data?.courses
                    || data?.message?.courses
                    || (Array.isArray(data?.data) ? data.data : [])
                    || (Array.isArray(data?.message) ? data.message : [])
                    || (Array.isArray(data) ? data : []);
                  if (Array.isArray(courses) && courses.length > 0) {
                    setCoursesList(prev => {
                      const map = new Map();
                      prev.forEach(item => map.set(item.name || item.course_name, item));
                      courses.forEach((item: any) => map.set(item.name || item.course_name, item));
                      return Array.from(map.values());
                    });
                  }
                  return courses.map((c: any) => ({
                    value: c.name || c.course_name || String(c),
                    label: c.course_name || c.name || String(c)
                  }));
                }}
                value={selectedCourses}
                onChange={(val) => {
                  setSelectedCourses(val);
                  if (val && val.length > 0) {
                    if (fieldErrors.courses) {
                      setFieldErrors(prev => {
                        const newErrors = { ...prev };
                        delete newErrors.courses;
                        return newErrors;
                      });
                    }
                    setError("");
                  }
                }}
                multiSelect={true}
                searchable={true}
                disabled={selectedCourseTypes.length === 0 || selectedStreams.length === 0}
                modalTitle="Select Course"
              />
            </div>
            <div>
              <Dropdown
                id="department"
                label="Department"
                placeholder="Select Department"
                endpoint={`${BASE_URL}method/stridenex_app.api_stridenex_app.college.master.get_master_data`}
                params={{ doctype: "College Department", page_size: 100 }}
                mapOptions={(data) => {
                  const rows = Array.isArray(data)
                    ? data
                    : data?.data?.data || data?.data || data?.message?.data || data?.message || [];
                  return (Array.isArray(rows) ? rows : []).map((item: Record<string, unknown> | string) => {
                    if (typeof item === "string") {
                      return { value: item, label: item };
                    }
                    const name = String(item?.department_name || item?.department || item?.name || item);
                    return { value: name, label: name };
                  });
                }}
                value={selectedDepartments}
                onChange={(val) => {
                  setSelectedDepartments(Array.isArray(val) ? val : []);
                }}
                multiSelect={true}
                searchable={true}
                modalTitle="Select Department"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <Button
              type="button"
              onClick={handleAddCourses}
              disabled={selectedCourses.length === 0}
              variant="accent"
              className="flex items-center gap-1 text-xs px-3 py-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> Add Course
            </Button>
          </div>

          {fieldErrors.courses && (
            <p className="text-xs text-red-500 mt-1">{fieldErrors.courses}</p>
          )}

          {addedCourses.length > 0 && (
            <div className="border border-slate-200 rounded-xl overflow-hidden bg-white mt-3">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                  Added Courses ({addedCourses.length})
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 text-xs text-slate-500 bg-slate-50/50">
                      <th scope="col" className="py-2.5 px-4 font-semibold">Course Type</th>
                      <th scope="col" className="py-2.5 px-4 font-semibold">Stream</th>
                      <th scope="col" className="py-2.5 px-4 font-semibold">Course</th>
                      <th scope="col" className="py-2.5 px-4 font-semibold">Department</th>
                      <th scope="col" className="py-2.5 px-4 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {addedCourses.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50/60">
                        <td className="py-2.5 px-4 text-slate-700 whitespace-nowrap">{item.course_type || "-"}</td>
                        <td className="py-2.5 px-4 text-slate-700">{item.stream || "-"}</td>
                        <td className="py-2.5 px-4 font-medium text-slate-900">{item.course}</td>
                        <td className="py-2.5 px-4 text-slate-600">
                          {item.department.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {item.department.map((dept) => (
                                <span
                                  key={dept}
                                  className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-accent/10 text-accent"
                                >
                                  {dept}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => handleRemoveAddedCourse(item.id)}
                            aria-label={`Remove ${item.course}`}
                            className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="relative">
          <ContactPersonsTable
            contactPersons={contactPersons}
            fieldErrors={fieldErrors}
            designationOptions={designationOptions}
            salutationOptions={salutationOptions}
            loadingDesignations={loadingDesignations}
            loadingSalutations={loadingSalutations}
            onSelectDesignation={selectDesignation}
            onPersonChange={handleContactPersonChange}
            onRemovePerson={removeContactPerson}
            onAddPerson={addContactPerson}
            getSelectedDesignationLabel={getSelectedDesignationLabel}
            onCreateCustomDesignation={async (val: string) => {
              const storedKey =
                apiKey ||
                (typeof window !== "undefined" ? localStorage.getItem("apiKey") || "" : "");
              const storedSecret =
                apiSecret ||
                (typeof window !== "undefined" ? localStorage.getItem("apiSecret") || "" : "");
              const cleanKey = storedKey.replace(/^["']|["']$/g, "").trim();
              const cleanSecret = storedSecret.replace(/^["']|["']$/g, "").trim();

              const headers: Record<string, string> = {
                "Content-Type": "application/json",
                Accept: "application/json",
              };
              if (
                cleanKey &&
                cleanSecret &&
                cleanKey !== "undefined" &&
                cleanKey !== "null" &&
                cleanSecret !== "undefined" &&
                cleanSecret !== "null"
              ) {
                headers["Authorization"] = `token ${cleanKey}:${cleanSecret}`;
              }

              const res = await axios.post(
                `${BASE_URL}method/stridenex_app.stridenex_app.doctype.job_function.job_function.create_designation`,
                { designation_name: val },
                { headers }
              );

              const payload = res?.data;
              const nested =
                payload?.message && typeof payload.message === "object"
                  ? payload.message
                  : null;
              if (payload?.status === "error" || nested?.status === "error") {
                const errMsg =
                  nested?.message ||
                  payload?.message ||
                  "Failed to create designation";
                throw new Error(
                  typeof errMsg === "string" ? errMsg : JSON.stringify(errMsg)
                );
              }

              await fetchDesignations();
            }}
          />
          {fieldErrors.contactPersons && (
            <p role="alert" className="text-xs text-red-500 mt-2">{fieldErrors.contactPersons}</p>
          )}
        </div>

        <div className="flex gap-3 pt-6">
          <Button type="button" variant="outline" onClick={goToStep3}>Back</Button>
          <Button type="submit" variant="accent" className="flex-1" loading={loading} disabled={loading} onClick={handleSubmit}>
            Complete Registration
          </Button>
        </div>
      </div>
    );
  };

  if (session !== "ready") return <SessionCheck session={session} />;

  return (
    <OnboardingLayout
      currentStep={currentStep}
      totalSteps={4}
      title={getStepTitle()}
      description={getStepDescription()}
      onSkip={handleSkip}
      showSkip={true}
    >
      {success && <Alert variant="success" className="mb-4"><AlertDescription>{success}</AlertDescription></Alert>}
      {error && <Alert variant="destructive" className="mb-4"><AlertDescription>{stripHtmlAndUnescape(displayMessage(error, "Something went wrong. Please try again."))}</AlertDescription></Alert>}
      <form onSubmit={handleSubmit}>
        {currentStep === 1 && renderStep1()}
        {currentStep === 2 && renderStep2()}
        {currentStep === 3 && renderStep3()}
        {currentStep === 4 && renderStep4()}
      </form>
    </OnboardingLayout>
  );
}