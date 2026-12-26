import OverviewTabContent from "@/components/dashboards/mentor/OverviewTabContent";
import ScheduleTabContent from "@/components/dashboards/mentor/ScheduleTabContent";
import OfferingsTabContent from "@/components/dashboards/mentor/OfferingsTabContent";
import RequestsTabContent from "@/components/dashboards/mentor/RequestsTabContent";
import SessionHistoryTabContent from "@/components/dashboards/mentor/SessionHistoryTabContent";
import PayoutsTabContent from "@/components/dashboards/mentor/PayoutsTabContent";
import MyProfileTabContent from "@/components/dashboards/mentor/MyProfileTabContent";
import MentorMembersTabContent from "@/components/dashboards/mentor/MentorMembersTabContent";
import PlansTabContent from "@/components/dashboards/student/PlanTabContent";
import SupportTabContent from "@/components/dashboards/shared/SupportTabContent";
import CommonTabContent from "@/components/dashboards/shared/CommonTabContent";
import VentureReviewsTabContent from "@/components/dashboards/mentor/VentureReviewsTabContent";
import { Suspense, use } from "react";


export default function DynamicMentorTabPage({ params }: { params: Promise<{ tab: string }> }) {
  const unwrappedParams = use(params);
  const tab = unwrappedParams.tab;
  
  switch(tab) {
    case "support":
      return <SupportTabContent role="mentor" />;
    case "schedule":
      return <ScheduleTabContent />;
    case "offerings":
      return <OfferingsTabContent />;
    case "requests":
      return <RequestsTabContent />;
    case "venture-reviews":
      // Suspense: the tab reads ?booking= from the URL.
      return (
        <Suspense>
          <VentureReviewsTabContent />
        </Suspense>
      );
    case "session-history":
      return <SessionHistoryTabContent />;
    case "payouts":
      return <PayoutsTabContent />;
    case "profile":
      return <MyProfileTabContent />;
    case "members":
    case "team":
      return <MentorMembersTabContent />;
    case "plans":
    case "plan":
      return <PlansTabContent />;
    case "overview":
      return <OverviewTabContent />;
    default:
      return <CommonTabContent title={tab} />;
  }
}
