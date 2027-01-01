"use client";

import { useRef, useState } from "react";
import { Loader2 } from "lucide-react";

/** The request the Contact Verification step is waiting for. */
type OtpRequest = "sendEmail" | "verifyEmail" | "sendSms" | "sendWhatsapp" | "verifyMobile";

/** Lets one OTP request run at a time, so a second click or another OTP button can't start one meanwhile. */
export function useOtpRequest() {
  const [otpRequest, setOtpRequest] = useState<OtpRequest | null>(null);
  // The ref changes at once; state only after a render, too late for clicks in the same instant
  const otpBusyRef = useRef(false);
  const trackOtpRequest = (request: OtpRequest | null) => {
    otpBusyRef.current = request !== null;
    setOtpRequest(request);
  };
  return { otpRequest, otpBusy: otpRequest !== null, otpBusyRef, trackOtpRequest };
}

/** A button's label while its request is running. */
export const Busy = ({ children }: { children: string }) => (
  <>
    <Loader2 className="mr-2 h-4 w-4 shrink-0 animate-spin" aria-hidden /> {children}
  </>
);
