/*
 * Razorpay checkout as a promise. `window.Razorpay` is typed in MentorsTabContent, which
 * opens the same checkout for 1-on-1 sessions.
 */

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => {
      script.remove(); // let a later attempt load it again
      resolve(false);
    };
    document.body.appendChild(script);
  });
}

export interface RazorpayPayment {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  /** Proves to the backend that Razorpay took this payment for this order. */
  razorpay_signature: string;
}

/** Opens the checkout. Resolves with the payment, or null when the student closes it without paying. */
export async function payWithRazorpay(options: { key: string; orderId: string; amountInRupees: number; name: string; description: string; email?: string | null }): Promise<RazorpayPayment | null> {
  if (!(await loadRazorpayScript())) throw new Error("The payment window didn’t load. Check your internet connection and try again.");
  return new Promise((resolve, reject) => {
    const checkout = new window.Razorpay({
      key: options.key,
      amount: Math.round(options.amountInRupees * 100), // paise
      currency: "INR",
      order_id: options.orderId,
      name: options.name,
      description: options.description,
      prefill: options.email ? { email: options.email } : {},
      theme: { color: "#0f0fbd" },
      handler: (res: RazorpayPayment) => resolve({ razorpay_payment_id: res.razorpay_payment_id, razorpay_order_id: res.razorpay_order_id, razorpay_signature: res.razorpay_signature }),
      // A failed attempt stays in Razorpay's own window, which offers a retry; closing it ends up here.
      modal: { ondismiss: () => resolve(null) },
    });
    try {
      checkout.open();
    } catch (e) {
      reject(e);
    }
  });
}

/** What it takes to finish paying for a booking later, from the same browser. */
export interface SavedCheckout {
  key: string | null;
  orderId: string | null;
  /** Set once the money is taken, until the backend has confirmed the booking. */
  payment?: RazorpayPayment;
}

const checkoutKey = (booking: string) => `stridenex:venture-review-checkout:${booking}`;

/** The order comes only with the booking response, so it is kept (it holds no secrets) for an interrupted payment. */
export function saveCheckout(booking: string, checkout: SavedCheckout | null) {
  try {
    if (checkout) window.localStorage.setItem(checkoutKey(booking), JSON.stringify(checkout));
    else window.localStorage.removeItem(checkoutKey(booking));
  } catch {
    /* private mode: only resuming after a reload is lost */
  }
}

export function loadCheckout(booking: string): SavedCheckout | null {
  try {
    return JSON.parse(window.localStorage.getItem(checkoutKey(booking)) ?? "null") as SavedCheckout | null;
  } catch {
    return null;
  }
}

/**
 * Without a Razorpay key, bookings can be confirmed as a marked test payment, but only in
 * local development or where NEXT_PUBLIC_ALLOW_TEST_PAYMENTS=1 is set on purpose. Anywhere
 * else a missing key must not turn into free paid bookings.
 */
export const TEST_PAYMENTS_ALLOWED = process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_ALLOW_TEST_PAYMENTS === "1";
