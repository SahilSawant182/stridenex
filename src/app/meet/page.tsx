import type { Metadata } from "next";
import MeetingEnded from "./MeetingEnded";

export const metadata: Metadata = {
  title: "Meeting Ended | StrideNex",
  robots: { index: false },
};

/** Where a call ends. Only the bare /meet: rooms (/meet/<room>) are proxied by next.config.js. */
export default function MeetPage() {
  return <MeetingEnded />;
}
