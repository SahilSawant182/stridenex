import {
  BookOpen,
  Target,
  TrendingUp,
  Users,
  Newspaper,
  Phone,
  Info,
  Briefcase,
  Sparkles,
  Code,
  Rocket,
  Award,
  Heart,
  GraduationCap,
  Building2,
  Handshake,
  Lightbulb,
  Video,
  Calendar,
  Mail,
  Podcast,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon?: LucideIcon;
  description?: string;
  badge?: string;
  badgeColor?: string;
  children?: NavItem[];
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

export interface NavCategory {
  label: string;
  href?: string; // Add this for the main category link
  icon: LucideIcon;
  sections: NavSection[];
}

export const navigationConfig: Record<string, NavCategory> = {
  about: {
    label: "About",
    href: "/about", // Main category link
    icon: Info,
    sections: [
      {
        title: "Company",
        items: [
          {
            label: "Our Story",
            href: "/about/our-story",
            icon: Heart,
            description: "Why StrideNex was created",
          },
          {
            label: "Leadership",
            href: "/about/leadership",
            icon: Users,
            description: "Guided by experience, driven by purpose",
          },
          {
            label: "Careers",
            href: "/careers",
            icon: Briefcase,
            description: "Explore career opportunities at StrideNex",
          },
        ],
      },
      {
        title: "Platform",
        items: [
          {
            label: "Capabilities",
            href: "/about/capabilities",
            icon: Sparkles,
            description: "Building a connected talent ecosystem",
          },
          {
            label: "Core Solutions",
            href: "/about/solutions",
            icon: Target,
            description: "Three pathways. One structured journey",
          },
        ],
      },
      {
        title: "Connect",
        items: [
          {
            label: "Contact Us",
            href: "/contact-us",
            icon: Phone,
            description: "Get in touch with our team",
          },
          {
            label: "Partner With Us",
            href: "/partner-with-us",
            icon: Handshake,
            description: "Join our ecosystem",
            badge: "Join Us",
            badgeColor: "accent",
          },
        ],
      },
    ],
  },

  solutions: {
    label: "Solutions",
    icon: Target,
    sections: [
      {
        title: "For Students",
        items: [
          {
            label: "Skill Facilitating",
            href: "/solutions/skill-facilitating",
            icon: Code,
            description: "Become industry-ready before you graduate",
            badge: "Popular",
            badgeColor: "accent",
          },
          {
            label: "Entrepreneur Development",
            href: "/solutions/entrepreneur",
            icon: Rocket,
            description: "Transform ideas into scalable ventures",
          },
          {
            label: "Higher Education",
            href: "/solutions/higher-education",
            icon: GraduationCap,
            description: "Prepare for advanced academic excellence",
          },
        ],
      },
      {
        title: "For Institutes",
        items: [
          {
            label: "Industry Integration",
            href: "/institutes/integration",
            icon: Building2,
            description: "Enhance placement success",
          },
          {
            label: "Skill Analytics",
            href: "/institutes/analytics",
            icon: TrendingUp,
            description: "Track student performance insights",
          },
        ],
      },
      {
        title: "For Industry",
        items: [
          {
            label: "Talent Pipeline",
            href: "/industry/talent",
            icon: Users,
            description: "Access pre-evaluated candidate pools",
          },
          {
            label: "Partnership Programs",
            href: "/industry/partnerships",
            icon: Handshake,
            description: "Collaborate on curriculum and projects",
          },
        ],
      },
    ],
  },

  pathways: {
    label: "Pathways",
    icon: TrendingUp,
    sections: [
      {
        title: "Skill Track",
        items: [
          {
            label: "Skill Facilitating Program",
            href: "/pathways/skill-facilitating",
            icon: Code,
            description: "Job-ready capabilities through applied learning",
          },
        ],
      },
      {
        title: "Entrepreneur Track",
        items: [
          {
            label: "Entrepreneur Development",
            href: "/pathways/entrepreneur",
            icon: Rocket,
            description: "From idea validation to venture readiness",
          },
        ],
      },
      {
        title: "Education Track",
        items: [
          {
            label: "Higher Education Pathway",
            href: "/pathways/higher-education",
            icon: GraduationCap,
            description: "Guided specialization and profile strengthening",
          },
        ],
      },
    ],
  },

  outcomes: {
    label: "Outcomes",
    icon: Award,
    sections: [
      {
        title: "For Students",
        items: [
          {
            label: "Student Success",
            href: "/outcomes/students",
            icon: Users,
            description: "Real stories of career transformation",
          },
        ],
      },
      {
        title: "For Institutes",
        items: [
          {
            label: "Institute Outcomes",
            href: "/outcomes/institutes",
            icon: Building2,
            description: "Enhanced placement and reputation",
          },
        ],
      },
      {
        title: "For Industry",
        items: [
          {
            label: "Industry Impact",
            href: "/outcomes/industry",
            icon: Briefcase,
            description: "Reduced hiring risk, better talent",
          },
        ],
      },
    ],
  },

  blogsAndEvents: {
    label: "Resources",
    icon: Newspaper,
    sections: [
      {
        title: "Read & Explore",
        items: [
          {
            label: "Blogs",
            href: "/resources/blogs",
            icon: BookOpen,
            description: "Tips, trends, and SkillPath best practices",
          },
          {
            label: "All Newsletters",
            href: "/resources/newsletters",
            icon: Mail,
            description: "Explore our latest newsletters, insights, and updates",
          },
          {
            label: "Resource Library",
            href: "/resources/resource-library",
            icon: BookOpen,
            description: "Guides, templates, and toolkits",
          },
        ],
      },
      {
        title: "Watch & Listen",
        items: [
          {
            label: "Our Videos",
            href: "/resources/our-videos",
            icon: Video,
            description: "Watch our latest videos and insights",
          },
          {
            label: "Webinar Library",
            href: "/resources/webinar-library",
            icon: Video,
            description: "On-demand webinars and events",
          },
          {
            label: "The Right Connection",
            href: "/resources/the-right-connection",
            icon: Podcast,
            description: "Mentoring insights and conversations",
          },
        ],
      },
      {
        title: "Stories & Events",
        items: [
          {
            label: "Events",
            href: "/resources/events",
            icon: Calendar,
            description: "Discover upcoming events and opportunities",
          },
          {
            label: "Mentor & Mentee Stories",
            href: "/resources/mentor-mentee-stories",
            icon: Users,
            description: "Real stories from real mentoring relationships",
          },
          {
            label: "Case Studies",
            href: "/resources/case-studies",
            icon: Briefcase,
            description: "See how organizations succeed with StrideNex",
          },
        ],
      },
    ],
  },

  partner: {
    label: "Partner With Us",
    href: "/partner-with-us",
    icon: Handshake,
    sections: [],
  },

  join: {
    label: "Join Us",
    href: "/signup",
    icon: Sparkles,
    sections: [
      {
        title: "For Students",
        items: [
          {
            label: "Student",
            href: "/signup?role=student",
            icon: GraduationCap,
            description: "Start your career journey",
          },
        ],
      },
      {
        title: "For Institutes",
        items: [
          {
            label: "Institute",
            href: "/signup?role=college",
            icon: Building2,
            description: "Enhance placement success",
          },
        ],
      },
      {
        title: "For Mentors",
        items: [
          {
            label: "Mentor",
            href: "/signup?role=mentor",
            icon: Lightbulb,
            description: "Guide the next generation",
          },
        ],
      },
      {
        title: "For Industry",
        items: [
          {
            label: "Industry",
            href: "/signup?role=industry",
            icon: Briefcase,
            description: "Access skilled talent",
          },
        ],
      },
      {
        title: "For Partners",
        items: [
          {
            label: "Partner",
            href: "/partner-with-us",
            icon: Handshake,
            description: "Collaborate with us for mutual growth",
          },
        ],
      },
    ],
  },
};

// Helper function to get badge color classes
export const getBadgeColorClasses = (color: string = "primary") => {
  const colorMap: Record<string, { bg: string; text: string }> = {
    primary: { bg: "bg-primary/10", text: "text-primary" },
    accent: { bg: "bg-accent/10", text: "text-accent" },
    purple: { bg: "bg-purple-100", text: "text-purple-600" },
    green: { bg: "bg-green-100", text: "text-green-600" },
    blue: { bg: "bg-blue-100", text: "text-blue-600" },
    orange: { bg: "bg-orange-100", text: "text-orange-600" },
    red: { bg: "bg-red-100", text: "text-red-600" },
  };
  return colorMap[color] || colorMap.primary;
};
