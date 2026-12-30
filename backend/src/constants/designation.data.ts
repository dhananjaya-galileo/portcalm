import { Level } from "../../prisma/generated/prisma/enums";

export const DESIGNATIONS = [
  {
    department: "Finance_Payments_Accounting_Operations",
    titles: [
      { title: "Associate - Finance Operations", level: Level.JUNIOR },
      { title: "Associate - Payment Processing", level: Level.JUNIOR },

      { title: "Executive - Finance Operations", level: Level.ENTRY_MID },
      { title: "Executive - Payment Processing", level: Level.ENTRY_MID },

      { title: "Senior Executive - Finance Operations", level: Level.SENIOR },
      { title: "Senior Executive - Payment Processing", level: Level.SENIOR },
      { title: "Officer - Payment Processing", level: Level.SENIOR },
      { title: "Lead - Payment Processing", level: Level.SENIOR },
      { title: "Lead- Settlements", level: Level.SENIOR },
      { title: "Officer - Settlements", level: Level.SENIOR },
    ],
  },

  {
    department: "Administration_Office_Management",
    titles: [
      { title: "Associate - Administration", level: Level.JUNIOR },
      { title: "Associate - Personal Administrative", level: Level.JUNIOR },
      { title: "Associate - Administrative", level: Level.JUNIOR },

      { title: "Executive - Administration", level: Level.ENTRY_MID },
      { title: "Executive - Personal Administrative", level: Level.ENTRY_MID },
      { title: "Executive - Administrative", level: Level.ENTRY_MID },

      { title: "Senior Executive - Administration", level: Level.SENIOR },
      { title: "Senior Executive - Personal Administrative", level: Level.SENIOR },
      { title: "Senior Executive - Administrative", level: Level.SENIOR },
      { title: "Lead - Personal Administrative", level: Level.SENIOR },
      { title: "Lead - Personal Administration", level: Level.SENIOR },
      { title: "Officer - Personal Administrative", level: Level.SENIOR },
      { title: "Officer - Personal Administration", level: Level.SENIOR },
    ],
  },

  {
    department: "Operations_Risk_Management",
    titles: [
      { title: "Associate - Operations", level: Level.JUNIOR },
      { title: "Associate - Affiliate Relations", level: Level.JUNIOR },
      { title: "Associate - Business Strategy", level: Level.JUNIOR },
      { title: "Translator", level: Level.JUNIOR },

      { title: "Executive - Operations", level: Level.ENTRY_MID },
      { title: "Executive - Affiliate Relations", level: Level.ENTRY_MID },
      { title: "Executive - Business Strategy", level: Level.ENTRY_MID },
      { title: "Process Developer", level: Level.ENTRY_MID },

      { title: "Senior Executive - Operations", level: Level.SENIOR },
      { title: "Senior Executive - Affiliate Relations", level: Level.SENIOR },
      { title: "Senior Executive - Business Strategy", level: Level.SENIOR },
      { title: "Project Management Supervisor", level: Level.SENIOR },
    ],
  },

  {
    department: "Human_Resources_People_Operations",
    titles: [
      { title: "Associcate - Employee Relations", level: Level.JUNIOR },
      { title: "Intern - Employee Relations", level: Level.JUNIOR },

      { title: "Executive - Employee Relations", level: Level.ENTRY_MID },

      { title: "Senior Executive - Employee Relations", level: Level.SENIOR },
      { title: "Officer - Employee Relations", level: Level.SENIOR },
      { title: "Lead - Employee Relations", level: Level.SENIOR },
      { title: "Administrator - Employee Relations", level: Level.SENIOR },
    ],
  },

  {
    department: "Quality_Assurance_Compliance",
    titles: [
      { title: "Associcate - Audit", level: Level.JUNIOR },
      { title: "Associate - Quality Assurance", level: Level.JUNIOR },
      { title: "Associate - Escalation", level: Level.JUNIOR },
      { title: "Associate - Risk & Compliance", level: Level.JUNIOR },
      { title: "Associate - Legal", level: Level.JUNIOR },

      { title: "Executive - Audit", level: Level.ENTRY_MID },
      { title: "Executive - Quality Assurance", level: Level.ENTRY_MID },
      { title: "Executive - Escalation", level: Level.ENTRY_MID },
      { title: "Executive - Risk & Compliance", level: Level.ENTRY_MID },
      { title: "Executive - Legal", level: Level.ENTRY_MID },

      { title: "Senior Executive - Audit", level: Level.SENIOR },
      { title: "Senior Executive - Quality Assurance", level: Level.SENIOR },
      { title: "Lead - Quality Assurance", level: Level.SENIOR },
      { title: "SeniorExecutive - Escalation", level: Level.SENIOR },
      { title: "Administrator - Escalation", level: Level.SENIOR },
      { title: "Lead - Risk & Compliance", level: Level.SENIOR },
      { title: "Senior Executive - Risk & Compliance", level: Level.SENIOR },
      { title: "Officer - Legal", level: Level.SENIOR },
      { title: "Senior Executive - Legal", level: Level.SENIOR },
    ],
  },

  {
    department: "Customer_Service",
    titles: [
      { title: "Associate - Customer Service", level: Level.JUNIOR },
      { title: "Associate - Multilingual Customer Service", level: Level.JUNIOR },
      { title: "Associate - Bilingual Customer Service", level: Level.JUNIOR },

      { title: "Executive - Customer Service", level: Level.ENTRY_MID },
      { title: "Executive - Multilingual Customer Service", level: Level.ENTRY_MID },
      { title: "Executive - Bilingual Customer Service", level: Level.ENTRY_MID },

      { title: "Senior Executive - Customer Service", level: Level.SENIOR },
      { title: "Senior Executive - Multilingual Customer Service", level: Level.SENIOR },
      { title: "Senior Executive - Bilingual Customer Service", level: Level.SENIOR },
      { title: "Officer - Customer Service", level: Level.SENIOR },
      { title: "Lead - Customer Service", level: Level.SENIOR },
    ],
  },

  {
    department: "Information_Technology",
    titles: [
      { title: "Associate - IT Support", level: Level.JUNIOR },
      { title: "Associate - Web Developer", level: Level.JUNIOR },
      { title: "Associate - Backend Developer", level: Level.JUNIOR },
      { title: "Associate - Frontend Developer", level: Level.JUNIOR },
      { title: "Associate - Full-Stack Developer", level: Level.JUNIOR },
      { title: "Associate - Web Application Developer", level: Level.JUNIOR },
      { title: "Associate - Systems Developer", level: Level.JUNIOR },
      { title: "Associate - Network Support Engineer", level: Level.JUNIOR },
      { title: "Associate - Maintenance Technician", level: Level.JUNIOR },
      { title: "Associate - Network Operations & Maintenance", level: Level.JUNIOR },
      { title: "Associate - IT Technical Support & Maintenance", level: Level.JUNIOR },
      { title: "Associate - IT & Network Support", level: Level.JUNIOR },

      { title: "Executive - IT Support", level: Level.ENTRY_MID },
      { title: "Executive - Web Developer", level: Level.ENTRY_MID },
      { title: "Executive - Backend Developer", level: Level.ENTRY_MID },
      { title: "Executive - Frontend Developer", level: Level.ENTRY_MID },
      { title: "Executive - Full-Stack Developer", level: Level.ENTRY_MID },
      { title: "Executive - Web Application Developer", level: Level.ENTRY_MID },
      { title: "Executive - Systems Developer", level: Level.ENTRY_MID },
      { title: "Executive - Network Support Engineer", level: Level.ENTRY_MID },
      { title: "Associate – L2", level: Level.ENTRY_MID },
      { title: "Executive - Network Operations & Maintenance", level: Level.ENTRY_MID },
      { title: "Executive - IT Technical Support & Maintenance", level: Level.ENTRY_MID },
      { title: "Executive - IT & Network Support", level: Level.ENTRY_MID },

      { title: "Senior Executive - IT Support", level: Level.SENIOR },
      { title: "Senior Executive - Web Developer", level: Level.SENIOR },
      { title: "Senior Executive - Backend Developer", level: Level.SENIOR },
      { title: "Senior Executive - Frontend Developer", level: Level.SENIOR },
      { title: "Senior Executive - Full-Stack Developer", level: Level.SENIOR },
      { title: "Senior Executive - Web Application Developer", level: Level.SENIOR },
      { title: "Senior Executive - System Developer", level: Level.SENIOR },
      { title: "Senior Executive - Network Support Engineer", level: Level.SENIOR },
      { title: "Officer - IT Support", level: Level.SENIOR },
      { title: "Lead - IT Support", level: Level.SENIOR },
      { title: "Officer - IT Helpdesk Support", level: Level.SENIOR },
      { title: "Lead - IT Helpdesk Support", level: Level.SENIOR },
      { title: "Senior Executive - Network Operations & Maintenance", level: Level.SENIOR },
      { title: "Specialist - Integration Support", level: Level.SENIOR },
      { title: "Senior Executive IT Technical Support & Maintenance", level: Level.SENIOR },
      { title: "Senior Executive - IT & Network Support", level: Level.SENIOR },
    ],
  },

  {
    department: "Marketing_Sales_Business_Development",
    titles: [
      { title: "Associate - Outbound Marketing Sales", level: Level.JUNIOR },
      { title: "Associate - Social Media Marketing", level: Level.JUNIOR },
      { title: "Associate - Telemarketing", level: Level.JUNIOR },
      { title: "Associate - Content & Media", level: Level.JUNIOR },
      { title: "Associate - SEO Support", level: Level.JUNIOR },
      { title: "Associate - Graphic Designer", level: Level.JUNIOR },

      { title: "Executive - Outbound Marketing Sales", level: Level.ENTRY_MID },
      { title: "Executive - Social Media Marketing", level: Level.ENTRY_MID },
      { title: "Executive - Telemarketing", level: Level.ENTRY_MID },
      { title: "Executive - Content & Media", level: Level.ENTRY_MID },
      { title: "Executive - SEO Support", level: Level.ENTRY_MID },
      { title: "Executive - Graphic Designer", level: Level.ENTRY_MID },

      { title: "Senior Executive - Outbound Marketing Sales", level: Level.SENIOR },
      { title: "Senior Executive - Social Media Marketing", level: Level.SENIOR },
      { title: "Senior Executive - Telemarketing", level: Level.SENIOR },
      { title: "Senior Executive - Content & Media", level: Level.SENIOR },
      { title: "Senior Executive - SEO Support", level: Level.SENIOR },
      { title: "Senior Executive - Graphic Designer", level: Level.SENIOR },
      { title: "Consultant -Principal Marketing", level: Level.SENIOR },
    ],
  },

  {
    department: "Learning_&_Development_Training",
    titles: [
      { title: "Associate - Training & Development", level: Level.JUNIOR },
      { title: "Executive - Training & Development", level: Level.ENTRY_MID },
      { title: "Senior Executive - Training & Development", level: Level.SENIOR },
    ],
  },

  {
    department: "General",
    titles: [
      { title: "Staff Kitchen Assistant", level: Level.JUNIOR },
      { title: "Assistant Janitor", level: Level.JUNIOR },
      { title: "Technician - Maintenance", level: Level.JUNIOR },
      { title: "Driver", level: Level.JUNIOR },

      { title: "Chef", level: Level.ENTRY_MID },
      { title: "Janitor", level: Level.ENTRY_MID },
      { title: "Technician - Maintenance", level: Level.ENTRY_MID },

      { title: "Staff Kitchen Supervisor", level: Level.SENIOR },
      { title: "Supervisor Janitor", level: Level.SENIOR },
      { title: "Senior Technician - Maintenance", level: Level.SENIOR },
    ],
  },

  {
    department: "Facilities",
    titles: [
      { title: "Associate - Facilities Maintenance", level: Level.JUNIOR },
      { title: "Associate - Facility Management", level: Level.JUNIOR },

      { title: "Assistant - Facilities Maintenance", level: Level.ENTRY_MID },
      { title: "Executive - Facility Management", level: Level.ENTRY_MID },

      { title: "Senior Assistant - Facilities Maintenance", level: Level.SENIOR },
      { title: "Senior Executive - Facility Management", level: Level.SENIOR },
      { title: "Lead - Facility Management", level: Level.SENIOR },
      { title: "Officer - Facility Management", level: Level.SENIOR },
    ],
  },

  {
    department: "Data_Management_Analytics",
    titles: [
      { title: "Associate - Data Entry", level: Level.JUNIOR },
      { title: "Associate - Data Analyst", level: Level.JUNIOR },

      { title: "Executive - Data Entry", level: Level.ENTRY_MID },
      { title: "Executive - Data Analyst", level: Level.ENTRY_MID },

      { title: "Senior Executive - Data Entry", level: Level.SENIOR },
      { title: "Lead - Data Entry", level: Level.SENIOR },
      { title: "Officer - Data Entry", level: Level.SENIOR },
      { title: "Senior Executive - Data Analyst", level: Level.SENIOR },
      { title: "Lead - Data Analyst", level: Level.SENIOR },
      { title: "Officer - Data Analyst", level: Level.SENIOR },
    ],
  },

  {
    department: "Security_&_Safety",
    titles: [
      { title: "Junior Coordinator - Security and Safety", level: Level.JUNIOR },

      { title: "Coordinator - Security and Safety", level: Level.ENTRY_MID },
      { title: "Officer - Security & Safety", level: Level.ENTRY_MID },

      { title: "Senior Coordinator / Officer - Security & Safety", level: Level.SENIOR },
      { title: "Head of Security and Safety Coordinator", level: Level.SENIOR },
    ],
  },
];